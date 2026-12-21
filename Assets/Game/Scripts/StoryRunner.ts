// Plays the story data: the compiled ink story (Story/Story.ink.json, inkjs runtime), the cast, region names,
// blockers and credits (Cast.json, World.json). All text is English.
// It is a generic interpreter: dialogue lines go to the dialog box, choices to a list, "> commands" to the game
// (camera, actors, battles, fades...) and EXTERNAL functions read / change the GameState. No story text here.
import { Vector3 } from '@pia/core';
import { Story as InkStory } from 'inkjs';
import { statOf } from './Achievements';
import { Sfx } from './Audio';
import { ENEMIES, HEROES, REGION_MUSIC, SKILLS } from './Data';
import type { FxKind } from './Fx';
import type { GameManager } from './GameManager';
import type { Pose, PixelActor } from './PixelActor';
import type { QuestBook } from './Quests';
import { type CastFile, type Command, EXTERNALS, SHOTS, type StatId, type WorldFile, compare, parseCond, parseLine } from './StorySpec';
import { type Blocker, World } from './World';

export class StoryRunner {
  private ink: InkStory;
  private knots: Set<string>;
  private actors = new Map<string, PixelActor>();
  private blockers: { b: Blocker; cond: string }[] = [];
  private aborted = false;

  constructor(
    private g: GameManager,
    inkJson: unknown,
    private cast: CastFile,
    private world: WorldFile,
    private quests: QuestBook,
  ) {
    this.ink = new InkStory(inkJson as never);
    this.knots = new Set(this.ink.mainContentContainer.namedContent.keys());
    this.bind();
    this.ink.onError = (m: string) => console.error(`[story] ${m}`);
    for (const bl of world.blockers) {
      const [x, z] = World.place(bl.place);
      const o = bl.offset ?? [0, 0];
      this.blockers.push({ b: World.addBlocker(x + o[0], z + o[1], bl.radius), cond: bl.while });
    }
  }

  // ---------------------------------------------------------------- text
  /** Text hook for every story string shown to the player (the place a localization table would plug in). */
  tr(text: string) {
    return text;
  }
  speakerName(id: string) {
    return this.tr(this.cast.speakers[id]?.name ?? id);
  }
  portrait(id: string) {
    return this.cast.speakers[id]?.portrait ?? null;
  }
  regionName(r: number) {
    return this.tr(this.world.regions[String(r)]?.name ?? '');
  }
  regionKind(r: number) {
    return this.tr(this.world.regions[String(r)]?.kind ?? '');
  }
  valley() {
    return this.tr(this.world.valley);
  }
  creditsHtml() {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return this.world.credits
      .map((c) => (c.title ? `<h1>${esc(this.tr(c.title))}</h1>` : c.heading ? `<h2>${esc(this.tr(c.heading))}</h2>` : `<div>${esc(this.tr(c.text ?? ''))}</div>`))
      .join('');
  }

  // ---------------------------------------------------------------- conditions of the data files
  cond(s: string): boolean {
    const c = parseCond(s);
    if (!c) return false;
    const st = this.g.state;
    let v: boolean;
    switch (c.kind) {
      case 'member': v = !!st.member(c.id); break;
      case 'flag': v = compare(st.flag(c.id), c.op, c.value); break;
      case 'step': v = compare(this.quests.step(c.id), c.op || '>=', c.op ? c.value : 0); break;
      case 'done': v = this.quests.done(c.id); break;
      case 'stat': v = compare(statOf(st.data, c.id as StatId), c.op || '>=', c.op ? c.value : 1); break;
    }
    return c.not ? !v : v;
  }
  /** NPCs that left (heroes who joined the party). */
  npcHidden(npcId: string) {
    const w = this.cast.npcs[npcId]?.hideWhen;
    return !!w && this.cond(w);
  }
  refreshBlockers() {
    for (const b of this.blockers) b.b.active = this.cond(b.cond);
  }

  // ---------------------------------------------------------------- running
  has(knot: string) {
    return this.knots.has(knot);
  }

