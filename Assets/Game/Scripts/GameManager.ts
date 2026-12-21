// The game: title screen, exploration (player, followers, NPCs, chests, shrines, wandering monsters, story
// triggers), menus and battles. The story itself is data (Story/*.ink, Quests.json, Cast.json, World.json) played by
// StoryRunner; quests are tracked by QuestBook; menus live in Menus.ts.
import { Application, Color, GameObject, Input, JsonAsset, Light, Material, Mesh, MeshFilter, MeshRenderer, MonoBehaviour, QualitySettings, RenderSettings, RuntimePlatform, Screen, SleepTimeout, Terrain, Time, TreeInstance, Vector3, destroy, field, instantiate } from '@pia/core';
import { UIDocument } from 'com.pia.ui-toolkit';
import { Volume } from 'com.pia.urp';
import { AchievementBook, type AchievementsFile } from './Achievements';
import { Atmosphere } from './Atmosphere';
import { Sfx } from './Audio';
import { Battle, type BattleResult } from './Battle';
import { CameraRig } from './CameraRig';
import { controls } from './Controls';
import { CHESTS, CRESTS, ENCOUNTERS, type FishSpot, ENEMIES, HEROES, ITEMS, LAIRS, MEALS, REGION_ENCOUNTER, REGION_MUSIC, encounterTable, livesIn } from './Data';
import { BossLair, Chest, CrestShrine, EnemySpawn, EventTrigger, FishingSpot, FlagObject, Gate, Lore, Npc, PuzzleSwitch, SavePoint, TravelPoint } from './Entities';
import { type CalendarFile, type DateInfo, type Placement, type SchedulesFile, dateOf, festivalDay, festivalNow, fishCandidates, fishSize, pickFish, placementOf, reelOf, seasonLook } from './Life';
import { Seasons } from './Seasons';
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
import { TouchControls, touchScreen } from './Touch';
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

type InteractKind = 'npc' | 'chest' | 'shrine' | 'crest' | 'lair' | 'fish' | 'stall' | 'lantern' | 'travel' | 'read' | 'puzzle';

/** A Lantern Festival interaction point: the stalls (a shop) and the Sacred Lantern (sky lanterns). */
interface FestivalSpot { kind: 'stall' | 'lantern'; x: number; z: number }

type InteractObj = NpcRt | Chest | SavePoint | CrestShrine | LairRt | FishingSpot | FestivalSpot | TravelPoint | Lore | PuzzleSwitch;

/**
 * The Lantern Sight: each hero's light opens another way into a villager's story (ink knot sight_<npc>_<verb>,
 * shown when that hero is in the party; one-time verbs are hidden once the knot set its flag of the same name).
 */
const SIGHT_VERBS = [
  { verb: 'ask', hero: 'alden', label: 'Ask', repeat: false, desc: "Alden's lantern shows what weighs on someone's heart." },
  { verb: 'mend', hero: 'mira', label: 'Mend', repeat: false, desc: "Mira's healing light mends what is hurt or broken." },
  { verb: 'barter', hero: 'kael', label: 'Barter', repeat: true, desc: 'Kael haggles: trade what the party carries for what it needs.' },
  { verb: 'read', hero: 'vivienne', label: 'Read', repeat: false, desc: 'Vivienne reads old writing, runes and maps.' },
];

interface NpcRt {
  npc: Npc;
  actor: PixelActor;
  home: Vector3;
  blocker: Blocker;
  target: Vector3 | null;
  wait: number;
  /** wander radius now (the Npc's own, or its schedule entry's) */
  wanderR: number;
  /** daily schedule (Schedules.json): the spot it is at or walking to */
  spot: string;
  goal: Placement | null;
  /** the planned walk there (x, z pairs) */
  path: Float32Array | null;
  pathI: number;
  pathN: number;
  /** indoors by its schedule (hidden; the player can knock at the door it went in by) */
  inside: boolean;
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
  7: [[0.84, 0.88, 0.9, 1], 80, 440],
  8: [[0.82, 0.87, 0.9, 1], 70, 420],
  9: [[0.8, 0.86, 0.92, 1], 60, 380],
  10: [[0.84, 0.88, 0.94, 1], 50, 320],
  11: [[0.82, 0.88, 0.96, 1], 45, 300],
  12: [[0.78, 0.82, 0.92, 1], 35, 240],
  13: [[0.32, 0.3, 0.36, 1], 18, 110],
  14: [[0.22, 0.24, 0.34, 1], 14, 90],
};
/** the field's ambient particles by region (Fx.setAmbient) */
const FISH_TITLE: Record<FishSpot, string> = { river: 'Fishing · Silvermere', deep: 'Fishing · Deep Pool', sea: 'Fishing · Saltmere Sea', ice: 'Ice Fishing · Mirrorfrost' };
const AMBIENT: Record<number, string> = { 1: 'village', 4: 'forest', 5: 'ruins', 6: 'ruins', 7: 'village', 13: 'ruins', 14: 'ruins' };
/** root objects that belong to no area (the rest of the roots without "Area " are Cloudvale's) */
const SHARED_ROOTS = new Set(['Main Camera', 'Sun', 'Global Volume', 'Game', 'UI', 'Player', 'FX', 'Camp', 'Actor Template', 'Quest Guide']);
/** the solution of the brazier puzzle: the pair "that faces the rising sun" (east: braziers 1 and 3) */
const BRAZIER_SOLUTION = 0b1010;

