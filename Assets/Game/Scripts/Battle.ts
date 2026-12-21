// Battles fought on the field: the rules live in BattleCore (shields + Break, Boost Points, statuses, passives,
// charged moves, Lantern Link); this file is their presentation — actors stepping up, hits, popups, tags, the
// timeline, the command menus — and the rewards written back into the save.
import { Time, Vector3 } from '@pia/core';
import type { Fx, FxKind } from './Fx';
import { Sfx } from './Audio';
import { type Action, type BattleResult, BattleCore, type BattleView, type Fighter, type HitResult, LINK_MAX } from './BattleCore';
import { CameraRig } from './CameraRig';
import { controls } from './Controls';
import { CRESTS, type DamageType, HEROES, ITEMS, type LinkDef, REGION_SCALE, SKILLS, STATUS_DESC, STATUS_ICONS, STATUS_NAMES, type SkillDef, type StatusId, TYPE_ICONS, TYPE_NAMES } from './Data';
import { PixelActor } from './PixelActor';
import { GameState, gainJp, gainXp, skillsOf } from './State';
import { type ListItem, Ui, esc } from './Ui';
import { World } from './World';

export type { BattleResult } from './BattleCore';

export interface BattleHost {
  state: GameState;
  ui: Ui;
  rig: CameraRig;
  /** the field actors of the party (leader first) */
  partyActors(): PixelActor[];
  spawnActor(sheet: string, layout: 'character' | 'monster', size: number): PixelActor;
  despawn(a: PixelActor): void;
  wait(seconds: number): Promise<void>;
  fx: Fx;
  /** a monster fell (quest objectives) */
  onDefeat?(enemyId: string): void;
  /** the weather over the battlefield: its id, damage multipliers per damage type (Data/Weather.json "damage"), night */
  weatherNow?(): { id?: string; label: string; damage?: Partial<Record<string, number>>; night?: boolean };
  /** enemy HP / ATK and reward multipliers (Settings ▸ Difficulty) */
  difficulty?(): { hp: number; atk: number; xp: number; gold: number };
}

/** What the view keeps per fighter. */
interface Look {
  actor: PixelActor;
  home: Vector3;
  tagEl?: HTMLElement;
}

const FX_COLORS: Record<string, [number, number, number, number]> = {
  slash: [1, 1, 1, 1], fire: [1, 0.55, 0.2, 1], ice: [0.6, 0.85, 1, 1], light: [1, 0.95, 0.6, 1], wind: [0.7, 1, 0.75, 1],
  heal: [0.6, 1, 0.6, 1], arrow: [1, 1, 1, 1], buff: [1, 0.9, 0.5, 1], dark: [0.65, 0.4, 0.9, 1], poison: [0.7, 0.4, 1, 1],
};
const FX_BURST: Record<string, FxKind> = { slash: 'hit', arrow: 'hit', fire: 'fire', ice: 'ice', light: 'light', wind: 'wind', dark: 'dark', poison: 'poison', heal: 'heal', buff: 'sparkle' };
const FX_SOUND: Record<string, Parameters<typeof Sfx.play>[0]> = { fire: 'fire', ice: 'ice', light: 'light', wind: 'wind', heal: 'heal', buff: 'magic', dark: 'magic', poison: 'magic' };
/** the boss tag line and tint of a stance / season (BattleCore Fighter.stance) */
const STANCE_LABEL: Record<string, string> = { sun: '☀ Sun stance', moon: '☾ Moon stance', spring: '❀ Spring', summer: '☀ Summer', autumn: '🍂 Autumn', winter: '❄ Winter' };
const STANCE_TINT: Record<string, [number, number, number, number]> = { moon: [0.78, 0.8, 1, 1], spring: [0.9, 1, 0.9, 1], summer: [1, 0.92, 0.8, 1], autumn: [1, 0.85, 0.72, 1], winter: [0.82, 0.9, 1, 1] };
const STATUS_FX: Partial<Record<StatusId, FxKind>> = { burn: 'fire', frost: 'ice', poison: 'poison', sleep: 'sparkle', blind: 'dark', silence: 'dark', stun: 'hit', webbed: 'dust', regen: 'heal', haste: 'wind', taunt: 'sparkle' };

/**
 * The camera of each duo attack: distance / pitch and where it looks while the two heroes gather
 * (`side` offsets the focus towards the heroes (+) or the foes (−), `low` lowers it to the ground).
 */
const LINK_SHOTS: Record<string, { dist: number; pitch: number; side: number; low: number }> = {
  sanctified: { dist: 7.5, pitch: 14, side: 0.8, low: 0.2 },
  falcon: { dist: 11, pitch: 38, side: 0, low: 0 },
  lanterninferno: { dist: 9, pitch: 22, side: -0.6, low: 0.3 },
  galemercy: { dist: 12.5, pitch: 48, side: 0.4, low: 0 },
  starlit: { dist: 8.5, pitch: 8, side: 0.5, low: 0.6 },
  frostfire: { dist: 7, pitch: 26, side: -1.2, low: 0.1 },
};

