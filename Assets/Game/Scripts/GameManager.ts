// The game: title screen, exploration (player, followers, NPCs, chests, shrines, wandering monsters, story
// triggers), menus and battles. The story itself is data (Story/*.ink, Quests.json, Cast.json, World.json) played by
// StoryRunner; quests are tracked by QuestBook; menus live in Menus.ts.
import { Color, GameObject, Input, JsonAsset, Material, MonoBehaviour, QualitySettings, RenderSettings, Terrain, Time, TreeInstance, Vector3, destroy, field, instantiate } from '@pia/core';
import { UIDocument } from 'com.pia.ui-toolkit';
import { Volume } from 'com.pia.urp';
import { Atmosphere } from './Atmosphere';
import { Sfx } from './Audio';
import { Battle, type BattleResult } from './Battle';
import { CameraRig } from './CameraRig';
import { controls } from './Controls';
import { CHESTS, CRESTS, ENCOUNTERS, ENEMIES, HEROES, ITEMS, LAIRS, REGION_ENCOUNTER, REGION_MUSIC, encounterTable } from './Data';
import { BossLair, Chest, CrestShrine, EnemySpawn, EventTrigger, Gate, Npc, SavePoint } from './Entities';
import { Fx } from './Fx';
import { Menus } from './Menus';
import { AutoQuality } from './Perf';
import { PixelActor } from './PixelActor';
import { type MapMarker, MapView } from './MapView';
import { AUTO_SLOT, DIFFICULTY, GameState, type Settings, statsOf } from './State';
import { type GuideTarget, QuestGuide } from './QuestGuide';
import { QuestBook } from './Quests';
import type { CastFile, QuestsFile, WorldFile } from './StorySpec';
import { type ClockFile, type WeatherFile, hoursUntil } from './Sky';
import { StoryRunner } from './StoryRunner';
import { Ui, keyDown, keyHeld } from './Ui';
import { type Blocker, type PlacesData, World } from './World';

type Mode = 'boot' | 'title' | 'field' | 'event' | 'menu' | 'battle';

interface FieldMonster {
  spawn: EnemySpawn;
  actor: PixelActor | null;
  group: string[];
  home: Vector3;
  respawnAt: number;
  stunUntil: number;
  wanderTo: Vector3 | null;
  wait: number;
}

/** A mini-boss waiting in its lair (shown while the player is near). */
interface LairRt {
  lair: BossLair;
  actor: PixelActor | null;
  /** next aura puff (Time.time) */
  puff: number;
}

type InteractKind = 'npc' | 'chest' | 'shrine' | 'crest' | 'lair';

interface NpcRt {
  npc: Npc;
  actor: PixelActor;
  home: Vector3;
  blocker: Blocker;
  target: Vector3 | null;
  wait: number;
}

/** Distance between party members along the leader's footsteps (m). */
const FOLLOW_GAP = 1.15;

/**
 * Turns a sprite toward a direction, keeping its current axis until the other one clearly wins: walking
 * diagonally no longer flips the sprite between two facings every frame.
 */
function faceToward(a: PixelActor, dx: number, dz: number) {
  const ax = Math.abs(dx), az = Math.abs(dz);
  const horizontal = a.facing === 'left' || a.facing === 'right';
  const useX = horizontal ? ax * 1.3 >= az : ax > az * 1.3;
  a.facing = useX ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
}

/** Region fog / light moods (fog colour, near, far). */
const MOODS: Record<number, [number[], number, number]> = {
  0: [[0.86, 0.84, 0.78, 1], 70, 420],
  1: [[0.9, 0.84, 0.74, 1], 80, 430],
  2: [[0.84, 0.86, 0.82, 1], 70, 400],
  3: [[0.86, 0.85, 0.78, 1], 70, 420],
  4: [[0.5, 0.6, 0.5, 1], 30, 170],
  5: [[0.62, 0.58, 0.56, 1], 30, 200],
  6: [[0.5, 0.42, 0.42, 1], 22, 150],
};

export class GameManager extends MonoBehaviour {
  @field(JsonAsset) walkData: JsonAsset | null = null;
  @field(JsonAsset) clockData: JsonAsset | null = null;
  @field(JsonAsset) weatherData: JsonAsset | null = null;
  @field(JsonAsset) placesData: JsonAsset | null = null;
  @field({ type: JsonAsset, header: 'Story data' }) storyInk: JsonAsset | null = null;
  @field(JsonAsset) questsData: JsonAsset | null = null;
  @field(JsonAsset) castData: JsonAsset | null = null;
  @field(JsonAsset) worldData: JsonAsset | null = null;
  @field([() => Material]) spriteMaterials: Material[] = [];
  quadMesh = '';
  groundMesh = '';
  @field(() => Material) shadowMaterial: Material | null = null;
  @field(() => Material) glowSacred: Material | null = null;
  @field(() => Material) sealMaterial: Material | null = null;
  @field(() => Material) guideMaterial: Material | null = null;

  static instance: GameManager | null = null;

  mode: Mode = 'boot';
  state = new GameState();
  settings: Settings = GameState.loadSettings();
  ui!: Ui;
  rig!: CameraRig;
  player!: PixelActor;
  followers: PixelActor[] = [];
  story!: StoryRunner;
  quests!: QuestBook;
  fx!: Fx;
  menus!: Menus;
  /** time of day + weather */
  atmo!: Atmosphere;
  private clockShown = '';
  private autoQuality = new AutoQuality();
  private minimapAt = 0;
  private template: GameObject | null = null;
  /** the leader's footsteps: positions and distance walked (followers walk the same line FOLLOW_GAP apart) */
  private trailX: number[] = [];
  private trailZ: number[] = [];
  private trailS: number[] = [];
  /** the leader's eased velocity (m/s) */
  private velX = 0;
  private velZ = 0;
  private guide: QuestGuide | null = null;
  private npcs: NpcRt[] = [];
  private battleHidden: NpcRt[] = [];
  /** every terrain tree while some were lifted out for a battle (restored by afterBattle) */
  private battleTrees: TreeInstance[] | null = null;
  private chests: Chest[] = [];
  private shrines: SavePoint[] = [];
  private crestShrines: CrestShrine[] = [];
  private lairs: LairRt[] = [];
  private triggers: EventTrigger[] = [];
  private gates: { gate: Gate; blocker: Blocker }[] = [];
  private monsters: FieldMonster[] = [];
  private region = -1;
  private waits: { until: number; resolve: () => void }[] = [];
  private stepT = 0;
  private lastShrine: SavePoint | null = null;
  private titleT = 0;
  private firedTriggers = new Set<string>();
  /** the parchment map (minimap + world map) */
  map: MapView | null = null;
  private hintsVer = -1;
  private lastAutoSave = -1e9;
  private interactTarget: { kind: InteractKind; obj: NpcRt | Chest | SavePoint | CrestShrine | LairRt } | null = null;

  awake() {
    GameManager.instance = this;
    // sheet id = the material's name after "Sprite_" (an untyped empty string[] field isn't serialized)
    for (const m of this.spriteMaterials) {
      const id = m?.name?.replace(/^Sprite_/, '');
      if (id) PixelActor.materials.set(id, m);
    }
  }