  /** Runs a knot to its end. Returns false when it was cut short (a lost battle). */
  async run(knot: string, ...args: (string | number)[]): Promise<boolean> {
    if (!this.has(knot)) return true;
    const s = this.ink;
    s.ChoosePathString(knot, true, args);
    this.aborted = false;
    try {
      for (;;) {
        while (s.canContinue) {
          const line = parseLine(s.Continue() ?? '');
          if (!line) continue;
          if (line.kind === 'command') await this.command(line.cmd);
          else if (line.kind === 'say') await this.g.say(line.speaker, this.tr(line.text));
          else await this.g.say('', this.tr(line.text));
          if (this.aborted) return false;
        }
        const choices = s.currentChoices;
        if (!choices.length) break;
        const i = await this.g.ui.choose(choices.map((c) => this.tr(c.text)), choices.length - 1);
        s.ChooseChoiceIndex(Math.max(0, i));
      }
    } finally {
      for (const a of this.actors.values()) this.g.despawn(a);
      this.actors.clear();
      this.refreshBlockers();
      this.g.ui.invalidateHud();
    }
    return true;
  }

  private bind() {
    const st = () => this.g.state;
    const q = this.quests;
    const impl: Record<string, (...a: never[]) => unknown> = {
      flag: (n: string) => st().flag(n),
      count: (i: string) => st().count(i),
      gold: () => st().data.gold,
      member: (h: string) => !!st().member(h),
      step: (id: string) => q.step(id),
      done: (id: string) => q.done(id),
      progress: (id: string) => q.progress(id),
      hour: () => Math.floor(this.g.atmo.hour),
      is_night: () => this.g.atmo.night,
      weather: () => this.g.atmo.weather.current,
      season: () => this.g.date().id,
      day: () => this.g.date().day,
      year: () => this.g.date().year,
      festival: () => this.g.festivalOn,
      caught: (i: string) => st().caught(i),
      fish_kinds: () => Object.keys(st().data.fish ?? {}).filter((k) => k !== 'oldboot').length,
      meal: () => st().data.meal?.id ?? '',
      set_flag: (n: string, v: number) => st().setFlag(n, v),
      give: (i: string, n: number) => this.g.give(i, n),
      give_quiet: (i: string, n: number) => this.g.give(i, n, true),
      take: (i: string, n: number) => {
        st().take(i, n);
        q.refresh();
      },
      give_gold: (n: number) => {
        st().data.gold += n;
        Sfx.play('coin');
        this.g.ui.toast(`Received <b>${n} gold</b>`);
      },
      take_gold: (n: number) => {
        st().data.gold = Math.max(0, st().data.gold - n);
      },
      heal_all: () => st().healAll(),
      start_quest: (id: string) => q.start(id),
      set_step: (id: string, n: number) => q.setStep(id, n),
      finish_quest: (id: string) => q.finish(id),
      learn: (h: string, skill: string) => {
        const m = st().member(h);
        if (!m || !SKILLS[skill]) return;
        m.learned ??= [];
        if (m.learned.includes(skill)) return;
        m.learned.push(skill);
        Sfx.play('levelup');
        this.g.ui.toast(`${HEROES[h].name} learned <b>${SKILLS[skill].name}</b>!`);
      },
      ng_plus: () => st().data.ngPlus ?? 0,
    };
    for (const [name, [, safe]] of Object.entries(EXTERNALS)) this.ink.BindExternalFunction(name, impl[name] as never, safe);
  }

  // ---------------------------------------------------------------- stage commands
  private target(t: string): { actor: PixelActor | null; pos: Vector3 } {
    const g = this.g;
    const [kind, id] = t.split(':');
    let actor: PixelActor | null = null;
    if (t === 'player') actor = g.player;
    else if (kind === 'hero') actor = g.partyActors().find((a) => a.sheet === id) ?? g.player;
    else if (kind === 'npc') actor = g.npcActor(id);
    else if (kind === 'actor') actor = this.actors.get(id) ?? null;
    else if (kind === 'place') {
      const [x, z] = World.place(id);
      return { actor: null, pos: new Vector3(x, World.groundY(x, z), z) };
    }
    return { actor, pos: actor ? actor.transform.position.clone() : g.player.transform.position.clone() };
  }

  private at(t: string, dx: number, dz: number, dy = 0) {
    const p = this.target(t).pos;
    const x = p.x + dx, z = p.z + dz;
    return new Vector3(x, World.groundY(x, z) + dy, z);
  }