export class Battle implements BattleView {
  /** animation speed of battles (Settings ▸ Battle Speed, the Speed key): the time scale while fighting */
  static speed = 1;
  /** the party fights by itself (the Auto key); stays on between battles until turned off */
  static auto = false;
  /** the battle being fought (the host forwards the Speed / Auto keys to it) */
  static current: Battle | null = null;

  private core!: BattleCore;
  private looks = new Map<Fighter, Look>();
  private center = new Vector3();
  private boostSel = 0;
  private targeted: Fighter | null = null;
  private running = true;
  private spawned: PixelActor[] = [];
  private homes: Vector3[] = [];
  private faced: string[] = [];
  private tickHandle = 0;

  constructor(private host: BattleHost, private enemyIds: string[], private opts: { boss?: boolean; noEscape?: boolean; music?: string; intro?: string; region?: number } = {}) {}

  private get ui() {
    return this.host.ui;
  }
  private get st() {
    return this.host.state;
  }
  private get fighters() {
    return this.core.fighters;
  }
  private look(f: Fighter) {
    return this.looks.get(f)!;
  }
  private actor(f: Fighter) {
    return this.look(f).actor;
  }
  /** the pose a fighter rests in */
  private rest(f: Fighter) {
    return f.side === 'party' ? (f.hp <= 0 ? 'ko' : f.guarding ? 'guard' : 'battle') : f.broken > 0 ? 'hurt' : 'idle';
  }

  // ---------------------------------------------------------------- setup
  private setup(center: Vector3) {
    this.center = center.clone();
    const party = this.host.partyActors();
    const members = this.st.party.filter((_, i) => !!party[i]);
    const sky = this.host.weatherNow?.() ?? null;
    this.core = new BattleCore(
      {
        party: members, enemies: this.enemyIds, difficulty: this.host.difficulty?.(), weather: sky ? { id: sky.id ?? 'clear', label: sky.label, damage: sky.damage } : null,
        night: !!sky?.night, noEscape: this.opts.noEscape, scale: this.opts.region ? REGION_SCALE[this.opts.region] : undefined,
        knownWeak: (e, t) => this.st.flag(`weak:${e}:${t}`) > 0,
        learnWeak: (e, t) => this.st.setFlag(`weak:${e}:${t}`),
      },
      this,
    );
    let pi = 0;
    const n = this.enemyIds.length;
    let ei = 0;
    for (const f of this.fighters) {
      if (f.side === 'party') {
        const i = pi++;
        const a = party[i];
        this.homes.push(a.transform.position.clone());
        this.faced.push(a.facing);
        const x = center.x + 3.4 + (i % 2) * 0.9, z = center.z - 1.9 + i * 1.25;
        const home = new Vector3(x, World.groundY(x, z), z);
        a.transform.position = home;
        a.facing = 'left';
        a.setPose(f.hp > 0 ? 'battle' : 'ko');
        this.looks.set(f, { actor: a, home });
      } else {
        const i = ei++;
        const d = f.def!;
        this.st.setFlag(`seen:${d.id}`, 1);
        const a = this.host.spawnActor(d.sheet, 'monster', d.size);
        this.spawned.push(a);
        const big = d.size > 60;
        const x = center.x - (big ? 4.2 : 3.2 + (i % 2) * 1.5), z = center.z + (n === 1 ? -0.4 : -2 + (i * 3.6) / Math.max(1, n - 1));
        const home = new Vector3(x, World.groundY(x, z), z);
        a.transform.position = home;
        a.flipX = false;
        a.setPose('idle');
        this.looks.set(f, { actor: a, home });
      }
    }
    this.frameDefault();
  }

  private frameDefault() {
    this.host.rig.frame(new Vector3(this.center.x, this.center.y, this.center.z), 14.5, 30);
  }

  // ---------------------------------------------------------------- UI
  private buildUi() {
    this.ui.show('#battle', true);
    this.ui.show('#hud', false);
    const tags = this.ui.q('#world-tags');
    tags.innerHTML = '';
    for (const f of this.fighters) {
      if (f.side !== 'enemy') continue;
      const el = document.createElement('div');
      el.className = 'etag';
      tags.appendChild(el);
      this.look(f).tagEl = el;
    }
    this.refreshHelp();
    this.refresh();
  }

  /** The key hints under the battle (they follow the device used last, the speed and auto state). */
  refreshHelp() {
    const c = controls();
    this.ui.q('#bhelp').innerHTML =
      `${c.hint('ok')} Confirm · ${c.hint('back')} Back · ${c.scheme === 'touch' ? '−BP / +BP' : '←/→'} Boost (BP) · ` +
      `<b class="${Battle.speed > 1 ? 'on' : ''}">${c.hint('speed')} Speed ×${Battle.speed}</b> · <b class="${Battle.auto ? 'on' : ''}">${c.hint('auto')} Auto ${Battle.auto ? 'ON' : 'off'}</b>`;
  }

  /** The Speed key: ×1 ⇄ ×2 at once. */
  toggleSpeed() {
    Battle.speed = Battle.speed > 1 ? 1 : 2;
    Time.timeScale = Battle.speed;
    this.refreshHelp();
  }

  /** The Auto key: the party picks its own actions from the next command on. */
  toggleAuto() {
    Battle.auto = !Battle.auto;
    this.refreshHelp();
    this.ui.popup(this.headOf(this.fighters.find((f) => f.side === 'party')!), Battle.auto ? 'Auto ON' : 'Auto off', 'small');
  }