  start() {
    // handle for automated play tests (headless browser scripts)
    (globalThis as { __cloudvale?: GameManager }).__cloudvale = this;
    const doc = GameObject.find('UI')?.getComponent(UIDocument);
    this.ui = new Ui(doc!);
    this.rig = GameObject.find('Main Camera')!.getComponent(CameraRig)!;
    this.player = GameObject.find('Player')!.getComponent(PixelActor)!;
    this.template = GameObject.find('Characters/Actor Template') ?? null;
    if (!this.template) {
      for (const a of GameObject.findObjectsByType(PixelActor, true)) if (a.gameObject.name === 'Actor Template') this.template = a.gameObject;
    }
    World.load(this.walkData!.json, this.placesData!.json as PlacesData);
    for (const n of GameObject.findObjectsByType(Npc, true)) {
      const actor = n.getComponent(PixelActor)!;
      const p = n.transform.position.clone();
      this.npcs.push({ npc: n, actor, home: p, blocker: World.addBlocker(p.x, p.z, 0.45), target: null, wait: 1 + Math.random() * 3 });
    }
    this.chests = GameObject.findObjectsByType(Chest, true);
    this.shrines = GameObject.findObjectsByType(SavePoint, true);
    this.crestShrines = GameObject.findObjectsByType(CrestShrine, true);
    this.lairs = GameObject.findObjectsByType(BossLair, true).map((lair) => ({ lair, actor: null, puff: 0 }));
    this.triggers = GameObject.findObjectsByType(EventTrigger, true);
    for (const g of GameObject.findObjectsByType(Gate, true)) {
      const p = g.transform.position;
      this.gates.push({ gate: g, blocker: World.addBlocker(p.x, p.z, g.radius) });
    }
    for (const s of GameObject.findObjectsByType(EnemySpawn, true))
      this.monsters.push({ spawn: s, actor: null, group: [], home: s.transform.position.clone(), respawnAt: 0, stunUntil: 0, wanderTo: null, wait: 0 });
    this.fx = new Fx();
    this.guide = new QuestGuide(this.guideMaterial);
    this.atmo = new Atmosphere(this.clock, this.weatherData!.json as WeatherFile, this.clock.startHour);
    this.atmo.setFollow(this.player.transform);
    this.quests = new QuestBook(this.questsData!.json as QuestsFile, () => this.state, {
      toast: (h) => this.ui.toast(h),
      give: (item, n) => this.give(item, n),
      tr: (t) => this.story.tr(t),
    });
    this.story = new StoryRunner(this, this.storyInk!.json, this.castData!.json as CastFile, this.worldData!.json as WorldFile, this.quests);
    this.menus = new Menus(this);
    this.applySettings();
    void this.boot();
  }

  private async boot() {
    await this.ui.ready;
    this.map = new MapView();
    this.map.attachMinimap(this.ui.q('#hud'));
    this.applySettings();
    this.refreshHints();
    await this.title();
  }

  applySettings() {
    Sfx.setVolumes(this.settings.music * 0.7, this.settings.sfx);
    this.ui.textSpeed = this.settings.textSpeed;
    const cam = GameObject.find('Main Camera');
    const pe = cam?.getComponents('PostEffect')[0] as unknown as { enabled: boolean } | undefined;
    if (pe) pe.enabled = this.settings.tiltShift;
    // the diorama camera never sees farther than ~45 m: the default level's 150 m / 4 cascades cost most of the frame
    const low = this.settings.shadows === 'Low';
    QualitySettings.shadows = this.settings.shadows === 'Off' ? 'Disable' : 'All';
    QualitySettings.shadowDistance = low ? 35 : 60;
    QualitySettings.shadowCascades = low ? 1 : 2;
    // grass density, render scale (FSR upscaling of the URP camera), post-processing volumes
    const t = Terrain.activeTerrain;
    if (t) t.detailObjectDensity = this.settings.grass;
    QualitySettings.renderScale = this.settings.renderScale;
    for (const v of GameObject.findObjectsByType(Volume, true)) v.enabled = this.settings.post;
    if (Battle.current === null) Battle.speed = this.settings.battleSpeed;
    if (this.ui?.layer) this.ui.q('#minimap')?.classList.toggle('hidden', !this.settings.minimap);
  }

  /** Difficulty multipliers (BattleHost). */
  difficulty() {
    return DIFFICULTY[this.settings.difficulty] ?? DIFFICULTY.Normal;
  }

  /** Key hints on screen follow the device used last and the player's bindings. */
  refreshHints() {
    const c = controls();
    this.hintsVer = c.version;
    if (!this.ui?.layer) return;
    this.ui.q('#keys').textContent = `${c.moveHint()} Move · ${c.hint('run')} Run · ${c.hint('ok')} Interact · ${c.hint('map')} Map · ${c.hint('menu')} / ${c.hint('back')} Menu`;
    (this.ui.q('#prompt .key') as HTMLElement).textContent = c.hint('ok');
    this.ui.q('.title-foot').textContent = `↑↓ Select · ${c.hint('ok')} Confirm · the mouse and gamepads work too`;
    Battle.current?.refreshHelp();
  }

  // ---------------------------------------------------------------- helpers for scripts
  wait(seconds: number): Promise<void> {
    // battles run faster at Battle Speed ×2 (their waits shrink with the time scale)
    const k = this.mode === 'battle' ? Battle.speed : 1;
    return new Promise((resolve) => this.waits.push({ until: Time.unscaledTime + seconds / k, resolve }));
  }

  spawnActor(sheet: string, layout: 'character' | 'monster', size = 40): PixelActor {
    const go = instantiate(this.template!);
    go.name = `Actor ${sheet}`;
    go.setActive(true);
    const a = go.getComponent(PixelActor)!;
    a.setSheet(sheet, layout, layout === 'monster' ? size : 32, layout === 'monster' ? size : 40);
    if (layout === 'monster') {
      const k = size / 40;
      a.setBlobScale(0.9 * k * (size > 60 ? 1.4 : 1), 0.55 * k);
    }
    return a;
  }

  despawn(a: PixelActor) {
    destroy(a.gameObject);
  }

  partyActors(): PixelActor[] {
    return [this.player, ...this.followers];
  }

  /** Recreates the follower actors to match the party. */
  syncFollowers() {
    const ids = this.state.party.slice(1).map((m) => m.id);
    for (const f of this.followers.splice(0)) this.despawn(f);
    for (const id of ids) {
      const a = this.spawnActor(id, 'character');
      a.facing = this.player.facing;
      this.followers.push(a);
    }
    this.player.setSheet(this.state.party[0].id, 'character', 32, 40);
    this.lineUpFollowers();
  }

  /** A line of dialogue (already translated); speaker '' = narration. Names / portraits from Cast.json. */
  say(id: string, text: string) {
    return this.ui.say(id ? this.story.speakerName(id) : '', id ? this.story.portrait(id) : null, text);
  }

  npcActor(id: string): PixelActor | null {
    return this.npcs.find((n) => n.npc.npcId === id)?.actor ?? null;
  }

  removeNpc(id: string) {
    const n = this.npcs.find((x) => x.npc.npcId === id);
    if (!n) return;
    n.blocker.active = false;
    n.npc.gameObject.setActive(false);
  }

  /** A hero joins: the NPC version disappears, a follower appears. */
  join(id: string) {
    this.state.addMember(id);
    this.removeNpc(`${id}_npc`);
    this.syncFollowers();
    Sfx.play('levelup');
    this.ui.toast(`<b>${HEROES[id].name}</b> joins the party!`);
  }

  give(id: string, n = 1, silent = false) {
    this.state.give(id, n);
    this.quests.refresh();
    if (!silent) this.ui.toast(`Received <b>${this.menus.itemName(id)}</b>${n > 1 ? ` ×${n}` : ''}`);
  }

  /** Walks an actor to (x, z) at `speed` m/s (cutscenes). */
  async walk(a: PixelActor, x: number, z: number, speed = 3) {
    const p0 = a.transform.position.clone();
    const dx = x - p0.x, dz = z - p0.z, len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    a.facing = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
    a.moving = true;
    const t0 = Time.unscaledTime, dur = len / speed;
    for (;;) {
      const t = Math.min(1, (Time.unscaledTime - t0) / dur);
      const px = p0.x + dx * t, pz = p0.z + dz * t;
      a.transform.position = new Vector3(px, World.groundY(px, pz), pz);
      if (t >= 1) break;
      await this.wait(0);
    }
    a.moving = false;
  }