export class GameManager extends MonoBehaviour {
  @field(JsonAsset) walkData: JsonAsset | null = null;
  /** walk grids of the other areas (Places.json "areas" order after Cloudvale) */
  @field([() => JsonAsset]) areaWalks: JsonAsset[] = [];
  @field(() => Material) beamMaterial: Material | null = null;
  @field(JsonAsset) clockData: JsonAsset | null = null;
  @field(JsonAsset) weatherData: JsonAsset | null = null;
  @field(JsonAsset) placesData: JsonAsset | null = null;
  @field({ type: JsonAsset, header: 'Story data' }) storyInk: JsonAsset | null = null;
  @field(JsonAsset) questsData: JsonAsset | null = null;
  @field(JsonAsset) castData: JsonAsset | null = null;
  @field(JsonAsset) worldData: JsonAsset | null = null;
  @field(JsonAsset) achievementsData: JsonAsset | null = null;
  @field({ type: JsonAsset, header: 'Living world' }) calendarData: JsonAsset | null = null;
  @field(JsonAsset) schedulesData: JsonAsset | null = null;
  @field([() => Material]) foliageMaterials: Material[] = [];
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
  /** the on-screen stick + buttons (null until the UI is ready) */
  touch: TouchControls | null = null;
  achievements: AchievementBook | null = null;
  private achTimer = 0;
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
  private travelPoints: TravelPoint[] = [];
  private lores: Lore[] = [];
  private switches: PuzzleSwitch[] = [];
  private flagObjects: FlagObject[] = [];
  /** root objects of each area (switched on only where the party is) */
  private areaRoots = new Map<string, GameObject[]>();
  /** the area the party is in ('' before the first teleport) */
  area = '';
  private beams: GameObject[] = [];
  private monsters: FieldMonster[] = [];
  private region = -1;
  private waits: { until: number; resolve: () => void }[] = [];
  private stepT = 0;
  private lastShrine: SavePoint | null = null;
  private titleT = 0;
  /** events running (runEvent) and a `> title` waiting for them to end */
  private eventDepth = 0;
  private titlePending = false;
  private firedTriggers = new Set<string>();
  /** the parchment map (minimap + world map) */
  map: MapView | null = null;
  private hintsVer = -1;
  private lastAutoSave = -1e9;
  private interactTarget: { kind: InteractKind; obj: InteractObj } | null = null;
  /** seasons + wet ground */
  private seasons: Seasons | null = null;
  private fishing: FishingSpot[] = [];
  private festivalRoot: GameObject | null = null;
  /** the Campfire Talk fire (scene object, hidden until a talk) */
  private campfireGo: GameObject | null = null;
  private tallProps: [number, number][] = [];
  private festivalSpots: FestivalSpot[] = [];
  private festivalBlockers: Blocker[] = [];
  festivalOn = false;
  /** the living world updates 4 times a second (seasons, festival, schedules) */
  private lifeT = 0;
  private lifeHours = 0;
  private lifeForce = true;
  private dateCache: DateInfo | null = null;
  private dateDay = -1;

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
    World.load(this.walkData!.json, this.placesData!.json as PlacesData, this.areaWalks.filter((a) => !!a).map((a) => a.json));
    this.collectAreaRoots();
    for (const n of GameObject.findObjectsByType(Npc, true)) {
      const actor = n.getComponent(PixelActor)!;
      const p = n.transform.position.clone();
      this.npcs.push({ npc: n, actor, home: p, blocker: World.addBlocker(p.x, p.z, 0.45), target: null, wait: 1 + Math.random() * 3, wanderR: n.wander, spot: '', goal: null, path: null, pathI: 0, pathN: 0, inside: false });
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
    this.fishing = GameObject.findObjectsByType(FishingSpot, true);
    this.travelPoints = GameObject.findObjectsByType(TravelPoint, true);
    this.lores = GameObject.findObjectsByType(Lore, true);
    this.switches = GameObject.findObjectsByType(PuzzleSwitch, true);
    this.flagObjects = GameObject.findObjectsByType(FlagObject, true);
    // the festival group: shown during the festival, its stalls / crates / poles block the way only then
    this.festivalRoot = GameObject.find('Festival') ?? null;
    for (const t of this.festivalRoot?.transform.children ?? []) {
      const p = t.position, name = t.gameObject.name;
      const stall = name.startsWith('Festival Stall');
      if (stall) this.festivalSpots.push({ kind: 'stall', x: p.x, z: p.z });
      const r = stall ? 1.3 : name === 'Festival Crate' || name === 'Festival Barrel' ? 0.45 : name === 'Festival Pole' ? 0.25 : 0;
      if (!r) continue;
      const b = World.addBlocker(p.x, p.z, r);
      b.active = false;
      this.festivalBlockers.push(b);
    }
    {
      const [lx, lz] = World.place('lantern');
      this.festivalSpots.push({ kind: 'lantern', x: lx, z: lz });
    }
    this.festivalRoot?.setActive(false);
    this.campfireGo = GameObject.find('Campfire') ?? null;
    // tall thin props (they don't block the walk grid) a cutscene camera must not look through
    this.tallProps = [];
    for (const g of ['Village', 'Riverside', 'Meadow', 'Forest', 'Ruins'])
      for (const t of GameObject.find(g)?.transform.children ?? [])
        if (/^(Lantern Post|Torch|Banner|Signpost|Crossroads Sign|Stone Pillar|Broken Pillar|Barrel|Crate|Haystack)/.test(t.gameObject.name)) this.tallProps.push([t.position.x, t.position.z]);
    this.campfireGo?.setActive(false);
    this.seasons = new Seasons(this.foliageMaterials);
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
    const ach = this.achievementsData?.json as AchievementsFile | undefined;
    if (ach) {
      this.achievements = new AchievementBook(ach.achievements, (c) => this.story.cond(c));
      this.achievements.onUnlock = (a) => this.ui.achievement(a.icon, a.name, a.desc);
    }
    this.applySettings();
    void this.boot();
  }

  private async boot() {
    await this.ui.ready;
    this.map = new MapView();
    this.map.attachMinimap(this.ui.q('#hud'));
    this.touch = new TouchControls(this.ui.q('#layer').parentElement!, this.ui.q('#battle'), () => this.ui.doc.panelSize.scale || 1);
    // phones / tablets: the screen stays awake while the game runs
    if (Application.isMobilePlatform) Screen.sleepTimeout = SleepTimeout.NeverSleep;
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
    if (this.seasons) this.seasons.setGrassDensity(this.settings.grass);
    else if (t) t.detailObjectDensity = this.settings.grass;
    QualitySettings.renderScale = this.settings.renderScale;
    for (const v of GameObject.findObjectsByType(Volume, true)) v.enabled = this.settings.post;
    if (Battle.current === null) Battle.speed = this.settings.battleSpeed;
    if (this.ui?.layer) this.ui.q('#minimap')?.classList.toggle('hidden', !this.settings.minimap);
    if (this.touch) {
      const on = this.settings.touch === 'On' || (this.settings.touch === 'Auto' && touchScreen());
      this.touch.setEnabled(on);
      controls().touchDevice = this.touch.device;
      if (on && touchScreen()) controls().setScheme('touch');
      else if (!on && controls().scheme === 'touch') controls().setScheme('kb');
      this.ui.q('#layer').parentElement!.classList.toggle('touch-ui', on);
      this.refreshHints();
    }
  }

  /** Desktop and Android builds can close themselves (the web and iOS can't). */
  get canQuit() {
    const p = Application.platform;
    return p === RuntimePlatform.WindowsPlayer || p === RuntimePlatform.OSXPlayer || p === RuntimePlatform.LinuxPlayer || p === RuntimePlatform.Android;
  }