  private statusIcons(f: Fighter) {
    return [...f.status.entries()].map(([s, n]) => `<span class="st st-${s}" title="${STATUS_NAMES[s]}: ${STATUS_DESC[s]}">${STATUS_ICONS[s]}<sub>${n}</sub></span>`).join('');
  }

  private renderTags() {
    for (const f of this.fighters) {
      const el = this.looks.get(f)?.tagEl;
      if (!el) continue;
      if (f.hp <= 0) {
        el.style.display = 'none';
        continue;
      }
      const weak = f.weak.map((t) => (this.core.known(f, t) ? `<span title="${TYPE_NAMES[t]}">${TYPE_ICONS[t]}</span>` : '<span class="unknown">?</span>')).join('');
      const extra =
        (f.charging ? `<div class="charge">⚡ ${esc(this.chargeName(f))}</div>` : '') +
        (f.submerged ? '<div class="submerged">Submerged · 🏹❄🌀 only</div>' : '') +
        (f.stance ? `<div class="stance">${STANCE_LABEL[f.stance] ?? f.stance}</div>` : '');
      el.className = `etag${f.broken > 0 ? ' broken' : ''}${this.targeted === f ? ' target' : ''}${f.charging ? ' charging' : ''}`;
      el.innerHTML = `<div class="en">${esc(f.name)}</div><div class="ehp"><i style="width:${(100 * f.hp) / f.maxHp}%"></i></div>${
        f.broken > 0 ? '<div class="breaktxt">BREAK!</div>' : `<div class="eshield"><span class="shield">${f.shields}</span><span class="weak">${weak}</span></div>`
      }${f.status.size ? `<div class="estatus">${this.statusIcons(f)}</div>` : ''}${extra}`;
    }
  }

  private chargeName(f: Fighter) {
    return f.charging ? SKILLS[f.charging]?.name ?? f.charging : '';
  }

  private renderParty() {
    const box = this.ui.q('#bparty');
    const full = this.core.link >= LINK_MAX;
    const gauge = `<div class="blink${full ? ' full' : ''}"><span>Lantern Link</span><div class="bar link"><i style="width:${(100 * this.core.link) / LINK_MAX}%"></i></div><b>${full ? 'READY' : `${Math.floor(this.core.link)}%`}</b></div>`;
    box.innerHTML =
      gauge +
      this.fighters
        .filter((f) => f.side === 'party')
        .map((f) => {
          const pips = Array.from({ length: 5 }, (_, k) => `<i class="${k < f.bp ? (this.core.current === f && k >= f.bp - this.boostSel ? 'use' : 'on') : ''}"></i>`).join('');
          const crest = f.member!.crest ? CRESTS[f.member!.crest] : null;
          return `<div class="bm${this.core.current === f ? ' active' : ''}${f.hp <= 0 ? ' ko' : ''}"><i class="pt pt-${f.key}"></i><div class="bm-main"><div class="bm-top"><span class="bm-name">${f.name}${
            crest ? ` <i class="crest-dot" style="background:${crest.color}" title="${esc(crest.name)}"></i>` : ''
          }</span><span class="bm-status">${this.statusIcons(f)}</span></div>
          <div class="bm-bars"><div>HP ${f.hp}/${f.maxHp}<div class="bar hp${f.hp < f.maxHp * 0.3 ? ' low' : ''}"><i style="width:${(100 * f.hp) / f.maxHp}%"></i></div></div>
          <div>SP ${f.sp}/${f.maxSp}<div class="bar sp"><i style="width:${(100 * f.sp) / Math.max(1, f.maxSp)}%"></i></div></div></div><div class="bp">${pips}</div></div></div>`;
        })
        .join('');
  }

  private renderTimeline() {
    const now = this.core.order.filter((f) => f.hp > 0);
    const next = this.core.estimateOrder();
    const el = (f: Fighter, isNow: boolean) =>
      f.side === 'party'
        ? `<div class="tl pt pt-${f.key}${isNow ? ' now' : ''}"></div>`
        : `<div class="tl enemy${isNow ? ' now' : ''}${f.broken > 0 ? ' broken' : ''}${f.charging ? ' charging' : ''}"><span>${f.name.slice(0, 1)}</span></div>`;
    const cur = this.core.current;
    const curIdx = cur ? now.indexOf(cur) : -1;
    const rest = curIdx >= 0 ? now.slice(curIdx) : now;
    this.ui.q('#timeline .tl-list').innerHTML = rest.map((f) => el(f, f === cur)).join('') + '<div class="tl-sep"></div>' + next.map((f) => el(f, false)).join('');
  }

  /** Submerged foes sink and turn watery; others look normal. */
  private applyLooks() {
    for (const f of this.fighters) {
      if (f.side !== 'enemy' || f.hp <= 0) continue;
      const a = this.actor(f);
      a.tint = f.submerged ? [0.45, 0.7, 1, 0.45] : (STANCE_TINT[f.stance ?? ''] ?? [1, 1, 1, 1]);
    }
  }