  face(a: PixelActor, b: PixelActor) {
    const d = b.transform.position.sub(a.transform.position);
    a.facing = Math.abs(d.x) > Math.abs(d.z) ? (d.x > 0 ? 'right' : 'left') : d.z > 0 ? 'down' : 'up';
  }

  setMode(m: Mode) {
    this.mode = m;
    this.player.moving = false;
    for (const f of this.followers) f.moving = false;
    this.velX = this.velZ = 0;
    this.rig?.velocity.set(0, 0, 0);
    this.ui.show('#prompt', false);
  }

  teleport(x: number, z: number, facing = 'down') {
    const y = World.groundY(x, z);
    this.player.transform.position = new Vector3(x, y, z);
    this.player.facing = facing;
    this.velX = this.velZ = 0;
    this.lineUpFollowers();
    this.guide?.reset();
    this.rig.follow(this.player.transform);
    this.rig.snap();
    this.region = -1;
  }

  // ---------------------------------------------------------------- title + new game / load
  async title() {
    this.setMode('title');
    this.ui.closeAll();
    this.ui.show('#hud', false);
    this.ui.show('#battle', false);
    this.ui.show('#ending', false);
    this.player.gameObject.setActive(false);
    this.fx.setAmbient(null, 'none');
    for (const f of this.followers.splice(0)) this.despawn(f);
    for (const m of this.monsters) this.hideMonster(m);
    Sfx.music('title');
    this.titleT = 0;
    this.ui.show('#title', true);
    void this.ui.fade(0, 1.2);
    for (;;) {
      const last = GameState.lastSlot();
      const i = await this.ui.list({
        items: [{ label: 'New Journey' }, { label: 'Continue', disabled: last < 0 }, { label: 'Load Game', disabled: last < 0 }, { label: 'Settings' }],
        x: 0, y: 0, cancel: false, parent: this.ui.q('.title-menu'), index: last >= 0 ? 1 : 0,
      });
      if (i === 0) return this.newGame();
      if (i === 1) return this.loadGame(last);
      if (i === 2) {
        const slot = await this.menus.slotList('Load Game', false);
        if (slot >= 0) return this.loadGame(slot);
      }
      if (i === 3) await this.menus.settingsMenu(640, 380);
    }
  }

  get clock(): ClockFile {
    return this.clockData!.json as ClockFile;
  }

  private async enterWorld() {
    // leave the title first: its orbiting camera (`titleCamera`, run while mode is 'title') would re-frame the
    // lantern over the `follow` of the teleport during the load's fade-in
    this.setMode('event');
    this.ui.show('#title', false);
    this.atmo.setHour(this.state.data.hour ?? this.clock.startHour);
    this.atmo.weather.restore(this.state.data.weather);
    this.player.gameObject.setActive(true);
    this.syncFollowers();
    this.applyWorldState();
    this.ui.show('#hud', true);
    this.ui.invalidateHud();
  }

  async newGame() {
    Sfx.play('confirm');
    await this.ui.fade(1, 0.8);
    this.state = new GameState();
    this.firedTriggers.clear();
    const [sx, sz] = World.places!.start;
    await this.enterWorld();
    this.teleport(sx, sz, 'down');
    this.setMode('event');
    await this.story.run('intro');
    this.setMode('field');
  }

  async loadGame(slot: number) {
    const s = GameState.load(slot);
    if (!s) return;
    Sfx.play('confirm');
    await this.ui.fade(1, 0.6);
    this.state = s;
    this.firedTriggers.clear();
    await this.enterWorld();
    this.teleport(s.data.pos[0], s.data.pos[1], s.data.facing);
    await this.wait(0.3);
    await this.ui.fade(0, 0.6);
    this.ui.toast('Journey loaded.');
    this.setMode('field');
  }

  /** Chests, gates, NPCs that left, the lantern: from the state. */
  applyWorldState() {
    for (const c of this.chests) this.setChestOpen(c, this.state.data.chests.includes(c.chestId));
    for (const g of this.gates) {
      const open = this.state.flag(g.gate.flag) > 0;
      g.blocker.active = !open;
      g.gate.gameObject.setActive(!open);
    }
    for (const n of this.npcs) {
      const id = n.npc.npcId;
      const gone = this.story.npcHidden(id);
      n.npc.gameObject.setActive(!gone);
      n.blocker.active = !gone;
      if (!gone) {
        n.actor.transform.position = n.home.clone();
        n.blocker.x = n.home.x;
        n.blocker.z = n.home.z;
      }
    }
    this.setLanternLit(this.state.flag('ending') > 0);
    this.story.refreshBlockers();
    for (const m of this.monsters) {
      this.hideMonster(m);
      m.respawnAt = 0;
    }
  }

  setChestOpen(c: Chest, open: boolean) {
    const t = c.transform;
    t.find('lidClosed')?.gameObject.setActive(!open);
    t.find('lidOpen')?.gameObject.setActive(open);
  }

  /** BattleHost: the weather of the battlefield. */
  weatherNow() {
    return { ...this.atmo.sky, id: this.atmo.weather.current, night: this.atmo.night };
  }

  /** A night at the inn: fade out, the clock runs to the morning (the weather moves on too), fade in. */
  async sleep() {
    await this.ui.fade(1, 0.7);
    Sfx.music('');
    Sfx.play('save');
    const hours = hoursUntil(this.atmo.hour, this.clock.wakeHour);
    this.atmo.weather.step(0, hours, this.region > 0 ? this.region : 1);
    this.atmo.setHour(this.clock.wakeHour);
    await this.wait(1.3);
    Sfx.music(REGION_MUSIC[this.region] ?? 'field');
    await this.ui.fade(0, 0.9);
  }

  setLanternLit(lit: boolean) {
    this.glowSacred?.setColor('_Color', lit ? [5, 3.2, 1.3, 1] : [1.2, 0.75, 0.35, 1]);
  }

  // ---------------------------------------------------------------- battles
  async battle(group: string[], opts: { boss?: boolean; noEscape?: boolean; music?: string; intro?: string; noGameOver?: boolean; region?: number } = {}): Promise<BattleResult> {
    // foes grow with the region they are met in (Data.REGION_SCALE)
    if (opts.region === undefined) {
      const p = this.player.transform.position;
      opts = { ...opts, region: Math.max(1, World.region(p.x, p.z)) };
    }
    const prevMode = this.mode;
    this.setMode('battle');
    this.ui.show('#prompt', false);
    for (const m of this.monsters) if (m.actor) m.actor.gameObject.setActive(false);
    for (const l of this.lairs) l.actor?.gameObject.setActive(false);
    // villagers standing on the battlefield step out of it for the fight
    const here = this.player.transform.position;
    this.battleHidden = this.npcs.filter((n) => n.actor.gameObject.activeSelf && Math.hypot(n.actor.transform.position.x - here.x, n.actor.transform.position.z - here.z) < 11);
    for (const n of this.battleHidden) n.actor.gameObject.setActive(false);
    const snapshot = JSON.stringify(this.state.data);
    Sfx.play('encounter');
    this.rig.shake(0.3);
    const center = this.player.transform.position.clone();
    this.clearBattleView(center);
    for (;;) {
      const b = new Battle(this, group, opts);
      const result = await b.run(center);
      if (result !== 'lose') {
        this.afterBattle();
        if (result === 'win') this.menus.notesRewards();
        await this.ui.fade(0, 0.4);
        this.mode = prevMode === 'battle' ? 'field' : prevMode;
        return result;
      }
      // defeat: retry or go back to the last shrine
      this.ui.show('#hud', false);
      Sfx.music('');
      await this.ui.fade(0.75, 0.6);
      const i = await this.ui.list({ title: 'The party has fallen...', items: [{ label: 'Retry the battle' }, { label: 'Return to the last shrine' }], x: 640, y: 360, anchor: 'c', cancel: false, width: 340 });
      this.state = new GameState(JSON.parse(snapshot));
      if (i === 0) {
        await this.ui.fade(1, 0.3);
        await this.ui.fade(0, 0.3);
        continue;
      }
      this.afterBattle();
      const s = this.shrines.find((x) => x.shrineId === this.state.data.shrine) ?? this.shrines[0];
      this.state.healAll();
      this.state.data.gold = Math.floor(this.state.data.gold * 0.8);
      const p = s.transform.position;
      this.teleport(p.x, p.z + 2.2, 'down');
      await this.ui.fade(0, 0.6);
      this.ui.toast('The party wakes beside the shrine. (Lost 20% of your gold)');
      this.mode = 'field';
      return 'lose';
    }
  }