  private async command(c: Command) {
    const g = this.g;
    const a = c.args;
    const n = (i: number, d = 0) => (a[i] === undefined ? d : Number(a[i]));
    switch (c.name) {
      case 'wait': return g.wait(n(0));
      case 'fade': return g.ui.fade(n(0), n(1));
      case 'banner': return void g.ui.banner(this.regionName(n(0)), this.valley());
      case 'face': {
        const t = this.target(a[0]).actor;
        if (t) t.facing = a[1];
        return;
      }
      case 'pose': return void this.target(a[0]).actor?.setPose(a[1] as Pose);
      case 'play': return void this.target(a[0]).actor?.play(a[1] as Pose, n(2), 'idle');
      case 'tint': {
        const t = this.target(a[0]).actor;
        if (t) t.tint = [n(1), n(2), n(3), 1];
        return;
      }
      case 'spawn': {
        const size = n(2);
        const actor = g.spawnActor(a[1], Object.values(ENEMIES).some((e) => e.sheet === a[1]) ? 'monster' : 'character', size);
        actor.transform.position = this.at(a[3], n(4), n(5));
        actor.flipX = c.options.includes('flip');
        this.actors.get(a[0]) && g.despawn(this.actors.get(a[0])!);
        this.actors.set(a[0], actor);
        return;
      }
      case 'despawn':
        for (const [tag, actor] of this.actors) if (a[0] === '*' || a[0] === tag) (g.despawn(actor), this.actors.delete(tag));
        return;
      case 'frame': return g.rig.frame(this.at(a[0], n(3), n(4)), n(1), n(2));
      case 'follow': return g.rig.follow(g.player.transform);
      case 'camera': {
        const sh = SHOTS[a[0]];
        const p = this.at(a[1], 0, 0, a[0] === 'close' || a[0] === 'over' ? 0.4 : 0);
        const secs = n(2, a[0] === 'orbit' ? 8 : 1.2);
        if (a[0] === 'pan') return g.rig.shot(p, g.rig.frameDistance, g.rig.framePitch, g.rig.yaw, secs);
        return g.rig.shot(p, sh.dist, sh.pitch, a[3] === undefined ? sh.yaw : n(3), secs);
      }
      case 'shake': return g.rig.shake(n(0));
      case 'sfx': return Sfx.play(a[0] as never);
      case 'music': return Sfx.music(a[0] === 'none' ? '' : a[0] === 'region' ? REGION_MUSIC[World.region(g.player.transform.position.x, g.player.transform.position.z)] ?? 'field' : a[0]);
      case 'fx': return g.fx.burst(this.at(a[1], 0, n(3), n(2)), a[0] as FxKind);
      case 'battle': {
        const music = c.options.find((o) => o.startsWith('music='))?.slice(6);
        const r = await g.battle(a[0].split(','), { boss: c.options.includes('boss'), noEscape: c.options.includes('noescape'), music, intro: this.tr(c.text) });
        if (r === 'lose') this.aborted = true;
        return;
      }
      case 'join': return g.join(a[0]);
      case 'shop':
        await g.menus.shop(a[0], this.tr(c.text));
        // bought items count for "collect" objectives at once
        g.quests.refresh();
        return;
      case 'walk': {
        const t = this.target(a[0]).actor ?? g.player;
        const p = t.transform.position;
        return g.walk(t, p.x + n(1), p.z + n(2), n(3, 3));
      }
      case 'world': return g.applyWorldState();
      case 'lantern': return g.setLanternLit(a[0] === 'on');
      case 'teleport': {
        const [x, z] = World.place(a[0]);
        return g.teleport(x + n(1), z + n(2), a[3]);
      }
      case 'toast': return g.ui.toast(this.tr(c.text));
      case 'sleep': return g.sleep();
      case 'credits':
        g.achievements?.check();
        await g.ui.credits(this.creditsHtml());
        g.ui.show('#ending', false);
        return;
      case 'forge': return g.menus.forge(this.tr(c.text));
      case 'cook': return g.menus.cook(this.tr(c.text));
      case 'fishlog': return g.menus.fishLog();
      case 'save_prompt': {
        const i = await g.ui.list({ title: 'Save your completed journey?', items: [{ label: 'Save' }, { label: 'Don\'t save' }], x: 640, y: 360, anchor: 'c', width: 320, cancel: false });
        if (i === 0) await g.menus.saveMenu();
        return;
      }
      case 'title':
        this.aborted = true;
        g.requestTitle();
        return;
      default:
        console.warn(`[story] unknown command '${c.name}'`);
    }
  }
}