  private msg(text: string | null) {
    const m = this.ui.q('#bmsg');
    if (!text) m.classList.add('hidden');
    else {
      m.classList.remove('hidden');
      m.textContent = text;
    }
  }

  /** per-frame: tags follow the monsters */
  private follow = () => {
    if (!this.running) return;
    for (const f of this.fighters) {
      const l = this.looks.get(f);
      if (!l?.tagEl || f.hp <= 0) continue;
      const p = l.actor.transform.position;
      const h = (f.def?.size ?? 40) * 0.05 + 0.25;
      const xy = this.ui.toPanel(new Vector3(p.x, p.y + h, p.z));
      if (xy) {
        l.tagEl.style.left = `${xy[0]}px`;
        l.tagEl.style.top = `${xy[1]}px`;
      }
    }
    this.tickHandle = requestAnimationFrame(this.follow);
  };

  private headOf(f: Fighter) {
    const p = this.actor(f).transform.position;
    return new Vector3(p.x, p.y + (f.def ? f.def.size * 0.05 * 0.7 : 1.4), p.z);
  }

  private above(f: Fighter, dy = 0.5) {
    const h = this.headOf(f);
    return new Vector3(h.x, h.y + dy, h.z);
  }

  // ---------------------------------------------------------------- flow
  async run(center: Vector3): Promise<BattleResult> {
    Battle.current = this;
    Time.timeScale = Battle.speed;
    this.setup(center);
    this.buildUi();
    this.follow();
    Sfx.music(this.opts.music ?? (this.opts.boss ? 'boss' : 'battle'));
    const foes = this.fighters.filter((f) => f.side === 'enemy');
    this.msg(this.opts.intro ?? (foes.length > 1 ? 'Monsters appear!' : `${foes[0].name} appears!`));
    await this.host.wait(1.1);
    // the weather changes some damage types for the whole battle (rain douses fire, storms feed the wind...)
    const sky = this.core.setup.weather;
    const effects = Object.entries(sky?.damage ?? {}).filter(([, v]) => v !== undefined && v !== 1);
    if (effects.length) {
      const list = effects.map(([t, v]) => `${TYPE_ICONS[t as DamageType]} ${TYPE_NAMES[t as DamageType]} ${v! > 1 ? '▲' : '▼'}`).join('  ');
      this.msg(`${sky!.label}: ${list}`);
      await this.host.wait(1.4);
    }
    this.msg(null);
    this.applyLooks();
    const result = await this.core.run();
    return this.finish(result);
  }

  /** Boss battles: below half of the boss's HP the music turns into its second phase (once). */
  private phase2 = false;
  private checkPhase2() {
    if (this.phase2 || !this.opts.boss || (this.opts.music ?? 'boss') !== 'boss') return;
    const b = this.fighters.find((x) => x.side === 'enemy' && x.def?.boss && x.hp > 0);
    if (!b || b.hp > b.maxHp * 0.5) return;
    this.phase2 = true;
    Sfx.music('boss2');
    this.host.rig.shake(0.45);
  }

  // ---------------------------------------------------------------- BattleView
  say(text: string | null) {
    this.msg(text);
  }
  wait(seconds: number) {
    return this.host.wait(seconds);
  }
  refresh() {
    if (!this.running) return;
    this.applyLooks();
    this.renderTags();
    this.renderParty();
    this.renderTimeline();
  }
  turnStart(f: Fighter) {
    this.checkPhase2();
    if (f.side === 'party' && f.hp > 0) this.actor(f).setPose('battle');
    this.renderTimeline();
    this.renderParty();
  }

  async actionStart(f: Fighter, kind: 'attack' | 'skill' | 'item' | 'link' | 'charge', target: Fighter | null, ranged: boolean, label?: string) {
    const a = this.actor(f);
    const base = this.rest(f);
    if (kind === 'attack') {
      if (!ranged && target) await this.stepTo(f, target, true);
    } else if (kind === 'skill') {
      if (label) this.msg(label);
      a.play(ranged ? 'cast' : 'attack', 0.55, base);
      if (ranged) Sfx.play('magic');
      await this.host.wait(f.side === 'party' ? 0.4 : 0.5);
    } else if (kind === 'item') {
      a.play('item', 0.6, base);
      this.msg(`${f.name} uses ${label ?? 'an item'}`);
      await this.host.wait(0.45);
    } else if (kind === 'charge') {
      this.msg(label ?? `${f.name} is gathering power...`);
      a.play('cast', 1.1, base);
      a.flash = 1;
      a.setFlashColor([1, 0.85, 0.4, 1]);
      this.host.fx.burst(this.headOf(f), 'sparkle');
      this.ui.popup(this.above(f), 'Charging!', 'big');
      Sfx.play('magic');
      this.host.rig.shake(0.2);
      this.renderTags();
      this.renderTimeline();
    }
  }

  async actionEnd(f: Fighter, kind: 'attack' | 'skill' | 'item' | 'link' | 'charge', ranged: boolean) {
    if (kind === 'attack' && !ranged) await this.stepTo(f, null, false);
    this.msg(null);
    if (f.hp > 0) this.actor(f).setPose(this.rest(f));
  }