  private afterBattle() {
    this.ui.show('#hud', true);
    this.ui.invalidateHud();
    this.rig.follow(this.player.transform);
    for (const m of this.monsters) if (m.actor) m.actor.gameObject.setActive(true);
    for (const l of this.lairs) l.actor?.gameObject.setActive(true);
    for (const n of this.battleHidden) n.actor.gameObject.setActive(true);
    this.battleHidden = [];
    if (this.battleTrees) Terrain.activeTerrain?.terrainData?.setTreeInstances(this.battleTrees, false);
    this.battleTrees = null;
    this.region = -1;
  }

  /**
   * Trees on the battlefield or between the battle camera and the fight (a wedge towards the camera's yaw) are lifted
   * out of the terrain for the battle, so forest fights stay readable; afterBattle puts every tree back.
   */
  private clearBattleView(center: Vector3) {
    const t = Terrain.activeTerrain, d = t?.terrainData;
    if (!t || !d) return;
    const all = d.treeInstances, size = d.size, o = t.transform.position;
    const yaw = (this.rig.yaw * Math.PI) / 180, dx = Math.sin(yaw), dz = Math.cos(yaw);
    const keep = all.filter((tr) => {
      const x = o.x + tr.position.x * size.x - center.x, z = o.z + tr.position.z * size.z - center.z;
      if (x * x + z * z < 7.5 * 7.5) return false;
      const along = x * dx + z * dz;
      return !(along > 0 && along < 20 && Math.abs(x * dz - z * dx) < 6 + along * 0.35);
    });
    if (keep.length === all.length) return;
    this.battleTrees = all;
    d.setTreeInstances(keep, false);
  }

  // ---------------------------------------------------------------- per frame
  update() {
    // (a 0.05 s clamp slowed every move below 20 fps: steps came out uneven whenever the frame time wobbled)
    const dt = Math.min(Time.deltaTime, 0.1);
    if (Input.anyKeyDown || Input.getMouseButtonDown(0)) Sfx.unlock();
    Sfx.update();
    // resolve waits
    if (this.waits.length) {
      const now = Time.unscaledTime;
      const due = this.waits.filter((w) => w.until <= now);
      if (due.length) {
        this.waits = this.waits.filter((w) => w.until > now);
        for (const w of due) w.resolve();
      }
    }
    if (!this.ui?.layer) return;
    if (controls().version !== this.hintsVer) this.refreshHints();
    if (this.mode === 'battle' && Battle.current) {
      if (keyDown('speed')) {
        Battle.current.toggleSpeed();
        this.settings.battleSpeed = Battle.speed;
        GameState.saveSettings(this.settings);
      }
      if (keyDown('auto')) Battle.current.toggleAuto();
    }
    this.ui.update();
    this.fx.update();
    this.atmo.paused = this.mode !== 'field' || this.ui.busy;
    this.atmo.quiet = this.mode === 'battle' || this.mode === 'title';
    this.atmo.update(dt, this.region > 0 ? this.region : 1);
    this.fx.setNight(this.atmo.night && this.atmo.sky.rain < 1);
    if (this.mode === 'title') this.titleCamera(dt);
    if (this.mode === 'field' || this.mode === 'event') this.state.data.playTime += dt;
    if (this.mode === 'field') {
      if (this.settings.autoQuality && !this.ui.busy) {
        const lowered = this.autoQuality.update(this.settings);
        if (lowered) {
          this.applySettings();
          GameState.saveSettings(this.settings);
          this.ui.toast(`Lowered the <b>${lowered}</b> to keep the game smooth. (Settings ▸ Graphics)`);
        }
      }
      if (!this.ui.busy) this.fieldInput(dt);
      this.updateMonsters(dt);
      this.updateLairs();
    }
    if (this.mode === 'field' || this.mode === 'event') {
      this.updateFollowers(dt);
      this.updateNpcs(dt);
      this.updateRegion();
      this.updateHud();
      // the minimap redraws 20 times a second (a 2D canvas redraw every frame cost ~1 ms on weak CPUs)
      if (this.settings.minimap && this.map && Time.unscaledTime >= this.minimapAt) {
        this.minimapAt = Time.unscaledTime + 0.05;
        const p = this.player.transform.position;
        this.map.updateMinimap(p.x, p.z, this.mapMarkers(false));
      }
    }
    if (this.guide && this.player) {
      const show = this.mode === 'field' && !this.ui.busy && this.settings.questGuide;
      this.guide.update(dt, Time.unscaledTime, show, this.player.transform.position, show ? this.guideTarget() : null, this.closedGates());
    }
  }

  private titleCamera(dt: number) {
    this.titleT += dt;
    const [lx, lz] = World.place('lantern');
    const a = this.titleT * 0.05;
    const p = new Vector3(lx + Math.sin(a) * 6, World.groundY(lx, lz) + 2, lz - 6 + Math.cos(a) * 4);
    this.rig.frame(p, 30, 24);
  }

  private fieldInput(dt: number) {
    let x = 0, z = 0;
    // the gamepad stick walks at any angle and speed; keys / the d-pad at full speed in 8 directions
    const stick = controls().move();
    let tilt = 1;
    if (stick.x * stick.x + stick.y * stick.y > 0.04) {
      x = stick.x;
      z = -stick.y;
      tilt = Math.min(1, Math.max(0.35, Math.hypot(x, z)));
    } else {
      if (keyHeld('left')) x -= 1;
      if (keyHeld('right')) x += 1;
      if (keyHeld('up')) z -= 1;
      if (keyHeld('down')) z += 1;
    }
    const pl = this.player;
    const p = pl.transform.position;
    // eased velocity: ~0.1 s to full speed, a short glide to a stop (no snapping between 0 and full speed)
    let wx = 0, wz = 0;
    if (x || z) {
      const len = Math.hypot(x, z);
      const run = keyHeld('run');
      const speed = (run ? 7.2 : 4.4) * tilt;
      wx = (x / len) * speed;
      wz = (z / len) * speed;
      faceToward(pl, x, z);
    }
    const k = 1 - Math.exp(-(x || z ? 16 : 12) * dt);
    this.velX += (wx - this.velX) * k;
    this.velZ += (wz - this.velZ) * k;
    if (!(x || z) && Math.hypot(this.velX, this.velZ) < 0.15) this.velX = this.velZ = 0;
    let speedNow = 0;
    if ((this.velX || this.velZ) && dt > 0) {
      const [nx, nz] = World.slide(p.x, p.z, this.velX * dt, this.velZ * dt, 0.3);
      const moved = Math.hypot(nx - p.x, nz - p.z);
      // against a wall: keep only what really moved (no speed stored up while pushing into it)
      if (moved < Math.hypot(this.velX, this.velZ) * dt * 0.98) {
        this.velX = (nx - p.x) / dt;
        this.velZ = (nz - p.z) / dt;
      }
      speedNow = moved / dt;
      if (moved > 0) {
        pl.transform.position = new Vector3(nx, World.groundY(nx, nz), nz);
        this.stepT += moved;
        if (this.stepT > 1.4) {
          this.stepT = 0;
          Sfx.play('step');
        }
      }
    }
    pl.moving = speedNow > 0.35;
    pl.animRate = Math.min(1.7, Math.max(0.55, speedNow / 4.4));
    this.rig.velocity.set(this.velX, 0, this.velZ);
    // interactions
    this.findInteract();
    if (keyDown('ok') && this.interactTarget) {
      const t = this.interactTarget;
      this.interactTarget = null;
      void this.runEvent(() => this.interact(t.kind, t.obj));
      return;
    }
    if (keyDown('back') || keyDown('menu')) {
      void this.openMenu();
      return;
    }
    if (keyDown('map')) {
      void this.fieldMap();
      return;
    }
    this.discoverShrines();
    // story triggers
    for (const t of this.triggers) {
      const tp = t.transform.position, pp = pl.transform.position;
      const d = Math.hypot(tp.x - pp.x, tp.z - pp.z);
      if (d < t.radius) {
        if (this.firedTriggers.has(t.eventId)) continue;
        this.firedTriggers.add(t.eventId);
        void this.runEvent(() => this.story.run(`trigger_${t.eventId}`));
        return;
      } else if (d > t.radius + 3) this.firedTriggers.delete(t.eventId);
    }
  }