  /** Difficulty multipliers (BattleHost). */
  difficulty() {
    const d = DIFFICULTY[this.settings.difficulty] ?? DIFFICULTY.Normal;
    // New Game+: foes grow 30 % per round (EXP / gold a little)
    const n = this.state?.data.ngPlus ?? 0;
    return n > 0 ? { hp: d.hp * (1 + 0.3 * n), atk: d.atk * (1 + 0.3 * n), xp: d.xp * (1 + 0.15 * n), gold: d.gold * (1 + 0.15 * n) } : d;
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
    this.enterArea(World.areaAt(x, z));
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

  // ---------------------------------------------------------------- areas
  /** Sorts the scene's root objects by area: "Area <name>" roots, the shared ones, the rest = Cloudvale. */
  private collectAreaRoots() {
    const roots = this.gameObject.scene?.getRootGameObjects() ?? [];
    for (const a of World.areas) this.areaRoots.set(a.info.id, []);
    for (const r of roots) {
      if (SHARED_ROOTS.has(r.name)) continue;
      const area = r.name.startsWith('Area ') ? World.areas.find((a) => `Area ${a.info.name}` === r.name)?.info.id : 'cloudvale';
      if (area) this.areaRoots.get(area)?.push(r);
    }
  }

  /**
   * The party enters an area: only its roots stay on (terrain, props, people), the walk grid, map, quest guide,
   * seasons and weather odds follow it; field monsters of the old area go away.
   */
  enterArea(id: string) {
    if (id === this.area) return;
    this.area = id;
    for (const [aid, roots] of this.areaRoots) for (const r of roots) if (r.activeSelf !== (aid === id)) r.setActive(aid === id);
    // keep the festival group hidden unless it runs (its root is Cloudvale's)
    this.festivalRoot?.setActive(this.festivalOn && id === 'cloudvale');
    World.setArea(id);
    this.guide?.rebuild();
    this.map?.rebuild();
    this.seasons?.retarget();
    for (const m of this.monsters) this.hideMonster(m);
    if (this.atmo) this.applySeason();
    this.lifeForce = true;
    this.region = -1;
    this.applyPuzzles();
  }

  /** A travel point: to another area (or across the water), when its condition holds. */
  private async travel(tp: TravelPoint) {
    if (tp.requires && !this.story.cond(tp.requires)) {
      await this.say('', tp.lock || 'The way is closed for now.');
      return;
    }
    const d = World.places?.travel?.[tp.to];
    if (!d) return;
    const other = d.area !== World.area;
    const where = other ? World.areaInfo(d.area)?.name ?? tp.label : tp.label;
    const i = await this.ui.list({ title: tp.label, items: [{ label: other ? `Travel to ${where}` : 'Board' }, { label: 'Stay' }], x: 640, y: 380, anchor: 'c', width: 360 });
    if (i !== 0) return;
    Sfx.play(other ? 'wind' : 'door');
    await this.ui.fade(1, other ? 0.7 : 0.5);
    this.teleport(d.pos[0], d.pos[1], d.facing);
    await this.wait(other ? 0.5 : 0.3);
    await this.ui.fade(0, 0.7);
    if (other) this.ui.toast(`<b>${where}</b>`);
    this.autoSave(true);
  }

  /** Gates (flags, night doors), flag objects and puzzle visuals from the state. */
  private applyGates() {
    const night = !!this.atmo?.night;
    for (const g of this.gates) {
      const open = g.gate.night ? night : this.state.flag(g.gate.flag) > 0;
      g.blocker.active = !open;
      if (g.gate.gameObject.activeSelf === open) g.gate.gameObject.setActive(!open);
    }
    for (const f of this.flagObjects) {
      const on = (this.state.flag(f.flag) > 0) === f.show;
      if (f.gameObject.activeSelf !== on) f.gameObject.setActive(on);
    }
  }

  /** The Undercroft puzzles: lit braziers (flag uc_brz bits), mirror turns (flag uc_mir, 2 bits each), the beam. */
  applyPuzzles() {
    const solvedB = this.state.flag('uc_braziers') > 0;
    const bits = solvedB ? BRAZIER_SOLUTION : this.state.flag('uc_brz');
    for (const s of this.switches) {
      if (s.puzzle === 'braziers') s.transform.find('Flame')?.gameObject.setActive(((bits >> s.index) & 1) === 1);
      else if (s.puzzle === 'mirrors') s.transform.eulerAngles = new Vector3(0, this.mirrorState(s.index) * 45, 0);
    }
    this.drawBeam();
  }

  private mirrorState(i: number) {
    return (this.state.flag('uc_mir') >> (i * 2)) & 3;
  }

  /**
   * Traces the lantern stone's beam through the mirror hall: mirror states 1 = "/", 3 = "\" turn it, 0 / 2 let a
   * beam along them pass and stop one that strikes their face. Returns the segments and whether the receiver is lit.
   */
  traceBeam(): { segs: [number, number, number, number][]; lit: boolean } {
    const src = GameObject.find('Mirror Source'), rcv = GameObject.find('Mirror Receiver');
    const segs: [number, number, number, number][] = [];
    if (!src || !rcv) return { segs, lit: false };
    const mirrors = this.switches.filter((s) => s.puzzle === 'mirrors');
    const r = rcv.transform.position, s0 = src.transform.position;
    const bounds = World.areaInfo('undercroft')?.bounds;
    const ox = bounds?.[0] ?? 0, oz = bounds?.[1] ?? 0;
    const minX = ox + 34, maxX = ox + 94, minZ = oz + 22, maxZ = oz + 56;
    let x = s0.x, z = s0.z, dx = 1, dz = 0;
    let lit = false;
    let last: PuzzleSwitch | null = null;
    for (let bounce = 0; bounce < 10; bounce++) {
      // the nearest mirror / the receiver ahead on this line
      let best = Infinity, hit: PuzzleSwitch | null = null, toRcv = false;
      for (const m of mirrors) {
        if (m === last) continue;
        const p = m.transform.position;
        const along = (p.x - x) * dx + (p.z - z) * dz, side = Math.abs((p.x - x) * dz - (p.z - z) * dx);
        if (along > 0.3 && side < 0.6 && along < best) (best = along), (hit = m), (toRcv = false);
      }
      {
        const along = (r.x - x) * dx + (r.z - z) * dz, side = Math.abs((r.x - x) * dz - (r.z - z) * dx);
        if (along > 0.3 && side < 0.6 && along < best) (best = along), (hit = null), (toRcv = true);
      }
      if (best === Infinity) {
        // to the wall of the hall
        const t = dx > 0 ? maxX - x : dx < 0 ? x - minX : dz > 0 ? maxZ - z : z - minZ;
        segs.push([x, z, x + dx * t, z + dz * t]);
        break;
      }
      const nx = x + dx * best, nz = z + dz * best;
      segs.push([x, z, nx, nz]);
      x = nx;
      z = nz;
      if (toRcv) {
        lit = true;
        break;
      }
      const st = this.mirrorState(hit!.index);
      if (st === 1) [dx, dz] = [-dz, -dx];
      else if (st === 3) [dx, dz] = [dz, dx];
      else if ((st === 0 && dz !== 0) || (st === 2 && dx !== 0)) break; // strikes the face edge-on: stops
      last = hit;
    }
    return { segs, lit };
  }

  private drawBeam() {
    if (this.area !== 'undercroft' || !this.beamMaterial) {
      for (const b of this.beams) b.setActive(false);
      return;
    }
    const { segs } = this.traceBeam();
    const y = World.groundY(segs[0]?.[0] ?? 0, segs[0]?.[1] ?? 0) + 1.65;
    while (this.beams.length < segs.length) {
      const go = new GameObject('Mirror Beam');
      go.addComponent(MeshFilter).mesh = Mesh.fromRef('builtin:Cube');
      const mr = go.addComponent(MeshRenderer);
      mr.sharedMaterials = [this.beamMaterial];
      mr.castShadows = false;
      mr.receiveShadows = false;
      this.beams.push(go);
    }
    this.beams.forEach((b, i) => {
      const s = segs[i];
      b.setActive(!!s);
      if (!s) return;
      const len = Math.hypot(s[2] - s[0], s[3] - s[1]);
      b.transform.position = new Vector3((s[0] + s[2]) / 2, y, (s[1] + s[3]) / 2);
      b.transform.localScale = new Vector3(Math.abs(s[2] - s[0]) > 0.01 ? len : 0.14, 0.14, Math.abs(s[3] - s[1]) > 0.01 ? len : 0.14);
    });
  }

  /** Lights / douses a brazier, or turns a mirror; solving opens the puzzle's door. */
  private async usePuzzle(s: PuzzleSwitch) {
    if (s.puzzle === 'braziers') {
      if (this.state.flag('uc_braziers') > 0) {
        await this.say('', 'The braziers burn steadily. The Door of Dawn stands open.');
        return;
      }
      const bits = this.state.flag('uc_brz') ^ (1 << s.index);
      this.state.setFlag('uc_brz', bits);
      Sfx.play((bits >> s.index) & 1 ? 'fire' : 'cancel');
      this.fx.burst(s.transform.position.add(new Vector3(0, 1.8, 0)), (bits >> s.index) & 1 ? 'fire' : 'ash');
      this.applyPuzzles();
      if (bits === BRAZIER_SOLUTION) {
        await this.wait(0.5);
        this.state.setFlag('uc_braziers');
        await this.solvedDoor('Door of Dawn');
        await this.story.run('puzzle_braziers');
      }
      return;
    }
    if (s.puzzle === 'mirrors') {
      if (this.state.flag('uc_mirrors') > 0) {
        await this.say('', 'The mirrors hold the beam on the receiver. The Door of Dusk stands open.');
        return;
      }
      const v = this.state.flag('uc_mir');
      const st = (this.mirrorState(s.index) + 1) & 3;
      this.state.setFlag('uc_mir', (v & ~(3 << (s.index * 2))) | (st << (s.index * 2)));
      Sfx.play('cursor');
      this.applyPuzzles();
      if (this.traceBeam().lit) {
        await this.wait(0.5);
        Sfx.play('levelup');
        const r = GameObject.find('Mirror Receiver');
        if (r) this.fx.burst(r.transform.position.add(new Vector3(0, 1.8, 0)), 'light');
        this.state.setFlag('uc_mirrors');
        await this.solvedDoor('Door of Dusk');
        await this.story.run('puzzle_mirrors');
      }
    }
  }

  /** A puzzle door opens: the camera looks at it, it rises away in light. */
  private async solvedDoor(name: string) {
    const g = this.gates.find((x) => x.gate.gameObject.name === name);
    if (!g) return;
    const p = g.gate.transform.position.clone();
    this.rig.frame(p, 12, 32);
    await this.wait(0.6);
    Sfx.play('door');
    this.rig.shake(0.25);
    this.fx.burst(p.add(new Vector3(0, 1.6, 0)), 'light');
    this.applyGates();
    await this.wait(1.0);
    this.rig.follow(this.player.transform);
  }

  // ---------------------------------------------------------------- title + new game / load
  /**
   * Back to the title screen from a story (`> title`). Inside an event the title waits for the event's end:
   * runEvent closes every modal there, which closed the title menu opened before (the ending left a title screen
   * without a menu).
   */
  requestTitle() {
    if (this.eventDepth > 0) this.titlePending = true;
    else void this.title();
  }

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
        items: [{ label: 'New Journey' }, { label: 'Continue', disabled: last < 0 }, { label: 'Load Game', disabled: last < 0 }, { label: 'Settings' }, { label: 'New Journey+', disabled: !GameState.clearedSlots().length }, ...(this.canQuit ? [{ label: 'Quit Game' }] : [])],
        x: 0, y: 0, cancel: false, parent: this.ui.q('.title-menu'), index: last >= 0 ? 1 : 0,
      });
      if (i === 5) {
        GameState.saveSettings(this.settings);
        Application.quit();
        continue;
      }
      if (i === 0) return this.newGame();
      if (i === 1) return this.loadGame(last);
      if (i === 2) {
        const slot = await this.menus.slotList('Load Game', false);
        if (slot >= 0) return this.loadGame(slot);
      }
      if (i === 3) await this.menus.settingsMenu(640, 380);
      if (i === 4) {
        const slot = await this.menus.slotList('New Journey+ · carry over from', false, true);
        const old = slot >= 0 ? GameState.summary(slot) : null;
        if (old) return this.newGame(GameState.plusFrom(old));
      }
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
    this.applySeason();
    this.lifeForce = true;
    this.dateDay = -1;
    this.player.gameObject.setActive(true);
    this.syncFollowers();
    this.applyWorldState();
    this.ui.show('#hud', true);
    this.ui.invalidateHud();
  }

  async newGame(plus?: GameState) {
    Sfx.play('confirm');
    await this.ui.fade(1, 0.8);
    this.state = plus ?? new GameState();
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
    this.applyGates();
    this.applyPuzzles();
    for (const n of this.npcs) {
      const id = n.npc.npcId;
      const gone = this.story.npcHidden(id);
      n.inside = false;
      n.path = null;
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
    this.updateSchedules(true);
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
    const nextDay = this.atmo.hour >= this.clock.wakeHour;
    this.atmo.weather.step(0, hours, this.region > 0 ? this.region : 1);
    this.atmo.setHour(this.clock.wakeHour);
    if (nextDay) this.newDay();
    this.lifeForce = true;
    this.updateSchedules(true);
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
        // drops / steals count for "collect" objectives at once (a lair's item left its quest without a target)
        this.quests.refresh();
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
    const meal = this.state.data.meal?.id;
    if (meal) {
      this.state.mealBattle();
      if (!this.state.data.meal) this.ui.toast(`The <b>${MEALS[meal]?.name ?? 'meal'}</b> has worn off.`);
    }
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
    this.touch?.update(this.mode);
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
    const hourBefore = this.atmo.hour;
    const hours = this.atmo.update(dt, this.region > 0 ? this.region : 1);
    if (this.mode !== 'title' && this.mode !== 'boot') {
      if (this.atmo.hour < hourBefore - 12) this.newDay();
      this.updateLife(dt, hours);
    }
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
          // the ground decides the sound; Cloudvale's winter snow covers grass, paths and stones
          let s = World.surfaceAt(nx, nz);
          const sn = this.seasons?.snowCover ?? 0;
          if (sn > 0.45 && s !== 'wood' && s !== 'water' && s !== 'ice') s = 'snow';
          Sfx.footstep(s, (this.seasons?.wetness ?? 0) > 0.55, speedNow > 5.5);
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
    if ((this.achTimer -= Time.unscaledDeltaTime) <= 0) {
      this.achTimer = 1.5;
      this.achievements?.check();
    }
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
    this.eventDepth++;
    try {
      await fn();
    } catch (e) {
      console.error(e);
    }
    this.eventDepth--;
    this.ui.closeAll();
    if (this.titlePending && this.eventDepth === 0) {
      this.titlePending = false;
      void this.title();
      return;
    }
    if (this.mode === 'event') this.mode = 'field';
    if (this.mode === 'battle') this.mode = 'field';
    this.ui.invalidateHud();
    if (this.mode === 'field') {
      // a cutscene that framed something and forgot `> follow`: the field camera comes back anyway
      if (this.rig.framing) this.rig.follow(this.player.transform);
      this.achievements?.check();
    }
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
    // the tracked quest's NPC wins over a bystander standing next to it (Granny and Little Nell share a bench)
    let questNpcs: string[] | null = null;
    for (const n of this.npcs) {
      if (!n.npc.gameObject.activeSelf && !n.inside) continue;
      const q = n.actor.transform.position;
      let s = probe(q.x, q.z, n.inside ? 2.2 : 1.9);
      if (s === Infinity) continue;
      questNpcs ??= this.questNpcIds();
      if (questNpcs.includes(n.npc.npcId)) s -= 0.6;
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
    for (const f of this.fishing) {
      const q = f.transform.position, s = probe(q.x, q.z, 2.4);
      if (s < best) (best = s), (t = { kind: 'fish', obj: f });
    }
    for (const tp of this.travelPoints) {
      if (!tp.gameObject.activeInHierarchy) continue;
      const q = tp.transform.position, s = probe(q.x, q.z, 2.4);
      if (s < best) (best = s), (t = { kind: 'travel', obj: tp });
    }
    for (const l of this.lores) {
      if (!l.gameObject.activeInHierarchy) continue;
      const q = l.transform.position, s = probe(q.x, q.z, 2.0);
      if (s < best) (best = s), (t = { kind: 'read', obj: l });
    }
    for (const sw of this.switches) {
      if (!sw.gameObject.activeInHierarchy) continue;
      const q = sw.transform.position, s = probe(q.x, q.z, 2.2);
      if (s < best) (best = s), (t = { kind: 'puzzle', obj: sw });
    }
    if (this.festivalOn) {
      for (const fs of this.festivalSpots) {
        const s = probe(fs.x, fs.z, fs.kind === 'stall' ? 2.6 : 3.4);
        if (s < best) (best = s), (t = { kind: fs.kind, obj: fs });
      }
    }
    this.interactTarget = t;
    const pr = this.ui.q('#prompt');
    pr.classList.toggle('hidden', !t);
    if (t) {
      const knock = t.kind === 'npc' && (t.obj as NpcRt).inside;
      const label = knock
        ? 'Knock'
        : t.kind === 'travel'
          ? (t.obj as TravelPoint).label
          : t.kind === 'read'
            ? (t.obj as Lore).label
            : t.kind === 'puzzle'
              ? (t.obj as PuzzleSwitch).puzzle === 'mirrors' ? 'Turn the mirror' : 'Light / douse'
              : { npc: 'Talk', chest: 'Open', shrine: 'Shrine: Save / Rest', crest: 'Crest shrine', lair: 'Challenge', fish: 'Fish', stall: 'Festival stalls', lantern: 'Sky lanterns' }[t.kind];
      (pr.querySelector('.prompt-text') as HTMLElement).textContent = label;
    }
  }

  private async interact(kind: InteractKind, obj: InteractObj) {
    this.ui.show('#prompt', false);
    if (kind === 'npc') {
      let n = obj as NpcRt;
      const knocked = n.inside;
      if (knocked) {
        // several villagers inside one house (rain sends a family home): call for one of them
        const p = n.actor.transform.position;
        const home = this.npcs.filter((x) => x.inside && Math.hypot(x.actor.transform.position.x - p.x, x.actor.transform.position.z - p.z) < 0.8);
        if (home.length > 1) {
          Sfx.play('door');
          const i = await this.ui.list({
            title: 'Who do you call for?',
            items: [...home.map((x) => ({ label: this.story.speakerName(x.npc.npcId), desc: '' })), { label: 'Leave', desc: '' }],
            x: 640, y: 430, anchor: 'c', width: 300,
          });
          if (i < 0 || i >= home.length) return;
          n = home[i];
        }
        // a knock: the villager steps out to talk, then goes back in
        Sfx.play('door');
        await this.wait(0.35);
        n.npc.gameObject.setActive(true);
      }
      this.face(n.actor, this.player);
      this.face(this.player, n.actor);
      n.target = null;
      n.actor.moving = false;
      const knot = await this.npcMenu(n);
      if (knot) await this.story.run(knot);
      if (knocked && n.inside) {
        n.npc.gameObject.setActive(false);
        Sfx.play('door');
      }
    } else if (kind === 'fish') {
      await this.goFishing(obj as FishingSpot);
    } else if (kind === 'travel') {
      await this.travel(obj as TravelPoint);
    } else if (kind === 'read') {
      await this.story.run((obj as Lore).knot);
    } else if (kind === 'puzzle') {
      await this.usePuzzle(obj as PuzzleSwitch);
    } else if (kind === 'stall') {
      await this.menus.shop('festival', this.story.tr('Festival Stalls'));
    } else if (kind === 'lantern') {
      await this.releaseLantern();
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
      const camp = this.state.party.length > 1;
      const items = [{ label: 'Save Journey' }, { label: 'Rest (monsters return)' }, ...(camp ? [{ label: 'Campfire Talk' }] : []), { label: 'Leave' }];
      const i = await this.ui.list({ title: s.label, items, x: 640, y: 380, anchor: 'c', width: 360 });
      if (i === 0) await this.menus.saveMenu();
      if (i === 2 && camp) await this.campfire(s);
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
    if (kind === 'weapon' || kind === 'armor' || kind === 'accessory') await this.say('', `*${ITEMS[id].name}*: ${ITEMS[id].desc} (Equip it from Menu ▸ Equipment)`);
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
      if (!n.npc.gameObject.activeSelf || this.mode !== 'field') continue;
      if (n.path) {
        this.walkPath(n, dt, pp);
        continue;
      }
      if (n.wanderR <= 0) continue;
      const q = n.actor.transform.position;
      if (Math.hypot(pp.x - q.x, pp.z - q.z) < 2.5) {
        n.actor.moving = false;
        continue;
      }
      if (!n.target) {
        n.wait -= dt;
        n.actor.moving = false;
        if (n.wait <= 0) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * n.wanderR;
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

  // ---------------------------------------------------------------- the living world: calendar, seasons, festival, schedules
  get calendar(): CalendarFile {
    return this.calendarData!.json as CalendarFile;
  }
  private get schedules(): SchedulesFile | null {
    return (this.schedulesData?.json as SchedulesFile) ?? null;
  }
  /** Days since the journey began. */
  get dayIndex() {
    return this.state.data.day ?? 0;
  }
  /** Today's date (Calendar.json). */
  date(): DateInfo {
    const day = this.dayIndex;
    if (day !== this.dateDay || !this.dateCache) {
      this.dateDay = day;
      this.dateCache = dateOf(this.calendar, day);
    }
    return this.dateCache;
  }

  /** The season's weather odds (Calendar.json weather weights: no snow outside winter; the pass snows all year). */
  private applySeason() {
    this.atmo.weather.weights = (World.areaInfo()?.snow ?? 0) > 0 ? null : this.calendar.seasons[this.date().season].weather;
  }

  /** Midnight (or a night at the inn): the day counter moves on. */
  private newDay() {
    this.state.data.day = this.dayIndex + 1;
    this.applySeason();
    const d = this.date(), cal = this.calendar;
    if (festivalDay(cal, this.dayIndex)) this.ui.toast(`Today is the <b>${cal.festival.name}</b>! Stalls open in the square at ${cal.festival.from}:00.`);
    else if (d.day === 1) this.ui.toast(`<b>${d.name}</b> comes to the valley.`);
  }

  /** Seasons + wet ground, the festival and villagers' routines, a few times a second. */
  private updateLife(dt: number, hours: number) {
    this.lifeT += dt;
    this.lifeHours += hours;
    if (this.lifeT < 0.25 && !this.lifeForce) return;
    const cal = this.calendar, day = this.dayIndex, h = this.atmo.hour, sky = this.atmo.sky;
    // night doors (the Moon Door) and flag objects
    this.applyGates();
    if (this.seasons) {
      const snowing = (sky.snow ?? 0) > 1;
      this.seasons.forceSnow = World.areaInfo()?.snow || null;
      if (this.lifeForce) {
        this.seasons.wetness = sky.wet;
        if (snowing) this.seasons.snowCover = 1;
      }
      this.seasons.update(seasonLook(cal, day, h), sky.wet, this.lifeHours, this.lifeT, snowing, this.date().id === 'winter');
    }
    this.lifeT = this.lifeHours = 0;
    const fest = festivalNow(cal, day, h);
    if (fest !== this.festivalOn || this.lifeForce) this.setFestival(fest, !this.lifeForce && this.mode === 'field');
    this.lifeForce = false;
    if (this.mode === 'field') this.updateSchedules(false);
  }

  private setFestival(on: boolean, announce: boolean) {
    const changed = on !== this.festivalOn;
    this.festivalOn = on;
    this.festivalRoot?.setActive(on);
    for (const b of this.festivalBlockers) b.active = on;
    if (changed && on && announce) {
      Sfx.play('levelup');
      this.ui.toast(`The <b>${this.calendar.festival.name}</b> has begun! Stalls in the square, and sky lanterns at the Sacred Lantern.`);
    }
  }

  /**
   * Villagers follow their routines (Schedules.json): a new spot means a walk along a planned path when the player
   * may see it, else a jump; spots indoors hide them at their door. `snap` = jump everyone (loading, sleeping).
   */
  private updateSchedules(snap: boolean) {
    const file = this.schedules, sky = this.atmo.sky;
    if (!file) return;
    const wet = sky.rain > 1 || (sky.snow ?? 0) > 1;
    const pp = this.player.transform.position;
    for (const n of this.npcs) {
      const id = n.npc.npcId;
      if (!file.npcs[id] || this.story.npcHidden(id)) continue;
      const p = placementOf(file, id, this.atmo.hour, wet, this.festivalOn);
      if (!p || (p.spot === n.spot && !snap)) continue;
      n.spot = p.spot;
      n.goal = p;
      const q = n.actor.transform.position;
      const unseen = Math.hypot(q.x - pp.x, q.z - pp.z) > 45 && Math.hypot(p.x - pp.x, p.z - pp.z) > 45;
      if (snap || unseen) {
        this.arrive(n, true);
        continue;
      }
      if (n.inside) this.setInside(n, false);
      const path = this.guide?.planner.find(q.x, q.z, p.x, p.z, this.festivalOn ? this.festivalBlockers : []);
      if (!path || path.count < 2) {
        this.arrive(n, true);
        continue;
      }
      n.path = path.points;
      n.pathN = path.count;
      n.pathI = 1;
      n.target = null;
    }
  }

  /** A villager walks its planned path (waits while the player stands in the way). */
  private walkPath(n: NpcRt, dt: number, pp: Vector3) {
    const q = n.actor.transform.position;
    if (Math.hypot(pp.x - q.x, pp.z - q.z) < 1.4) {
      n.actor.moving = false;
      return;
    }
    let step = 1.9 * dt, x = q.x, z = q.z, dx = 0, dz = 0;
    const pts = n.path!;
    while (step > 0 && n.pathI < n.pathN) {
      const tx = pts[2 * n.pathI], tz = pts[2 * n.pathI + 1];
      dx = tx - x;
      dz = tz - z;
      const d = Math.hypot(dx, dz);
      if (d <= step) {
        x = tx;
        z = tz;
        step -= d;
        n.pathI++;
      } else {
        x += (dx / d) * step;
        z += (dz / d) * step;
        step = 0;
      }
    }
    n.actor.transform.position = new Vector3(x, World.groundY(x, z), z);
    n.blocker.x = x;
    n.blocker.z = z;
    n.actor.moving = true;
    n.actor.animRate = 0.85;
    if (Math.abs(dx) + Math.abs(dz) > 1e-4) faceToward(n.actor, dx, dz);
    if (n.pathI >= n.pathN) this.arrive(n, false);
  }

  private arrive(n: NpcRt, jump: boolean) {
    const p = n.goal;
    n.path = null;
    if (!p) return;
    const y = World.groundY(p.x, p.z);
    if (jump) {
      n.actor.transform.position = new Vector3(p.x, y, p.z);
      n.blocker.x = p.x;
      n.blocker.z = p.z;
    }
    n.home = new Vector3(p.x, y, p.z);
    n.wanderR = p.wander;
    n.target = null;
    n.wait = 1 + Math.random() * 2;
    n.actor.moving = false;
    n.actor.animRate = 1;
    if (p.face) n.actor.facing = p.face;
    if (p.hidden && !jump) {
      const pl = this.player.transform.position;
      if (Math.hypot(pl.x - p.x, pl.z - p.z) < 18) Sfx.play('door');
    }
    this.setInside(n, p.hidden);
  }

  private setInside(n: NpcRt, inside: boolean) {
    n.inside = inside;
    n.npc.gameObject.setActive(!inside);
    n.blocker.active = !inside;
  }

  /** Talk, or one of the party's Lantern Sight verbs where the story has a scene for it (SIGHT_VERBS). */
  private async npcMenu(n: NpcRt): Promise<string | null> {
    const id = n.npc.npcId;
    const talk = this.festivalOn && this.story.has(`fest_${id}`) ? `fest_${id}` : `npc_${id}`;
    const opts: { label: string; knot: string; desc: string }[] = [];
    for (const v of SIGHT_VERBS) {
      const knot = `sight_${id}_${v.verb}`;
      if (!this.story.has(knot) || !this.state.member(v.hero)) continue;
      if (!v.repeat && this.state.flag(knot) > 0) continue;
      opts.push({ label: `✦ ${v.label} (${HEROES[v.hero].name})`, knot, desc: v.desc });
    }
    if (!opts.length) return talk;
    const i = await this.ui.list({
      title: this.story.speakerName(id),
      items: [{ label: 'Talk', desc: 'An ordinary chat.' }, ...opts.map((o) => ({ label: o.label, desc: o.desc })), { label: 'Leave', desc: '' }],
      x: 640, y: 430, anchor: 'c', width: 340, showDesc: true,
    });
    if (i === 0) return talk;
    if (i > 0 && i <= opts.length) return opts[i - 1].knot;
    return null;
  }

  /** Campfire Talk at a shrine: the party sits round a fire and talks (ink knot `campfire`). */
  private async campfire(s: SavePoint) {
    const sp = s.transform.position;
    // in front of the shrine (the camera looks from +z): the first spot with room round the fire and nothing
    // (lantern posts, fences) on the line between the fire and the camera
    const clear = (x: number, z: number) => {
      if (!World.walkable(x, z, 1.2)) return false;
      for (let k = 1.5; k <= 7; k += 0.75) if (!World.walkable(x, z + k, 0.45)) return false;
      for (const [px, pz] of this.tallProps) if (Math.abs(px - x) < 1.3 && pz > z - 1.8 && pz < z + 8) return false;
      return true;
    };
    const spots: [number, number][] = [[0, 3.4], [3.2, 2.8], [-3.2, 2.8], [0, 4.6], [4.4, 1.2], [-4.4, 1.2], [0, 2.4]];
    const [ox, oz] = spots.find(([dx, dz]) => clear(sp.x + dx, sp.z + dz)) ?? [0, 2.4];
    const cx = sp.x + ox;
    const cz = sp.z + oz;
    const party = this.partyActors();
    const saved = party.map((a) => ({ p: a.transform.position.clone(), f: a.facing }));
    await this.ui.fade(1, 0.5);
    const fireAt = new Vector3(cx, World.groundY(cx, cz), cz);
    const fire = this.campfireGo;
    if (fire) {
      fire.transform.position = fireAt;
      fire.transform.localScale = new Vector3(1.3, 1.3, 1.3);
      fire.setActive(true);
    }
    const light = fire?.getComponentInChildren(Light) ?? null;
    party.forEach((a, i) => {
      // a half ring on the far side of the fire (both sides and behind it), facing the camera across it
      const t = party.length === 1 ? 0.3 : 0.1 + (i / (party.length - 1)) * 0.8;
      const ang = Math.PI + t * Math.PI;
      const x = cx + Math.cos(ang) * 1.6, z = cz + Math.sin(ang) * 1.25;
      a.transform.position = new Vector3(x, World.groundY(x, z), z);
      faceToward(a, cx - x, cz - z);
      a.moving = false;
      a.setPose('kneel');
    });
    // the fire sits in the upper middle of the screen (the dialogue box covers the lower third)
    this.rig.frame(fireAt.add(new Vector3(0, -0.4, 1.9)), 8.5, 26);
    this.rig.snap();
    let burning = true;
    void (async () => {
      while (burning) {
        if (light) light.intensity = 2.8 + Math.random() * 0.9;
        await this.wait(0.15);
      }
    })();
    await this.ui.fade(0, 0.6);
    await this.story.run('campfire');
    await this.ui.fade(1, 0.5);
    burning = false;
    fire?.setActive(false);
    party.forEach((a, i) => {
      a.setPose('idle');
      a.transform.position = saved[i].p;
      a.facing = saved[i].f;
    });
    this.lineUpFollowers();
    this.rig.follow(this.player.transform);
    this.rig.snap();
    await this.ui.fade(0, 0.5);
  }

  /** Fishing at a FishingSpot (Data.FISH, Life.ts): wait for the bite, then reel inside the zone. */
  private async goFishing(f: FishingSpot) {
    if (this.state.flag('wendel_rod') <= 0) {
      await this.say('', f.kind === 'river' || f.kind === 'deep'
        ? 'The Silvermere runs deep and clear here. Without a rod there is nothing to do but watch it... Old Wendel fishes by the bridge — he might lend you one.'
        : 'Without a rod there is nothing to do but watch the water... Old Wendel fishes by the bridge in Thornbury — he might lend you one.');
      return;
    }
    const q = f.transform.position, p = this.player.transform.position;
    faceToward(this.player, q.x - p.x, q.z - p.z);
    const d = this.date();
    const spot: FishSpot = f.kind === 'deep' || f.kind === 'sea' || f.kind === 'ice' ? f.kind : 'river';
    const fish = pickFish(fishCandidates(spot, this.atmo.hour, this.atmo.weather.current, d.id), Math.random());
    if (!fish) {
      await this.say('', 'Not a ripple. Nothing seems to bite here right now.');
      return;
    }
    const reel = reelOf(fish.difficulty);
    this.player.setPose('item');
    Sfx.play('wind');
    const r = await this.ui.timing({
      title: FISH_TITLE[spot],
      hint: `${controls().hint('ok')} when the float dips, then inside the gold zone · ${controls().hint('back')} gives up`,
      zone: reel.zone, speed: reel.speed, hits: reel.hits, misses: reel.misses, wait: 1.4 + Math.random() * 3.4, bite: reel.bite, cls: 'fishing',
    });
    this.player.setPose('idle');
    if (r.cancelled) return;
    if (!r.ok) {
      Sfx.play('miss');
      this.ui.toast(r.early ? 'Too early — the fish took fright.' : r.late ? 'Too slow — it stole the bait.' : 'The line went slack. It got away!');
      return;
    }
    const size = fishSize(fish, Math.random());
    const first = this.state.caught(fish.id) === 0;
    const record = this.state.addCatch(fish.id, size);
    this.give(fish.id, 1, true);
    Sfx.play(fish.id === 'oldboot' ? 'buzz' : 'chest');
    this.fx.burst(q.add(new Vector3(0, 0.3, 0)), 'sparkle');
    if (fish.id === 'oldboot') {
      this.ui.toast('You reel in... an <b>Old Boot</b>. Wendel will laugh.');
      return;
    }
    const name = ITEMS[fish.id]?.name ?? fish.id;
    let msg = `Caught a <b>${name}</b>! ${size.toFixed(1)} cm${record && !first ? ' — a new record!' : ''}`;
    if (first) msg += ' (new in the Fishing Log)';
    const meal = first ? Object.values(MEALS).find((m) => m.learn === fish.id) : undefined;
    if (meal) msg += `<br>Bram could cook <b>${meal.name}</b> with it.`;
    this.ui.toast(msg);
    this.quests.refresh();
  }

  /** The Lantern Festival's sky lanterns: once a year, let one go at the Sacred Lantern. */
  private async releaseLantern() {
    const year = this.date().year;
    if (this.state.flag('festival_lantern') >= year) {
      await this.say('', 'Your lantern is already up among the stars this year. Hundreds more drift after it over the valley.');
      return;
    }
    await this.story.run('festival_lantern');
    if (this.state.count('skylantern') < 1) {
      await this.say('', 'You need a Sky Lantern first — the festival stalls sell them.');
      return;
    }
    const c = await this.ui.list({ title: 'Release a Sky Lantern?', items: [{ label: 'Light it and let go' }, { label: 'Not yet' }], x: 640, y: 400, anchor: 'c', width: 320 });
    if (c !== 0) return;
    this.state.take('skylantern', 1);
    const r = await this.ui.timing({ title: 'Sky Lantern', hint: `${controls().hint('ok')} as the warm air lifts it — inside the gold zone`, zone: 0.2, speed: 0.85, hits: 3, misses: 2, cls: 'festival' });
    if (r.cancelled) {
      this.state.give('skylantern', 1);
      return;
    }
    this.state.setFlag('festival_lantern', year);
    const [lx, lz] = World.place('lantern');
    Sfx.play('light');
    for (let k = 0; k < 7; k++) {
      this.fx.burst(new Vector3(lx + Math.sin(k) * 0.4, World.groundY(lx, lz) + 3 + k * 1.6, lz - k * 0.3), k % 2 ? 'light' : 'sparkle');
      await this.wait(0.35);
    }
    if (r.ok && r.misses === 0) {
      this.give(this.state.owned('wishcharm') === 0 ? 'wishcharm' : 'festivalcharm');
      await this.say('', 'It rises straight and true, a small sun among the others. The crowd cheers!');
    } else if (r.ok) {
      this.give('candyapple', 2);
      await this.say('', 'It wobbles a little, then catches the warm air and climbs after the others.');
    } else {
      this.give('candyapple', 1);
      await this.say('', 'It dips low over the roofs... and then, somehow, it rises all the same.');
    }
    await this.story.run('festival_wish');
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
    this.fx.setAmbient(this.player.transform, AMBIENT[r] ?? (r >= 10 && r <= 12 ? 'none' : 'meadow'));
    this.atmo.setMood(MOODS[r] ?? World.areaInfo()?.mood ?? MOODS[0]);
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
    for (const [id, kind, label] of [['hilda', 'shop', 'General Store'], ['smith', 'smith', 'Smithy'], ['oskar', 'shop', 'Oskar\'s Wares'], ['nessa', 'inn', 'The Salted Gull'], ['brann', 'inn', 'Frosthollow Lodge']] as const) {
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
    for (const r of Object.keys(World.areaInfo()?.regions ?? {})) regions[Number(r)] = this.story.regionName(Number(r));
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
          const far = World.areaAt(p.x, p.z) !== World.area;
          return { label: s.label, right: far ? World.areaInfo(World.areaAt(p.x, p.z))?.name ?? '' : `${Math.round(Math.hypot(p.x - here.x, p.z - here.z))} m`, desc: `${this.story.regionName(World.region(p.x, p.z))} · travel to this shrine.` };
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

  /** NPCs the tracked quest's current step points at (Quests.json `target` entries `npc:<id>`). */
  private questNpcIds(): string[] {
    const id = this.trackedQuest();
    const spec = id ? this.quests.def(id)!.steps[this.quests.step(id)]?.target : null;
    if (!spec) return [];
    const out: string[] = [];
    for (const s of Array.isArray(spec) ? spec : [spec]) if (s.startsWith('npc:')) out.push(s.slice(4));
    return out;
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
      const way = at && this.wayTo(at[0], at[1], `${id}:${step}:${s}`);
      if (!way) continue;
      const d = Math.hypot(way.x - p.x, way.z - p.z) + (way.key.includes('>') ? 10000 : 0);
      if (d < bestD) (bestD = d), (best = way);
    }
    return best;
  }

  /**
   * The way to (x, z): the point itself in the current area, else a travel point of this area leading to that
   * area (or back towards Cloudvale) with `>destination` appended to the key. Null when no way is open.
   */
  wayTo(x: number, z: number, key: string): GuideTarget | null {
    const area = World.areaAt(x, z);
    if (area === World.area) return { x, z, key };
    const dests = World.places?.travel ?? {};
    const tp =
      this.travelPoints.find((t) => dests[t.to]?.area === area && t.gameObject.activeInHierarchy) ??
      this.travelPoints.find((t) => dests[t.to]?.area === 'cloudvale' && t.gameObject.activeInHierarchy);
    return tp ? { x: tp.transform.position.x, z: tp.transform.position.z, key: `${key}>${tp.to}` } : null;
  }

  /** One target of Quests.json (see StorySpec QuestTarget) → world (x, z), null when it no longer applies. */
  resolveTarget(spec: string): [number, number] | null {
    const colon = spec.indexOf(':');
    const kind = spec.slice(0, colon), name = spec.slice(colon + 1);
    const at = (t: { position: Vector3 }): [number, number] => [t.position.x, t.position.z];
    switch (kind) {
      case 'npc': {
        const n = this.npcs.find((x) => x.npc.npcId === name && (x.npc.gameObject.activeSelf || x.inside));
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
      case 'fishing': {
        // without a rod: Old Wendel, who lends one
        if (this.state.flag('wendel_rod') <= 0) return this.resolveTarget('npc:angler');
        // the nearest fishing spot of that kind (`ice`, `sea`, `river`, `deep`): where the line goes in
        const p = this.player.transform.position;
        let best: [number, number] | null = null, bestD = Infinity;
        for (const f of this.fishing) {
          if (f.kind !== name) continue;
          const q = f.transform.position, d = Math.hypot(q.x - p.x, q.z - p.z);
          if (d < bestD) (bestD = d), (best = [q.x, q.z]);
        }
        return best;
      }
      case 'lair': {
        if (this.state.flag(`lair:${name}`) > 0) return null;
        const l = this.lairs.find((x) => x.lair.enemyId === name);
        return l ? at(l.lair.transform) : null;
      }
      case 'monster': {
        const p = this.player.transform.position;
        let best: [number, number] | null = null, bestD = Infinity;
        for (const m of this.monsters) {
          if (!m.actor || !m.actor.gameObject.activeSelf || !m.group.includes(name)) continue;
          const q = m.actor.transform.position, d = Math.hypot(q.x - p.x, q.z - p.z);
          if (d < bestD) (bestD = d), (best = [q.x, q.z]);
        }
        if (best) return best;
        // none roaming now (they appear within 70 m, by time of day / weather): the nearest place they live
        for (const m of this.monsters) {
          if (!livesIn(m.spawn.region, name)) continue;
          const h = m.home, d = Math.hypot(h.x - p.x, h.z - p.z);
          if (d < bestD) (bestD = d), (best = [h.x, h.z]);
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
    const d = this.date();
    const clock = `${this.atmo.clockText} · ${this.atmo.sky.label} · ${d.season}:${d.day} · ${this.festivalOn}`;
    if (clock !== this.clockShown) {
      this.clockShown = clock;
      this.ui.q('#clock .clk-time').textContent = this.atmo.clockText;
      this.ui.q('#clock .clk-weather').textContent = this.atmo.sky.label;
      this.ui.q('#clock .clk-date').textContent = this.festivalOn ? this.calendar.festival.name : `${d.name} ${d.day}`;
      this.ui.q('#clock').classList.toggle('festival', this.festivalOn);
      const sky = this.atmo.sky;
      this.ui.q('#clock .clk-icon').textContent = (sky.snow ?? 0) > 1 ? '❄' : this.atmo.night ? '☾' : sky.rain > 1 ? '☂' : sky.clouds > 0.3 ? '☁' : '☀';
    }
  }
}