  async swing(f: Fighter) {
    this.actor(f).play('attack', f.side === 'party' ? 0.3 : 0.35, this.rest(f));
    await this.host.wait(f.side === 'party' ? 0.12 : 0.15);
  }

  async hit(attacker: Fighter, target: Fighter, r: HitResult, fx: string, type: DamageType | undefined) {
    const ta = this.actor(target);
    if (r.miss) {
      this.ui.popup(this.headOf(target), r.miss === 'dodge' ? 'Dodge!' : r.miss === 'submerged' ? 'No effect' : 'Miss', 'small');
      Sfx.play('miss');
      if (r.miss === 'dodge') this.knockback(attacker, target, 0.5);
      await this.host.wait(0.22);
      return;
    }
    ta.flash = 1;
    ta.setFlashColor(FX_COLORS[fx] ?? FX_COLORS.slash);
    this.host.fx.burst(this.headOf(target).add(new Vector3(0, -0.3, 0.3)), FX_BURST[fx] ?? 'hit');
    this.hitStop(r.crit || r.weak ? 0.11 : 0.06);
    this.knockback(attacker, target, r.crit ? 0.6 : 0.35);
    if (target.hp > 0) ta.play('hurt', 0.3, this.rest(target));
    this.ui.popup(this.headOf(target), String(r.dmg), r.weak ? 'weak' : '');
    if (r.crit) this.ui.popup(this.headOf(target), 'Critical!', 'small');
    if (r.counter) this.ui.popup(this.above(target, 0.9), 'Counter', 'small');
    Sfx.play(r.crit ? 'crit' : FX_SOUND[fx] ?? 'hit');
    if (fx !== 'slash' && fx !== 'arrow') Sfx.play('hit');
    this.host.rig.shake(r.crit || r.weak ? 0.35 : 0.15);
    if (r.revealed) this.ui.popup(this.above(target, 0.6), `${TYPE_NAMES[r.revealed]} weakness!`, 'small');
    if (r.endured) this.ui.popup(this.above(target), 'Last Stand!', 'big');
    if (r.woke) this.ui.popup(this.above(target, 0.9), 'Woke up!', 'small');
    if (r.broke) {
      ta.setPose('hurt');
      this.ui.popup(this.headOf(target), 'BREAK!', 'big');
      this.host.fx.burst(this.headOf(target), 'break');
      this.hitStop(0.2);
      Sfx.play('break');
      this.host.rig.shake(0.5);
      if (r.cancelled) this.ui.popup(this.above(target, 1), 'Interrupted!', 'big');
    }
    this.renderTags();
    this.renderParty();
    await this.host.wait(0.22);
  }

  heal(t: Fighter, amount: number, kind: 'hp' | 'sp' | 'revive', fx: string) {
    const a = this.actor(t);
    if (kind === 'revive') a.setPose('battle');
    if (amount > 0 || kind === 'revive') this.ui.popup(this.headOf(t), kind === 'sp' ? `+${amount} SP` : `+${amount}`, kind === 'sp' ? 'sp' : 'heal');
    a.flash = 0.8;
    a.setFlashColor(FX_COLORS[fx] ?? FX_COLORS.heal);
    this.host.fx.burst(a.transform.position.add(new Vector3(0, 0.2, 0.3)), FX_BURST[fx] ?? 'heal');
    if (t.side === 'party') Sfx.play('heal');
    this.renderParty();
  }

  status(t: Fighter, s: StatusId, on: boolean) {
    if (!this.running || t.hp <= 0) return;
    if (on) {
      this.ui.popup(this.above(t), STATUS_NAMES[s], 'small');
      const k = STATUS_FX[s];
      if (k) this.host.fx.burst(this.headOf(t), k);
    }
    this.renderTags();
    this.renderParty();
  }

  note(f: Fighter, text: string, kind: '' | 'small' | 'big' | 'heal' | 'weak' | 'sp' = 'small') {
    this.ui.popup(this.above(f, 0.3), text, kind);
  }

  boost(f: Fighter, n: number, saved: boolean) {
    this.ui.popup(this.headOf(f), `Boost ×${n}`, 'big');
    if (saved) this.ui.popup(this.above(f, 0.8), 'BP saved!', 'small');
    Sfx.play('boost');
  }

  async tick(f: Fighter, dmg: number) {
    this.ui.popup(this.headOf(f), dmg > 0 ? String(dmg) : `+${-dmg}`, dmg > 0 ? 'small' : 'heal');
    const a = this.actor(f);
    a.flash = 0.6;
    a.setFlashColor(dmg > 0 ? (f.status.has('burn') ? FX_COLORS.fire : FX_COLORS.poison) : FX_COLORS.heal);
    this.renderParty();
    this.renderTags();
    await this.host.wait(0.35);
  }

  shieldsBack(f: Fighter) {
    if (f.hp <= 0) return;
    this.actor(f).setPose('idle');
    this.ui.popup(this.headOf(f), 'Shields restored', 'small');
  }

  async phase(f: Fighter, text: string, fx: 'fire' | 'ice' | 'light' | 'dark' | 'wind') {
    this.msg(text);
    this.actor(f).play('cast', 1, this.rest(f));
    Sfx.play(fx === 'dark' ? 'magic' : fx);
    this.host.fx.burst(this.headOf(f), fx);
    this.host.rig.shake(0.6);
    this.applyLooks();
    this.renderTags();
    await this.host.wait(1.4);
    this.msg(null);
  }