  /** Runs an event script with the field paused. */
  async runEvent(fn: () => Promise<unknown>) {
    this.setMode('event');
    try {
      await fn();
    } catch (e) {
      console.error(e);
    }
    this.ui.closeAll();
    if (this.mode === 'event') this.mode = 'field';
    if (this.mode === 'battle') this.mode = 'field';
    this.ui.invalidateHud();
  }

  private async openMenu() {
    this.setMode('menu');
    Sfx.play('confirm');
    const toTitle = await this.menus.pauseMenu();
    this.ui.closeAll();
    if (toTitle) {
      await this.ui.fade(1, 0.6);
      void this.title();
      return;
    }
    this.mode = 'field';
    this.ui.invalidateHud();
  }

  private findInteract() {
    const p = this.player.transform.position;
    const f = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[this.player.facing as 'down'] ?? [0, 1];
    const probe = (x: number, z: number, r: number) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d > r) return Infinity;
      const facing = d < 0.01 ? 1 : (dx * f[0] + dz * f[1]) / d;
      return facing < -0.2 ? Infinity : d - facing * 0.5;
    };
    let best = Infinity;
    let t: typeof this.interactTarget = null;
    for (const n of this.npcs) {
      if (!n.npc.gameObject.activeSelf) continue;
      const q = n.actor.transform.position, s = probe(q.x, q.z, 1.9);
      if (s < best) (best = s), (t = { kind: 'npc', obj: n });
    }
    for (const c of this.chests) {
      if (this.state.data.chests.includes(c.chestId)) continue;
      const q = c.transform.position, s = probe(q.x, q.z, 1.8);
      if (s < best) (best = s), (t = { kind: 'chest', obj: c });
    }
    for (const sp of this.shrines) {
      const q = sp.transform.position, s = probe(q.x, q.z, 2.3);
      if (s < best) (best = s), (t = { kind: 'shrine', obj: sp });
    }
    for (const c of this.crestShrines) {
      const q = c.transform.position, s = probe(q.x, q.z, 2.3);
      if (s < best) (best = s), (t = { kind: 'crest', obj: c });
    }
    for (const l of this.lairs) {
      if (!l.actor) continue;
      const q = l.actor.transform.position, s = probe(q.x, q.z, 3.2);
      if (s < best) (best = s), (t = { kind: 'lair', obj: l });
    }
    this.interactTarget = t;
    const pr = this.ui.q('#prompt');
    pr.classList.toggle('hidden', !t);
    if (t) {
      const label = { npc: 'Talk', chest: 'Open', shrine: 'Shrine: Save / Rest', crest: 'Crest shrine', lair: 'Challenge' }[t.kind];
      (pr.querySelector('.prompt-text') as HTMLElement).textContent = label;
    }
  }

  private async interact(kind: InteractKind, obj: NpcRt | Chest | SavePoint | CrestShrine | LairRt) {
    this.ui.show('#prompt', false);
    if (kind === 'npc') {
      const n = obj as NpcRt;
      this.face(n.actor, this.player);
      this.face(this.player, n.actor);
      n.target = null;
      n.actor.moving = false;
      await this.story.run(`npc_${n.npc.npcId}`);
    } else if (kind === 'chest') {
      await this.openChest(obj as Chest);
    } else if (kind === 'crest') {
      await this.visitCrestShrine(obj as CrestShrine);
    } else if (kind === 'lair') {
      await this.challengeLair(obj as LairRt);
    } else {
      const s = obj as SavePoint;
      this.lastShrine = s;
      this.state.data.shrine = s.shrineId;
      this.visitShrine(s, false);
      this.state.healAll();
      Sfx.play('save');
      this.ui.toast('The lantern light warms the party. <b>HP / SP fully restored.</b>');
      const i = await this.ui.list({ title: s.label, items: [{ label: 'Save Journey' }, { label: 'Rest (monsters return)' }, { label: 'Leave' }], x: 640, y: 380, anchor: 'c', width: 360 });
      if (i === 0) await this.menus.saveMenu();
      if (i === 1) {
        await this.ui.fade(1, 0.5);
        for (const m of this.monsters) {
          this.hideMonster(m);
          m.respawnAt = 0;
        }
        await this.wait(0.4);
        await this.ui.fade(0, 0.5);
        this.autoSave(true);
      }
    }
  }

  /** Opens a chest: its content (Data.ts CHESTS), then the story's reaction (ink knot found(item)). */
  private async openChest(c: Chest) {
    const st = this.state;
    if (st.data.chests.includes(c.chestId)) return;
    st.data.chests.push(c.chestId);
    Sfx.play('chest');
    this.setChestOpen(c, true);
    this.fx.burst(c.transform.position.add(new Vector3(0, 0.6, 0)), 'sparkle');
    await this.wait(0.35);
    const [id, n] = (CHESTS[c.chestId] ?? 'gold:10').split(':');
    if (id === 'gold') {
      st.data.gold += Number(n);
      Sfx.play('coin');
      this.ui.toast(`The chest holds <b>${n} gold</b>`);
      return;
    }
    this.give(id, Number(n ?? 1));
    await this.story.run('found', id);
    const kind = ITEMS[id]?.kind;
    if (kind !== 'key' && kind !== 'consumable') await this.say('', `*${ITEMS[id].name}*: ${ITEMS[id].desc} (Equip it from Menu ▸ Equipment)`);
  }

  /** A Lantern Crest shrine: the first visit gives the crest (worn from Menu ▸ Crests). */
  private async visitCrestShrine(s: CrestShrine) {
    const c = CRESTS[s.crestId];
    if (!c) return;
    const owned = (this.state.data.crests ??= []);
    if (owned.includes(c.id)) {
      const who = this.state.party.find((m) => m.crest === c.id);
      await this.say('', `The ${c.name} glows softly.${who ? ` ${HEROES[who.id].name} wears its light.` : ' Wear it from Menu ▸ Crests.'}`);
      return;
    }
    owned.push(c.id);
    Sfx.play('levelup');
    this.fx.burst(s.transform.position.add(new Vector3(0, 1.2, 0)), 'levelup');
    this.rig.shake(0.2);
    await this.story.run('crest_found', c.id);
    this.ui.toast(`Found the <b>${c.name}</b> (${c.job}). Wear it from Menu ▸ Crests (${controls().hint('menu')}).`);
    this.autoSave(true);
  }

  /** Shows the mini-bosses of lairs near the player (until they are defeated), with a dark aura. */
  private updateLairs() {
    const pp = this.player.transform.position;
    for (const l of this.lairs) {
      const id = l.lair.enemyId;
      const d = ENEMIES[id];
      const h = l.lair.transform.position;
      const near = Math.hypot(h.x - pp.x, h.z - pp.z) < 60;
      const show = near && !!d && this.state.flag(`lair:${id}`) === 0;
      if (show && !l.actor) {
        l.actor = this.spawnActor(d.sheet, 'monster', d.size);
        l.actor.transform.position = new Vector3(h.x, World.groundY(h.x, h.z), h.z);
        l.actor.facing = 'down';
        l.actor.setPose('idle');
      } else if (!show && l.actor) {
        this.despawn(l.actor);
        l.actor = null;
      }
      if (l.actor && Time.time > l.puff) {
        l.puff = Time.time + 1.6 + Math.random();
        this.fx.burst(l.actor.transform.position.add(new Vector3(0, 0.4, 0)), 'dark');
      }
    }
  }

  /** A mini-boss in its lair: confirm, fight (no escape), remember the victory. */
  private async challengeLair(l: LairRt) {
    const id = l.lair.enemyId;
    const d = ENEMIES[id];
    if (!d || !l.actor) return;
    this.face(this.player, l.actor);
    await this.story.run('lair', id);
    const i = await this.ui.list({ title: d.name, items: [{ label: 'Fight', desc: 'There is no escape once the battle starts.' }, { label: 'Leave' }], x: 640, y: 380, anchor: 'c', width: 320, showDesc: true });
    if (i !== 0) return;
    const res = await this.battle([id], { boss: true, noEscape: true, music: 'boss', intro: `${d.name} — the terror of ${LAIRS[id]?.title ?? 'this place'}!` });
    if (res === 'win') {
      this.state.setFlag(`lair:${id}`, 1);
      if (l.actor) this.despawn(l.actor);
      l.actor = null;
      this.ui.toast(`<b>${d.name}</b> is defeated! The way is safe again.`);
      this.autoSave(true);
    }
  }

  /** A monster fell in battle (quest objectives). */
  onDefeat(enemyId: string) {
    this.quests.onDefeat(enemyId);
  }

  /** Writes position into the state (before saving). */
  capturePosition() {
    const p = this.player.transform.position;
    this.state.data.pos = [p.x, p.z];
    this.state.data.facing = this.player.facing;
    this.state.data.hour = this.atmo.hour;
    this.state.data.weather = this.atmo.weather.save();
  }

  /** Restarts the footstep trail with the followers lined up behind the leader (spawn, teleport). */
  private lineUpFollowers() {
    const p = this.player.transform.position;
    const back = ({ down: [0, -1], up: [0, 1], left: [1, 0], right: [-1, 0] } as Record<string, number[]>)[this.player.facing] ?? [0, 1];
    // the line goes behind the leader when that ground is walkable, else straight down the screen
    const reach = FOLLOW_GAP * (this.followers.length + 1);
    const dir = World.walkable(p.x + back[0] * reach, p.z + back[1] * reach, 0.3) ? back : [0, 1];
    this.trailX.length = this.trailZ.length = this.trailS.length = 0;
    for (let s = reach; s >= 0; s -= 0.25) this.addCrumb(p.x + dir[0] * s, p.z + dir[1] * s);
    this.followers.forEach((f, i) => {
      const d = FOLLOW_GAP * (i + 1), x = p.x + dir[0] * d, z = p.z + dir[1] * d;
      f.transform.position = new Vector3(x, World.groundY(x, z), z);
      f.facing = this.player.facing;
      f.moving = false;
    });
  }

  private addCrumb(x: number, z: number) {
    const n = this.trailS.length;
    const s = n ? this.trailS[n - 1] + Math.hypot(x - this.trailX[n - 1], z - this.trailZ[n - 1]) : 0;
    this.trailX.push(x);
    this.trailZ.push(z);
    this.trailS.push(s);
    if (n + 1 > 400) {
      this.trailX.shift();
      this.trailZ.shift();
      this.trailS.shift();
    }
  }

  /**
   * Followers walk the leader's own line, FOLLOW_GAP metres apart along it: the point they aim for slides
   * continuously as the leader moves (no hopping between sparse footprints), and they stop when the leader stops.
   */
  private updateFollowers(dt: number) {
    const p = this.player.transform.position;
    const n = this.trailS.length;
    if (!n || Math.hypot(p.x - this.trailX[n - 1], p.z - this.trailZ[n - 1]) >= 0.1) this.addCrumb(p.x, p.z);
    const last = this.trailS.length - 1;
    // the trail ends at the leader itself (not at the last footprint): the followers' goal slides continuously
    const tail = Math.hypot(p.x - this.trailX[last], p.z - this.trailZ[last]);
    const head = this.trailS[last] + tail;
    const k = 1 - Math.exp(-25 * dt);
    let j = last;
    this.followers.forEach((f, i) => {
      const want = head - FOLLOW_GAP * (i + 1);
      if (want < this.trailS[0]) return;
      let tx: number, tz: number;
      if (want >= this.trailS[last]) {
        const t = tail > 0 ? (want - this.trailS[last]) / tail : 0;
        tx = this.trailX[last] + (p.x - this.trailX[last]) * t;
        tz = this.trailZ[last] + (p.z - this.trailZ[last]) * t;
      } else {
        while (j > 0 && this.trailS[j - 1] > want) j--;
        const a = Math.max(0, j - 1), s0 = this.trailS[a], s1 = this.trailS[j];
        const t = s1 > s0 ? (want - s0) / (s1 - s0) : 0;
        tx = this.trailX[a] + (this.trailX[j] - this.trailX[a]) * t;
        tz = this.trailZ[a] + (this.trailZ[j] - this.trailZ[a]) * t;
      }
      const q = f.transform.position;
      const nx = q.x + (tx - q.x) * k, nz = q.z + (tz - q.z) * k;
      const dx = nx - q.x, dz = nz - q.z, speed = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
      if (Math.abs(dx) + Math.abs(dz) > 1e-5) f.transform.position = new Vector3(nx, World.groundY(nx, nz), nz);
      f.moving = speed > 0.35;
      f.animRate = Math.min(1.7, Math.max(0.55, speed / 4.4));
      if (f.moving) faceToward(f, dx, dz);
    });
  }

  private updateNpcs(dt: number) {
    const pp = this.player.transform.position;
    for (const n of this.npcs) {
      if (!n.npc.gameObject.activeSelf || n.npc.wander <= 0 || this.mode !== 'field') continue;
      const q = n.actor.transform.position;
      if (Math.hypot(pp.x - q.x, pp.z - q.z) < 2.5) {
        n.actor.moving = false;
        continue;
      }
      if (!n.target) {
        n.wait -= dt;
        n.actor.moving = false;
        if (n.wait <= 0) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * n.npc.wander;
          n.target = new Vector3(n.home.x + Math.cos(a) * r, 0, n.home.z + Math.sin(a) * r);
        }
        continue;
      }
      const dx = n.target.x - q.x, dz = n.target.z - q.z, d = Math.hypot(dx, dz);
      if (d < 0.1) {
        n.target = null;
        n.wait = 2 + Math.random() * 4;
        continue;
      }
      const s = Math.min(d, 1.6 * dt);
      const [nx, nz] = World.slide(q.x, q.z, (dx / d) * s, (dz / d) * s, 0.3, n.blocker);
      if (nx === q.x && nz === q.z) {
        n.target = null;
        n.wait = 1;
        continue;
      }
      n.actor.transform.position = new Vector3(nx, World.groundY(nx, nz), nz);
      n.actor.moving = true;
      n.actor.facing = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
      n.blocker.x = nx;
      n.blocker.z = nz;
    }
  }

  // ---------------------------------------------------------------- wandering monsters
  private hideMonster(m: FieldMonster) {
    if (m.actor) this.despawn(m.actor);
    m.actor = null;
  }

  private updateMonsters(dt: number) {
    const pp = this.player.transform.position;
    const now = Time.time;
    const off = this.settings.encounterRate <= 0;
    for (const m of this.monsters) {
      const h = m.home;
      const far = Math.hypot(h.x - pp.x, h.z - pp.z) > 70;
      if (!m.actor) {
        if (off || far || now < m.respawnAt || Math.hypot(h.x - pp.x, h.z - pp.z) < 14) continue;
        const table = encounterTable(m.spawn.region, this.atmo.night, this.atmo.weather.current, Math.random());
        m.group = table[Math.floor(Math.random() * table.length)];
        const d = ENEMIES[m.group[0]];
        m.actor = this.spawnActor(d.sheet, 'monster', d.size);
        m.actor.transform.position = h.clone();
        m.wanderTo = null;
        m.wait = Math.random() * 2;
        continue;
      }
      if (off || far) {
        this.hideMonster(m);
        continue;
      }
      const a = m.actor;
      const q = a.transform.position;
      const stunned = now < m.stunUntil;
      a.tint = stunned ? [0.6, 0.6, 0.8, 1] : [1, 1, 1, 1];
      if (stunned) continue;
      const dxp = pp.x - q.x, dzp = pp.z - q.z, dp = Math.hypot(dxp, dzp);
      if (dp < 1.15) {
        void this.runEvent(async () => {
          const res = await this.battle(m.group);
          if (res === 'win') {
            this.hideMonster(m);
            m.respawnAt = Time.time + 150;
          } else if (res === 'escape') m.stunUntil = Time.time + 6;
          else {
            this.hideMonster(m);
            m.respawnAt = Time.time + 20;
          }
        });
        return;
      }
      const chase = dp < 7 * Math.max(0.5, this.settings.encounterRate) && Math.hypot(q.x - h.x, q.z - h.z) < 16;
      let tx: number, tz: number, speed: number;
      if (chase) {
        tx = pp.x;
        tz = pp.z;
        speed = 3.6;
      } else {
        if (!m.wanderTo) {
          m.wait -= dt;
          a.moving = false;
          if (m.wait > 0) continue;
          const ang = Math.random() * Math.PI * 2, r = 1 + Math.random() * 5;
          m.wanderTo = new Vector3(h.x + Math.cos(ang) * r, 0, h.z + Math.sin(ang) * r);
        }
        tx = m.wanderTo.x;
        tz = m.wanderTo.z;
        speed = 1.3;
      }
      const dx = tx - q.x, dz = tz - q.z, d = Math.hypot(dx, dz);
      if (d < 0.15) {
        m.wanderTo = null;
        m.wait = 1 + Math.random() * 3;
        continue;
      }
      const s = Math.min(d, speed * dt);
      const [nx, nz] = World.slide(q.x, q.z, (dx / d) * s, (dz / d) * s, 0.35);
      if (nx === q.x && nz === q.z) m.wanderTo = null;
      a.transform.position = new Vector3(nx, World.groundY(nx, nz), nz);
      a.moving = true;
      a.flipX = dx > 0;
    }
  }

  // ---------------------------------------------------------------- regions + HUD
  private updateRegion() {
    const p = this.player.transform.position;
    const r = World.region(p.x, p.z);
    if (r === this.region || r === 0) return;
    const first = this.region < 0;
    this.region = r;
    const name = this.story.regionName(r);
    if (this.mode === 'field' || first) {
      if (!first || this.mode === 'field') this.ui.banner(name, this.story.regionKind(r));
    }
    if (!first && this.mode === 'field') this.autoSave();
    Sfx.music(this.state.flag('ending') ? 'ending' : REGION_MUSIC[r] ?? 'field');
    this.fx.setAmbient(this.player.transform, r === 4 ? 'forest' : r >= 5 ? 'ruins' : r === 1 ? 'village' : 'meadow');
    this.atmo.setMood(MOODS[r] ?? MOODS[0]);
    this.ui.invalidateHud();
  }

  objective(): string {
    return this.quests.stepText('main');
  }

  // ---------------------------------------------------------------- map, shrines, auto-save
  /** Markers of the minimap / world map: the party, the tracked target, visited shrines, the inn and shops. */
  mapMarkers(world: boolean, selected = ''): MapMarker[] {
    const out: MapMarker[] = [];
    const visited = this.state.data.shrines ?? [];
    for (const s of this.shrines) {
      if (!visited.includes(s.shrineId)) continue;
      const p = s.transform.position;
      out.push({ x: p.x, z: p.z, kind: 'shrine', label: world ? s.label : undefined, selected: s.shrineId === selected });
    }
    const inn = World.places?.places.inn;
    if (inn) out.push({ x: inn[0], z: inn[1], kind: 'inn', label: world ? 'Golden Goose Inn' : undefined });
    for (const [id, kind, label] of [['hilda', 'shop', 'General Store'], ['smith', 'smith', 'Smithy']] as const) {
      const n = this.npcs.find((x) => x.npc.npcId === id && x.npc.gameObject.activeSelf);
      if (n) out.push({ x: n.home.x, z: n.home.z, kind, label: world ? label : undefined });
    }
    const t = this.settings.questGuide || world ? this.guideTarget() : null;
    if (t) out.push({ x: t.x, z: t.z, kind: 'target' });
    const p = this.player.transform.position;
    const angle = ({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 } as Record<string, number>)[this.player.facing] ?? 0;
    out.push({ x: p.x, z: p.z, kind: 'player', angle });
    return out;
  }

  /** The Map key in the field. */
  private async fieldMap() {
    this.setMode('menu');
    Sfx.play('confirm');
    await this.openMap();
    if (this.mode === 'menu') this.mode = 'field';
    this.ui.invalidateHud();
  }

  /**
   * The world map: the parchment with markers and a list of visited shrines; picking one travels there.
   * Returns true when the party travelled (the pause menu then closes).
   */
  async openMap(): Promise<boolean> {
    if (!this.map) return false;
    const box = document.createElement('div');
    box.className = 'worldmap';
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 620;
    box.appendChild(canvas);
    const legend = document.createElement('div');
    legend.className = 'wm-legend';
    legend.innerHTML = '<span><i class="lg lg-target"></i>Quest</span><span><i class="lg lg-shrine"></i>Shrine</span><span><i class="lg lg-inn"></i>Inn</span><span><i class="lg lg-shop"></i>Store</span><span><i class="lg lg-smith"></i>Smithy</span>';
    box.appendChild(legend);
    this.ui.layer.appendChild(box);
    const regions: Record<number, string> = {};
    for (let r = 1; r <= 6; r++) regions[r] = this.story.regionName(r);
    const visited = this.shrines.filter((s) => (this.state.data.shrines ?? []).includes(s.shrineId));
    let selected = '';
    let raf = 0;
    const draw = () => {
      this.map!.render(canvas, this.mapMarkers(true, selected), regions);
      raf = requestAnimationFrame(draw);
    };
    draw();
    const here = this.player.transform.position;
    let travelled = false;
    try {
      for (;;) {
        const items = visited.map((s) => {
          const p = s.transform.position;
          return { label: s.label, right: `${Math.round(Math.hypot(p.x - here.x, p.z - here.z))} m`, desc: `${this.story.regionName(World.region(p.x, p.z))} · travel to this shrine.` };
        });
        items.push({ label: 'Close', right: '', desc: visited.length ? 'Shrines you have visited glow on the map.' : 'Visit a lantern shrine to travel back to it from here.' });
        const i = await this.ui.list({
          title: 'Fast Travel', x: 40, y: 70, width: 300, items, showDesc: true,
          onMove: (k) => (selected = visited[k]?.shrineId ?? ''),
        });
        if (i < 0 || i >= visited.length) break;
        const s = visited[i];
        const c = await this.ui.list({ title: `Travel to ${s.label}?`, items: [{ label: 'Travel' }, { label: 'Cancel' }], x: 640, y: 360, anchor: 'c', width: 320 });
        if (c !== 0) continue;
        cancelAnimationFrame(raf);
        box.remove();
        Sfx.play('wind');
        await this.ui.fade(1, 0.5);
        const p = s.transform.position;
        this.teleport(p.x, p.z + 2.2, 'down');
        this.lastShrine = s;
        await this.wait(0.35);
        await this.ui.fade(0, 0.6);
        this.ui.toast(`The lantern light carries the party to <b>${s.label}</b>.`);
        travelled = true;
        break;
      }
    } finally {
      cancelAnimationFrame(raf);
      box.remove();
    }
    return travelled;
  }

  /** Walking near a shrine discovers it (fast travel). */
  private discoverShrines() {
    const p = this.player.transform.position;
    for (const s of this.shrines) {
      const q = s.transform.position;
      if (Math.abs(q.x - p.x) < 6 && Math.abs(q.z - p.z) < 6) this.visitShrine(s, true);
    }
  }

  private visitShrine(s: SavePoint, toast: boolean) {
    const list = (this.state.data.shrines ??= []);
    if (list.includes(s.shrineId)) return;
    list.push(s.shrineId);
    if (toast) {
      Sfx.play('save');
      this.ui.toast(`Shrine found: <b>${s.label}</b>. Travel back to it from the map (${controls().hint('map')}).`);
    }
  }

  /** Saves into the Auto slot (Settings ▸ Auto-Save): entering a region, after resting. */
  autoSave(force = false) {
    if (!this.settings.autoSave || this.state.flag('ending') > 0) return;
    const now = Time.unscaledTime;
    if (!force && now - this.lastAutoSave < 20) return;
    this.lastAutoSave = now;
    this.capturePosition();
    this.state.save(AUTO_SLOT);
    const el = this.ui.q('#autosave');
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  /** Where a monster lives (Monster Notes): the regions whose encounter tables list it, day / night. */
  habitats(id: string): string {
    const lairs: Record<string, number> = { alphawolf: 4, warden: 6 };
    for (const [k, v] of Object.entries(LAIRS)) lairs[k] = v.region;
    if (lairs[id]) return this.story.regionName(lairs[id]);
    const weathers: string[] = [];
    const out: string[] = [];
    for (const [r, table] of Object.entries(REGION_ENCOUNTER)) {
      const day = ENCOUNTERS[table]?.some((g) => g.includes(id));
      const night = ENCOUNTERS[`${table}_night`]?.some((g) => g.includes(id));
      for (const [key, groups] of Object.entries(ENCOUNTERS)) {
        const [r0, w] = key.split('_');
        if (r0 === table && w && w !== 'night' && groups.some((g) => g.includes(id)) && !weathers.includes(`${this.story.regionName(Number(r))} (${w})`)) weathers.push(`${this.story.regionName(Number(r))} (${w})`);
      }
      if (!day && !night) continue;
      const name = this.story.regionName(Number(r));
      if (!out.some((s) => s.startsWith(name))) out.push(day && night ? name : day ? name : `${name} (night)`);
    }
    return [...out, ...weathers.filter((w) => !out.includes(w.split(' (')[0]))].join(', ');
  }

  /** The quest the guide follows: the one picked in Menu ▸ Quests, else the main quest, else any open one. */
  trackedQuest(): string | null {
    const book = this.quests;
    const open = (id: string | undefined) => !!id && !!book.def(id) && book.step(id) >= 0 && !book.done(id);
    const t = this.state.data.tracked;
    if (open(t)) return t!;
    if (open('main')) return 'main';
    return Object.keys(this.state.data.quests).find((id) => open(id)) ?? null;
  }

  /** Where the tracked quest's current step leads (Quests.json `target`), the nearest valid one of a list. */
  private guideTarget(): GuideTarget | null {
    const id = this.trackedQuest();
    if (!id) return null;
    const step = this.quests.step(id);
    const spec = this.quests.def(id)!.steps[step]?.target;
    if (!spec) return null;
    const p = this.player.transform.position;
    let best: GuideTarget | null = null, bestD = Infinity;
    for (const s of Array.isArray(spec) ? spec : [spec]) {
      const at = this.resolveTarget(s);
      if (!at) continue;
      const d = Math.hypot(at[0] - p.x, at[1] - p.z);
      if (d < bestD) (bestD = d), (best = { x: at[0], z: at[1], key: `${id}:${step}:${s}` });
    }
    return best;
  }

  /** One target of Quests.json (see StorySpec QuestTarget) → world (x, z), null when it no longer applies. */
  resolveTarget(spec: string): [number, number] | null {
    const colon = spec.indexOf(':');
    const kind = spec.slice(0, colon), name = spec.slice(colon + 1);
    const at = (t: { position: Vector3 }): [number, number] => [t.position.x, t.position.z];
    switch (kind) {
      case 'npc': {
        const n = this.npcs.find((x) => x.npc.npcId === name && x.npc.gameObject.activeSelf);
        return n ? at(n.actor.transform) : null;
      }
      case 'chest': {
        if (this.state.data.chests.includes(name)) return null;
        const c = this.chests.find((x) => x.chestId === name);
        return c ? at(c.transform) : null;
      }
      case 'trigger': {
        const t = this.triggers.find((x) => x.eventId === name);
        return t ? at(t.transform) : null;
      }
      case 'shrine': {
        const s = this.shrines.find((x) => x.shrineId === name);
        return s ? at(s.transform) : null;
      }
      case 'place':
        return World.places?.places[name] ?? null;
      case 'monster': {
        const p = this.player.transform.position;
        let best: [number, number] | null = null, bestD = Infinity;
        for (const m of this.monsters) {
          if (!m.actor || !m.actor.gameObject.activeSelf || !m.group.includes(name)) continue;
          const q = m.actor.transform.position, d = Math.hypot(q.x - p.x, q.z - p.z);
          if (d < bestD) (bestD = d), (best = [q.x, q.z]);
        }
        return best;
      }
    }
    return null;
  }

  /** Closed gates block the guide's path too. */
  private closedGates(): Blocker[] {
    const out: Blocker[] = [];
    for (const g of this.gates) if (g.blocker.active) out.push(g.blocker);
    return out;
  }

  private updateHud() {
    const st = this.state;
    const key = `${this.region}|${st.data.gold}|${this.objective()}|${st.party.map((m) => `${m.id}${m.level}:${m.hp}:${m.sp}:${m.poison}`).join(',')}`;
    this.ui.hud(key, () => {
      this.ui.q('#party').innerHTML = st.party
        .map((m) => {
          const s = statsOf(m);
          return `<div class="pm${m.hp <= 0 ? ' ko' : ''}"><i class="pt pt-${m.id}"></i><div class="pm-info"><div class="pm-top"><span class="pm-lv">Lv ${m.level}</span><span class="pm-name">${HEROES[m.id].name}</span>${m.poison ? '<span class="poison">PSN</span>' : ''}</div>
            <div class="bar hp${m.hp < s.hp * 0.3 ? ' low' : ''}"><i style="width:${(100 * m.hp) / s.hp}%"></i></div><div class="bar sp"><i style="width:${(100 * m.sp) / s.sp}%"></i></div>
            <div class="pm-nums"><span>HP ${m.hp}/${s.hp}</span><span>SP ${m.sp}/${s.sp}</span></div></div></div>`;
        })
        .join('');
      this.ui.q('#area .area-name').textContent = this.story.regionName(this.region);
      this.ui.q('#gold .gold-value').textContent = String(st.data.gold);
      this.ui.q('#objective .obj-text').textContent = this.objective();
    });
    const clock = `${this.atmo.clockText} · ${this.atmo.sky.label}`;
    if (clock !== this.clockShown) {
      this.clockShown = clock;
      this.ui.q('#clock .clk-time').textContent = this.atmo.clockText;
      this.ui.q('#clock .clk-weather').textContent = this.atmo.sky.label;
      this.ui.q('#clock .clk-icon').textContent = this.atmo.night ? '☾' : this.atmo.sky.rain > 1 ? '☂' : this.atmo.sky.clouds > 0.3 ? '☁' : '☀';
    }
  }
}