  async linkStart(a: Fighter, b: Fighter, link: LinkDef) {
    // the duo's own shot: the camera swings onto the two heroes as they gather
    const shot = LINK_SHOTS[link.id] ?? { dist: 9, pitch: 24, side: 0, low: 0 };
    const la = this.look(a), lb = this.look(b);
    const mid = Vector3.lerp(la.home, lb.home, 0.5);
    const foes = this.center;
    const focus = Vector3.lerp(foes, mid, 0.5 + shot.side * 0.4);
    focus.y = World.groundY(focus.x, focus.z) + 0.8 - shot.low;
    this.host.rig.frame(focus, shot.dist, shot.pitch);
    this.ui.banner(link.name, `${a.name} & ${b.name} — Lantern Link`);
    Sfx.play('boost');
    for (const f of [a, b]) {
      this.actor(f).play('cast', 0.9, 'battle');
      this.host.fx.burst(this.actor(f).transform.position.add(new Vector3(0, 0.2, 0.3)), 'levelup');
    }
    await this.host.wait(0.9);
    // both step up together, the camera pulls back over the foes for the hits
    const target = this.core.alive('enemy')[0] ?? null;
    await Promise.all([this.stepTo(a, target, true), this.stepTo(b, target, true)]);
    this.host.rig.frame(new Vector3(foes.x - 1.2, foes.y, foes.z), shot.dist + 2.5, Math.max(18, shot.pitch));
    this.actor(a).play('attack', 0.4, 'battle');
    this.actor(b).play(HEROES[b.key].weapon === 'book' || HEROES[b.key].weapon === 'staff' ? 'cast' : 'attack', 0.4, 'battle');
    this.host.rig.shake(0.4);
    await this.host.wait(0.2);
  }

  async linkEnd(a: Fighter, b: Fighter) {
    await Promise.all([this.stepTo(a, null, false), this.stepTo(b, null, false)]);
    for (const f of [a, b]) if (f.hp > 0) this.actor(f).setPose('battle');
    this.frameDefault();
    this.renderParty();
    await this.host.wait(0.3);
  }

  async kill(t: Fighter) {
    const a = this.actor(t);
    a.setPose('hurt');
    const tag = this.look(t).tagEl;
    if (tag) tag.style.display = 'none';
    // fade out: shrink into the ground
    const s0 = a.transform.localScale.clone();
    void (async () => {
      for (let k = 1; k <= 10; k++) {
        a.tint = [1, 1 - k * 0.08, 1 - k * 0.08, 1];
        a.transform.localScale = new Vector3(s0.x * (1 + k * 0.04), s0.y * (1 - k * 0.095), s0.z);
        await this.host.wait(0.035);
      }
      a.gameObject.setActive(false);
    })();
    if (t.def) {
      this.st.setFlag(`kills:${t.def.id}`, this.st.flag(`kills:${t.def.id}`) + 1);
      this.host.onDefeat?.(t.def.id);
    }
  }

  down(t: Fighter) {
    this.actor(t).setPose('ko');
    Sfx.play('ko');
    this.ui.popup(this.headOf(t), 'Down', 'small');
  }

  // ---------------------------------------------------------------- party commands
  async choose(f: Fighter): Promise<Action> {
    if (Battle.auto) {
      await this.host.wait(0.25);
      // (the player may have turned auto off during that short pause)
      if (Battle.auto) return this.core.autoAction(f);
    }
    for (;;) {
      this.boostSel = 0;
      this.renderParty();
      const weapons = this.core.weapons(f);
      const partners = this.core.linkPartners(f);
      const silenced = f.status.has('silence');
      const items: ListItem[] = [
        { label: 'Attack', right: weapons.map((w) => TYPE_ICONS[w]).join(' '), desc: `Strike with your weapon (${weapons.map((w) => TYPE_NAMES[w]).join(' or ')}). Boost: one extra hit per BP.` },
        { label: 'Skills', disabled: silenced, desc: silenced ? 'Silenced: no skills for now.' : 'Use a skill (costs SP). Boost: a stronger skill.' },
        { label: 'Items', desc: 'Use an item from the satchel.' },
        {
          label: 'Lantern Link', right: `${Math.floor(this.core.link)}%`, disabled: !partners.length,
          desc: partners.length ? 'A duo attack with an ally. Uses the whole gauge.' : this.core.link >= LINK_MAX ? 'No partner can join right now.' : 'The gauge fills with every Break and weakness hit.',
        },
        { label: 'Guard', desc: 'Halve the damage taken this turn and gain 1 BP.' },
        { label: 'Flee', disabled: !!this.opts.noEscape, desc: this.opts.noEscape ? 'There is no escape from this fight!' : 'Try to escape the battle.' },
      ];
      const pick = await this.ui.list({
        title: `${f.name} · BP ${f.bp}`, items, x: 1262, y: 720 - 18 - this.fighters.filter((x) => x.side === 'party').length * 74 - 40, anchor: 'br', width: 250, cancel: false, showDesc: true,
        onSide: (_i, dir) => {
          const nb = Math.max(0, Math.min(Math.min(3, f.bp), this.boostSel + dir));
          if (nb !== this.boostSel) {
            this.boostSel = nb;
            Sfx.play('boost');
            this.renderParty();
          }
          return false;
        },
      });
      const boost = this.boostSel;
      if (pick === 0) {
        let weapon = weapons[0];
        if (weapons.length > 1) {
          const wi = await this.ui.list({
            title: 'Weapon', x: 1262 - 260, y: 430, anchor: 'br', width: 260, showDesc: true,
            items: weapons.map((w, k) => ({ label: `${TYPE_ICONS[w]} ${TYPE_NAMES[w]}`, desc: k === 0 ? 'Your own weapon.' : `The ${CRESTS[f.member!.crest!].name}'s weapon.` })),
          });
          if (wi < 0) continue;
          weapon = weapons[wi];
        }
        const t = await this.pickEnemy();
        if (!t) continue;
        return { kind: 'attack', target: t, boost, weapon };
      }
      if (pick === 1) {
        const skills = skillsOf(f.member!);
        const si = await this.ui.list({
          title: 'Skills', x: 1262 - 260, y: 430, anchor: 'br', width: 360, showDesc: true,
          items: skills.map((s) => ({ label: s.name, right: `${s.sp} SP`, disabled: !this.core.canUse(f, s), desc: s.desc + (s.type ? ` [${TYPE_NAMES[s.type]}]` : '') })),
        });
        if (si < 0) continue;
        const sk = skills[si];
        const targets = await this.pickTargets(f, sk);
        if (!targets) continue;
        return { kind: 'skill', skill: sk, targets, boost };
      }
      if (pick === 2) {
        const inv = Object.keys(this.st.data.inventory).filter((id) => ITEMS[id]?.kind === 'consumable');
        if (!inv.length) {
          Sfx.play('buzz');
          continue;
        }
        const ii = await this.ui.list({ title: 'Items', x: 1262 - 260, y: 430, anchor: 'br', width: 340, showDesc: true, items: inv.map((id) => ({ label: ITEMS[id].name, right: `×${this.st.count(id)}`, desc: ITEMS[id].desc })) });
        if (ii < 0) continue;
        const it = ITEMS[inv[ii]];
        if (it.escape) {
          if (this.opts.noEscape) {
            Sfx.play('buzz');
            continue;
          }
          this.st.take(it.id);
          Sfx.play('wind');
          return { kind: 'escape' };
        }
        let targets: Fighter[];
        if (it.all) targets = this.core.alive('party');
        else {
          const t = await this.pickAlly(!!it.revive);
          if (!t) continue;
          targets = [t];
        }
        this.st.take(it.id);
        return { kind: 'item', item: it.id, targets };
      }
      if (pick === 3) {
        const li = await this.ui.list({
          title: 'Lantern Link', x: 1262 - 260, y: 430, anchor: 'br', width: 380, showDesc: true,
          items: partners.map((p) => ({ label: p.link.name, portrait: p.partner.key, right: p.partner.name, desc: `${p.link.desc} [${TYPE_NAMES[p.link.type]}]` })),
        });
        if (li < 0) continue;
        const { partner, link } = partners[li];
        let target: Fighter | null = null;
        if (link.target === 'enemy') {
          target = await this.pickEnemy();
          if (!target) continue;
        }
        return { kind: 'link', link, partner, target };
      }
      if (pick === 4) {
        f.guarding = true;
        this.actor(f).setPose('guard');
        Sfx.play('confirm');
        return { kind: 'guard' };
      }
      if (pick === 5) return { kind: 'flee' };
    }
  }

  private async pickEnemy(): Promise<Fighter | null> {
    const list = this.core.alive('enemy');
    const i = await this.ui.list({
      title: 'Target', x: 1262 - 260, y: 430, anchor: 'br', width: 280,
      items: list.map((e) => ({ label: e.name, right: e.broken > 0 ? 'Broken' : `${e.charging ? '⚡ ' : ''}🛡${e.shields}` })),
      onMove: (k) => {
        this.targeted = list[k];
        this.renderTags();
      },
    });
    this.targeted = null;
    this.renderTags();
    return i < 0 ? null : list[i];
  }

  private async pickAlly(dead = false): Promise<Fighter | null> {
    const list = this.fighters.filter((f) => f.side === 'party' && (dead ? f.hp <= 0 : f.hp > 0));
    if (!list.length) {
      Sfx.play('buzz');
      return null;
    }
    const i = await this.ui.list({
      title: 'Ally', x: 1262 - 260, y: 430, anchor: 'br', width: 320,
      items: list.map((f) => ({ label: f.name, portrait: f.key, right: `${f.hp}/${f.maxHp}${f.status.size ? ` ${[...f.status.keys()].map((s) => STATUS_ICONS[s]).join('')}` : ''}` })),
    });
    return i < 0 ? null : list[i];
  }

  private async pickTargets(f: Fighter, sk: SkillDef): Promise<Fighter[] | null> {
    switch (sk.target) {
      case 'enemy': {
        const t = await this.pickEnemy();
        return t ? [t] : null;
      }
      case 'ally': {
        const t = await this.pickAlly();
        return t ? [t] : null;
      }
      case 'deadAlly': {
        const t = await this.pickAlly(true);
        return t ? [t] : null;
      }
      case 'allEnemies':
      case 'randomEnemies':
        return this.core.alive('enemy');
      case 'allAllies':
        return this.core.alive('party');
      case 'self':
        return [f];
    }
  }

  // ---------------------------------------------------------------- motion
  private async stepTo(f: Fighter, t: Fighter | null, out: boolean) {
    const a = this.actor(f);
    const home = this.look(f).home;
    const from = a.transform.position.clone();
    const to = out && t ? Vector3.lerp(home, this.look(t).home, 0.45) : home;
    const dur = 0.18;
    for (let k = 0; k <= 6; k++) {
      const p = Vector3.lerp(from, to, k / 6);
      p.y = World.groundY(p.x, p.z);
      a.transform.position = p;
      await this.host.wait(dur / 6);
    }
  }

  /** A short freeze of the animations on impact. */
  private hitStop(seconds: number) {
    Time.timeScale = 0.03;
    setTimeout(() => (Time.timeScale = this.running ? Battle.speed : 1), (seconds * 1000) / Battle.speed);
  }

  /** The target is pushed away from the attacker, then eases back home. */
  private knockback(from: Fighter, t: Fighter, dist: number) {
    const a = this.actor(t);
    const th = this.look(t).home, fh = this.look(from).home;
    const dx = th.x - fh.x, dz = th.z - fh.z, l = Math.hypot(dx, dz) || 1;
    const ox = (dx / l) * dist, oz = (dz / l) * dist;
    void (async () => {
      for (let k = 1; k <= 10; k++) {
        const e = k <= 2 ? k / 2 : 1 - (k - 2) / 8;
        const x = th.x + ox * e, z = th.z + oz * e;
        if (t.hp > 0 || t.side === 'party') a.transform.position = new Vector3(x, World.groundY(x, z), z);
        await this.host.wait(0.03);
      }
      if (t.hp > 0 || t.side === 'party') a.transform.position = th.clone();
    })();
  }

  // ---------------------------------------------------------------- end
  private async finish(result: BattleResult): Promise<BattleResult> {
    this.msg(null);
    // write HP / SP / poison back
    for (const f of this.fighters) {
      if (f.side !== 'party') continue;
      f.member!.hp = f.hp;
      f.member!.sp = f.sp;
      f.member!.poison = f.status.get('poison') ?? 0;
    }
    if (result === 'win') {
      const { xp, gold, jp, drops } = this.core.rewards();
      drops.push(...this.core.stolen);
      const allGold = gold + this.core.stolenGold;
      Sfx.music('victory');
      for (const f of this.fighters) if (f.side === 'party' && f.hp > 0) this.actor(f).setPose('victory');
      this.st.data.gold += allGold;
      for (const id of drops) this.st.give(id);
      this.ui.toast(`Victory! <b>+${xp} EXP</b> · <b>+${jp} JP</b> · <b>+${allGold} gold</b>${drops.length ? ` · ${drops.map((d) => ITEMS[d].name).join(', ')}` : ''}`);
      await this.host.wait(0.6);
      for (const f of this.fighters) {
        if (f.side !== 'party') continue;
        const m = f.member!;
        const up = f.hp > 0;
        const r = gainXp(m, up ? xp : Math.floor(xp / 2));
        const learnedJp = gainJp(m, up ? jp : Math.floor(jp / 2));
        if (!up) m.hp = 1; // fallen members stand up with 1 HP
        if (r.levels > 0 && up) {
          Sfx.play('levelup');
          this.ui.popup(this.headOf(f), `Level ${m.level}!`, 'big');
          this.host.fx.burst(this.actor(f).transform.position.add(new Vector3(0, 0.1, 0.3)), 'levelup');
          this.ui.toast(`<b>${f.name}</b> reached level ${m.level}!${r.learned.length ? ` Learned: <b>${r.learned.join(', ')}</b>` : ''}`);
          await this.host.wait(0.5);
        }
        if (learnedJp.length) {
          Sfx.play('magic');
          this.ui.toast(`<b>${f.name}</b> — ${esc(CRESTS[m.crest!].name)}: learned <b>${learnedJp.join(', ')}</b>`);
          await this.host.wait(0.4);
        }
      }
      await this.host.wait(1.6);
    } else if (result === 'escape') {
      await this.host.wait(0.3);
    }
    this.running = false;
    Time.timeScale = 1;
    if (Battle.current === this) Battle.current = null;
    cancelAnimationFrame(this.tickHandle);
    await this.host.ui.fade(1, 0.35);
    this.cleanup();
    return result;
  }

  private cleanup() {
    this.ui.show('#battle', false);
    this.ui.q('#world-tags').innerHTML = '';
    this.ui.closeAll();
    for (const a of this.spawned) this.host.despawn(a);
    const party = this.host.partyActors();
    party.forEach((a, i) => {
      if (this.homes[i]) a.transform.position = this.homes[i];
      a.facing = this.faced[i] ?? 'down';
      a.setPose('idle');
      a.tint = [1, 1, 1, 1];
    });
  }
}
