// Turn-based battles fought on the field: shields + weaknesses ("Break": hitting a weakness removes a
// shield, no shields = broken: the enemy loses its turns until the end of the next round and takes double
// damage) and Boost Points ("Lantern Spirit": +1 per round, spend up to 3 to hit more times / harder).
import { Time, Vector3 } from '@pia/core';
import type { Fx, FxKind } from './Fx';
import { Sfx } from './Audio';
import { CameraRig } from './CameraRig';
import { controls } from './Controls';
import { ENEMIES, type EnemyDef, ITEMS, SKILLS, STATUS_NAMES, type SkillDef, type StatusId, TYPE_ICONS, TYPE_NAMES, type DamageType, WARDEN_PHASE2_WEAK, HEROES } from './Data';
import { PixelActor } from './PixelActor';
import { GameState, type MemberState, gainXp, skillsOf, statsOf } from './State';
import { type ListItem, Ui, esc } from './Ui';
import { World } from './World';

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
  /** the weather over the battlefield: damage multipliers per damage type (Data/Weather.json "damage") */
  weatherNow?(): { label: string; damage?: Partial<Record<string, number>> };
  /** enemy HP / ATK and reward multipliers (Settings ▸ Difficulty) */
  difficulty?(): { hp: number; atk: number; xp: number; gold: number };
}

export type BattleResult = 'win' | 'lose' | 'escape';

interface Fighter {
  side: 'party' | 'enemy';
  name: string;
  actor: PixelActor;
  member?: MemberState;
  def?: EnemyDef;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  atk: number;
  dfn: number;
  mag: number;
  spd: number;
  shields: number;
  maxShields: number;
  broken: number;
  bp: number;
  boostedThisRound: boolean;
  guarding: boolean;
  status: Map<StatusId, number>;
  weak: DamageType[];
  home: Vector3;
  tagEl?: HTMLElement;
  key: string;
  phase: number;
}

const FX_COLORS: Record<string, [number, number, number, number]> = {
  slash: [1, 1, 1, 1], fire: [1, 0.55, 0.2, 1], ice: [0.6, 0.85, 1, 1], light: [1, 0.95, 0.6, 1], wind: [0.7, 1, 0.75, 1],
  heal: [0.6, 1, 0.6, 1], arrow: [1, 1, 1, 1], buff: [1, 0.9, 0.5, 1], dark: [0.65, 0.4, 0.9, 1], poison: [0.7, 0.4, 1, 1],
};
const FX_BURST: Record<string, FxKind> = { slash: 'hit', arrow: 'hit', fire: 'fire', ice: 'ice', light: 'light', wind: 'wind', dark: 'dark', poison: 'poison', heal: 'heal', buff: 'sparkle' };
const FX_SOUND: Record<string, Parameters<typeof Sfx.play>[0]> = { fire: 'fire', ice: 'ice', light: 'light', wind: 'wind', heal: 'heal', buff: 'magic', dark: 'magic', poison: 'magic' };

export class Battle {
  /** animation speed of battles (Settings ▸ Battle Speed, the Speed key): the time scale while fighting */
  static speed = 1;
  /** the party fights by itself (the Auto key); stays on between battles until turned off */
  static auto = false;
  /** the battle being fought (the host forwards the Speed / Auto keys to it) */
  static current: Battle | null = null;

  private fighters: Fighter[] = [];
  private round = 0;
  private center = new Vector3();
  private order: Fighter[] = [];
  private current: Fighter | null = null;
  private boost = 0;
  private targeted: Fighter | null = null;
  private running = true;
  private escaped = false;
  private spawned: PixelActor[] = [];
  private homes: Vector3[] = [];
  private faced: string[] = [];
  private tickHandle = 0;

  private weather: { label: string; damage?: Partial<Record<string, number>> } | null = null;

  constructor(private host: BattleHost, private enemyIds: string[], private opts: { boss?: boolean; noEscape?: boolean; music?: string; intro?: string } = {}) {}

  private get ui() {
    return this.host.ui;
  }
  private get st() {
    return this.host.state;
  }
  private alive(side: 'party' | 'enemy') {
    return this.fighters.filter((f) => f.side === side && f.hp > 0);
  }

  // ---------------------------------------------------------------- setup
  private setup(center: Vector3) {
    this.center = center.clone();
    const party = this.host.partyActors();
    const members = this.st.party;
    members.forEach((m, i) => {
      const a = party[i];
      if (!a) return;
      this.homes.push(a.transform.position.clone());
      this.faced.push(a.facing);
      const s = statsOf(m);
      const x = center.x + 3.4 + (i % 2) * 0.9, z = center.z - 1.9 + i * 1.25;
      const home = new Vector3(x, World.groundY(x, z), z);
      a.transform.position = home;
      a.facing = 'left';
      a.setPose(m.hp > 0 ? 'battle' : 'ko');
      this.fighters.push({
        side: 'party', name: HEROES[m.id].name, actor: a, member: m, hp: m.hp, maxHp: s.hp, sp: m.sp, maxSp: s.sp, atk: s.atk, dfn: s.def, mag: s.mag, spd: s.spd,
        shields: 0, maxShields: 0, broken: 0, bp: 1, boostedThisRound: false, guarding: false, status: new Map(m.poison > 0 ? [['poison', m.poison]] : []), weak: [], home, key: m.id, phase: 1,
      });
    });
    const n = this.enemyIds.length;
    const diff = this.host.difficulty?.() ?? { hp: 1, atk: 1, xp: 1, gold: 1 };
    this.enemyIds.forEach((id, i) => {
      const d = ENEMIES[id];
      this.st.setFlag(`seen:${id}`, 1);
      const a = this.host.spawnActor(d.sheet, 'monster', d.size);
      this.spawned.push(a);
      const big = d.size > 60;
      const x = center.x - (big ? 4.2 : 3.2 + (i % 2) * 1.5), z = center.z + (n === 1 ? -0.4 : -2 + (i * 3.6) / Math.max(1, n - 1));
      const home = new Vector3(x, World.groundY(x, z), z);
      a.transform.position = home;
      a.flipX = false;
      a.setPose('idle');
      const count = this.enemyIds.slice(0, i).filter((e) => e === id).length;
      const name = n > 1 && this.enemyIds.filter((e) => e === id).length > 1 ? `${d.name} ${'ABCD'[count]}` : d.name;
      this.fighters.push({
        side: 'enemy', name, actor: a, def: d, hp: Math.round(d.stats.hp * diff.hp), maxHp: Math.round(d.stats.hp * diff.hp), sp: 0, maxSp: 0,
        atk: Math.round(d.stats.atk * diff.atk), dfn: d.stats.def, mag: Math.round(d.stats.mag * diff.atk), spd: d.stats.spd,
        shields: d.shields, maxShields: d.shields, broken: 0, bp: 0, boostedThisRound: false, guarding: false, status: new Map(), weak: [...d.weak], home, key: `e${i}`, phase: 1,
      });
    });
    this.host.rig.frame(new Vector3(center.x, center.y, center.z), 14.5, 30);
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
      f.tagEl = el;
    }
    this.refreshHelp();
    this.renderTags();
    this.renderParty();
  }

  /** The key hints under the battle (they follow the device used last, the speed and auto state). */
  refreshHelp() {
    const c = controls();
    this.ui.q('#bhelp').innerHTML =
      `${c.hint('ok')} Confirm · ${c.hint('back')} Back · ←/→ Boost (BP) · ` +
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

  private known(f: Fighter, t: DamageType) {
    return this.st.flag(`weak:${f.def!.id}:${t}`) > 0;
  }

  private renderTags() {
    for (const f of this.fighters) {
      if (!f.tagEl) continue;
      if (f.hp <= 0) {
        f.tagEl.style.display = 'none';
        continue;
      }
      const weak = f.weak.map((t) => (this.known(f, t) ? `<span title="${TYPE_NAMES[t]}">${TYPE_ICONS[t]}</span>` : '<span class="unknown">?</span>')).join('');
      f.tagEl.className = `etag${f.broken > 0 ? ' broken' : ''}${this.targeted === f ? ' target' : ''}`;
      f.tagEl.innerHTML = `<div class="en">${esc(f.name)}</div><div class="ehp"><i style="width:${(100 * f.hp) / f.maxHp}%"></i></div>${
        f.broken > 0 ? '<div class="breaktxt">BREAK!</div>' : `<div class="eshield"><span class="shield">${f.shields}</span><span class="weak">${weak}</span></div>`
      }`;
    }
  }

  private renderParty() {
    const box = this.ui.q('#bparty');
    box.innerHTML = this.fighters
      .filter((f) => f.side === 'party')
      .map((f) => {
        const pips = Array.from({ length: 5 }, (_, k) => `<i class="${k < f.bp ? (this.current === f && k >= f.bp - this.boost ? 'use' : 'on') : ''}"></i>`).join('');
        const st = [...f.status.keys()].map((s) => STATUS_NAMES[s]).join(' · ');
        return `<div class="bm${this.current === f ? ' active' : ''}${f.hp <= 0 ? ' ko' : ''}"><i class="pt pt-${f.key}"></i><div class="bm-main"><div class="bm-top"><span class="bm-name">${f.name}</span><span class="bm-status">${st}</span></div>
          <div class="bm-bars"><div>HP ${f.hp}/${f.maxHp}<div class="bar hp${f.hp < f.maxHp * 0.3 ? ' low' : ''}"><i style="width:${(100 * f.hp) / f.maxHp}%"></i></div></div>
          <div>SP ${f.sp}/${f.maxSp}<div class="bar sp"><i style="width:${(100 * f.sp) / Math.max(1, f.maxSp)}%"></i></div></div></div><div class="bp">${pips}</div></div></div>`;
      })
      .join('');
  }

  private renderTimeline() {
    const now = this.order.filter((f) => f.hp > 0);
    const next = this.estimateOrder();
    const el = (f: Fighter, isNow: boolean) =>
      f.side === 'party'
        ? `<div class="tl pt pt-${f.key}${isNow ? ' now' : ''}"></div>`
        : `<div class="tl enemy${isNow ? ' now' : ''}${f.broken > 0 ? ' broken' : ''}"><span>${f.name.slice(0, 1)}</span></div>`;
    const curIdx = this.current ? now.indexOf(this.current) : -1;
    const rest = curIdx >= 0 ? now.slice(curIdx) : now;
    this.ui.q('#timeline .tl-list').innerHTML = rest.map((f) => el(f, f === this.current)).join('') + '<div class="tl-sep"></div>' + next.map((f) => el(f, false)).join('');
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
  private tick = () => {
    if (!this.running) return;
    for (const f of this.fighters) {
      if (!f.tagEl || f.hp <= 0) continue;
      const p = f.actor.transform.position;
      const h = (f.def?.size ?? 40) * 0.05 + 0.25;
      const xy = this.ui.toPanel(new Vector3(p.x, p.y + h, p.z));
      if (xy) {
        f.tagEl.style.left = `${xy[0]}px`;
        f.tagEl.style.top = `${xy[1]}px`;
      }
    }
    this.tickHandle = requestAnimationFrame(this.tick);
  };

  // ---------------------------------------------------------------- flow
  async run(center: Vector3): Promise<BattleResult> {
    Battle.current = this;
    Time.timeScale = Battle.speed;
    this.setup(center);
    this.buildUi();
    this.tick();
    Sfx.music(this.opts.music ?? (this.opts.boss ? 'boss' : 'battle'));
    this.msg(this.opts.intro ?? (this.fighters.filter((f) => f.side === 'enemy').length > 1 ? 'Monsters appear!' : `${this.fighters.find((f) => f.side === 'enemy')!.name} appears!`));
    await this.host.wait(1.1);
    // the weather changes some damage types for the whole battle (rain douses fire, storms feed the wind...)
    this.weather = this.host.weatherNow?.() ?? null;
    const effects = Object.entries(this.weather?.damage ?? {}).filter(([, v]) => v !== undefined && v !== 1);
    if (effects.length) {
      const list = effects.map(([t, v]) => `${TYPE_ICONS[t as DamageType]} ${TYPE_NAMES[t as DamageType]} ${v! > 1 ? '▲' : '▼'}`).join('  ');
      this.msg(`${this.weather!.label}: ${list}`);
      await this.host.wait(1.4);
    }
    this.msg(null);
    let result: BattleResult | null = null;
    while (!result) {
      this.round++;
      for (const f of this.fighters) {
        if (f.side === 'party' && f.hp > 0) {
          if (this.round > 1 && !f.boostedThisRound) f.bp = Math.min(5, f.bp + 1);
          f.boostedThisRound = false;
          f.guarding = false;
        }
      }
      this.order = this.estimateOrder(true);
      this.renderParty();
      for (const f of this.order) {
        if (f.hp <= 0) continue;
        if (f.side === 'enemy' && f.broken > 0) continue;
        this.current = f;
        this.renderTimeline();
        this.renderParty();
        await this.startOfTurn(f);
        if (f.hp > 0) {
          if (f.side === 'party') await this.partyTurn(f);
          else await this.enemyTurn(f);
        }
        this.current = null;
        if (this.escaped) result = 'escape';
        else if (this.alive('enemy').length === 0) result = 'win';
        else if (this.alive('party').length === 0) result = 'lose';
        if (result) break;
      }
      // end of round: statuses wear off, broken enemies recover after their lost round
      for (const f of this.fighters) {
        for (const [s, n] of f.status) {
          if (s === 'poison') continue;
          if (n <= 1) f.status.delete(s);
          else f.status.set(s, n - 1);
        }
        if (f.broken > 0 && --f.broken === 0 && f.hp > 0) {
          f.shields = f.maxShields;
          f.actor.setPose('idle');
          this.ui.popup(this.headOf(f), 'Shields restored', 'small');
        }
      }
      this.renderTags();
    }
    return this.finish(result);
  }

  private estimateOrder(roll = false) {
    const list = this.fighters.filter((f) => f.hp > 0 && !(f.side === 'enemy' && f.broken > 1));
    const key = new Map<Fighter, number>();
    for (const f of list) key.set(f, f.spd * (roll ? 0.85 + Math.random() * 0.3 : 1) * (f.status.has('atkUp') ? 1 : 1));
    return list.sort((a, b) => key.get(b)! - key.get(a)!);
  }

  private headOf(f: Fighter) {
    const p = f.actor.transform.position;
    return new Vector3(p.x, p.y + (f.def ? f.def.size * 0.05 * 0.7 : 1.4), p.z);
  }

  private async startOfTurn(f: Fighter) {
    const poison = f.status.get('poison');
    if (poison) {
      const dmg = Math.max(1, Math.round(f.maxHp * 0.07));
      f.hp = Math.max(1, f.hp - dmg);
      this.ui.popup(this.headOf(f), String(dmg), 'small');
      if (poison <= 1) f.status.delete('poison');
      else f.status.set('poison', poison - 1);
      this.renderParty();
      this.renderTags();
      await this.host.wait(0.35);
    }
  }

  // ---------------------------------------------------------------- party turn
  private async partyTurn(f: Fighter) {
    f.actor.setPose('battle');
    if (Battle.auto) {
      await this.host.wait(0.25);
      // (the player may have turned auto off during that short pause)
      if (Battle.auto) return this.autoTurn(f);
    }
    for (;;) {
      this.boost = 0;
      this.renderParty();
      const items: ListItem[] = [
        { label: 'Attack', right: TYPE_NAMES[HEROES[f.member!.id].weapon], desc: `Strike with your weapon (${TYPE_NAMES[HEROES[f.member!.id].weapon]}). Boost: one extra hit per BP.` },
        { label: 'Skills', desc: 'Use a skill (costs SP). Boost: a stronger skill.' },
        { label: 'Items', desc: 'Use an item from the satchel.' },
        { label: 'Guard', desc: 'Halve the damage taken this turn and gain 1 BP.' },
        { label: 'Flee', disabled: !!this.opts.noEscape, desc: this.opts.noEscape ? 'There is no escape from this fight!' : 'Try to escape the battle.' },
      ];
      const pick = await this.ui.list({
        title: `${f.name} · BP ${f.bp}`, items, x: 1262, y: 720 - 18 - this.fighters.filter((x) => x.side === 'party').length * 74 - 8, anchor: 'br', width: 250, cancel: false, showDesc: true,
        onSide: (_i, dir) => {
          const nb = Math.max(0, Math.min(Math.min(3, f.bp), this.boost + dir));
          if (nb !== this.boost) {
            this.boost = nb;
            Sfx.play('boost');
            this.renderParty();
          }
          return false;
        },
      });
      const boost = this.boost;
      if (pick === 0) {
        const t = await this.pickEnemy();
        if (!t) continue;
        this.spendBoost(f, boost);
        await this.attack(f, t, boost);
        return;
      }
      if (pick === 1) {
        const skills = skillsOf(f.member!);
        const si = await this.ui.list({
          title: 'Skills', x: 1262 - 260, y: 430, anchor: 'br', width: 340, showDesc: true,
          items: skills.map((s) => ({ label: s.name, right: `${s.sp} SP`, disabled: f.sp < s.sp, desc: s.desc + (s.type ? ` [${TYPE_NAMES[s.type]}]` : '') })),
        });
        if (si < 0) continue;
        const sk = skills[si];
        const targets = await this.pickTargets(f, sk);
        if (!targets) continue;
        this.spendBoost(f, boost);
        f.sp -= sk.sp;
        await this.useSkill(f, sk, targets, boost);
        return;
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
          this.msg('Smoke bomb! The party slips away.');
          Sfx.play('wind');
          await this.host.wait(0.8);
          this.escaped = true;
          return;
        }
        let targets: Fighter[];
        if (it.all) targets = this.alive('party');
        else {
          const t = await this.pickAlly(!!it.revive);
          if (!t) continue;
          targets = [t];
        }
        this.st.take(it.id);
        f.actor.play('item', 0.6, 'battle');
        this.msg(`${f.name} uses ${it.name}`);
        await this.host.wait(0.45);
        for (const t of targets) this.applyItem(t, it.id);
        this.renderParty();
        await this.host.wait(0.7);
        this.msg(null);
        return;
      }
      if (pick === 3) {
        f.guarding = true;
        f.bp = Math.min(5, f.bp + 1);
        f.actor.setPose('guard');
        this.ui.popup(this.headOf(f), 'Guard', 'small');
        Sfx.play('confirm');
        await this.host.wait(0.5);
        return;
      }
      if (pick === 4) {
        const chance = 0.55 + 0.05 * this.round;
        this.msg('Fleeing...');
        await this.host.wait(0.6);
        if (Math.random() < chance) {
          Sfx.play('wind');
          this.escaped = true;
        } else {
          this.msg('Couldn\'t escape!');
          Sfx.play('buzz');
          await this.host.wait(0.7);
        }
        this.msg(null);
        return;
      }
    }
  }

  /**
   * Auto-battle: revive / heal when an ally is in danger, else the strongest hit on the best target — broken foes
   * first (double damage), then known weaknesses, then the fewest shields. Boost is spent on broken foes, or one
   * point when the gauge is full.
   */
  private async autoTurn(f: Fighter) {
    const skills = skillsOf(f.member!).filter((s) => f.sp >= s.sp);
    const allies = this.alive('party');
    const fallen = this.fighters.filter((x) => x.side === 'party' && x.hp <= 0);
    const reviveSk = skills.find((s) => s.revive);
    if (fallen.length && reviveSk) return this.autoUse(f, reviveSk, [fallen[0]], 0);
    const hurt = allies.filter((x) => x.hp < x.maxHp * 0.4).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    if (hurt.length) {
      const all = skills.find((s) => s.heal && s.target === 'allAllies');
      const one = skills.find((s) => s.heal && s.target === 'ally');
      if (all && hurt.length > 1) return this.autoUse(f, all, allies, 0);
      if (one) return this.autoUse(f, one, [hurt[0]], 0);
    }
    const poisoned = allies.find((x) => x.status.has('poison'));
    const cure = skills.find((s) => s.cure);
    if (poisoned && cure && f.sp > f.maxSp * 0.5) return this.autoUse(f, cure, [poisoned], 0);
    const enemies = this.alive('enemy');
    if (!enemies.length) return;
    // keep some SP for healing on the healer
    const reserve = HEROES[f.member!.id].skills.some(([id]) => SKILLS[id].heal) ? f.maxSp * 0.35 : 0;
    const weapon = HEROES[f.member!.id].weapon;
    let best: { score: number; sk: SkillDef | null; t: Fighter } | null = null;
    for (const t of enemies) {
      const rank = (type: DamageType | undefined) => (t.broken > 0 ? 3 : type && this.known(t, type) && t.weak.includes(type) ? 2 : 1);
      const base = (1 + (t.maxShields - t.shields) * 0.04) * (t.broken > 0 ? 2 : 1);
      const atk = base * rank(weapon);
      if (!best || atk > best.score) best = { score: atk, sk: null, t };
      for (const s of skills) {
        if (s.power === undefined || !s.type || f.sp - s.sp < reserve) continue;
        const count = s.target === 'allEnemies' ? enemies.length : 1;
        const sc = base * rank(s.type) * s.power * (s.hits ?? 1) * (count > 1 ? 0.8 * count : 1) * 0.92;
        if (sc > best.score) best = { score: sc, sk: s, t };
      }
    }
    const b = best!;
    const boost = Math.min(3, b.t.broken > 0 ? f.bp : f.bp >= 5 ? 1 : 0);
    if (!b.sk) {
      this.spendBoost(f, boost);
      return this.attack(f, b.t, boost);
    }
    const targets = b.sk.target === 'allEnemies' || b.sk.target === 'randomEnemies' ? enemies : [b.t];
    return this.autoUse(f, b.sk, targets, boost);
  }

  private async autoUse(f: Fighter, sk: SkillDef, targets: Fighter[], boost: number) {
    this.spendBoost(f, boost);
    f.sp -= sk.sp;
    await this.useSkill(f, sk, targets, boost);
  }

  private spendBoost(f: Fighter, b: number) {
    if (b <= 0) return;
    f.bp -= b;
    f.boostedThisRound = true;
    this.ui.popup(this.headOf(f), `Boost ×${b}`, 'big');
    Sfx.play('boost');
  }

  private async pickEnemy(): Promise<Fighter | null> {
    const list = this.alive('enemy');
    const i = await this.ui.list({
      title: 'Target', x: 1262 - 260, y: 430, anchor: 'br', width: 260,
      items: list.map((e) => ({ label: e.name, right: e.broken > 0 ? 'Broken' : `🛡${e.shields}` })),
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
    const i = await this.ui.list({ title: 'Ally', x: 1262 - 260, y: 430, anchor: 'br', width: 300, items: list.map((f) => ({ label: f.name, portrait: f.key, right: `${f.hp}/${f.maxHp}` })) });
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
        return this.alive('enemy');
      case 'allAllies':
        return this.alive('party');
      case 'self':
        return [f];
    }
  }

  // ---------------------------------------------------------------- actions
  private async stepTo(f: Fighter, t: Fighter | null, out: boolean) {
    const from = f.actor.transform.position.clone();
    const to = out && t ? Vector3.lerp(f.home, t.home, 0.45) : f.home;
    if (!out && !t) {
      // back home
    }
    const dur = 0.18;
    for (let k = 0; k <= 6; k++) {
      const p = Vector3.lerp(from, to, k / 6);
      p.y = World.groundY(p.x, p.z);
      f.actor.transform.position = p;
      await this.host.wait(dur / 6);
    }
  }

  private multiplier(attacker: Fighter, target: Fighter, type: DamageType | undefined) {
    let m = 1;
    if (attacker.status.has('atkUp')) m *= 1.3;
    if (attacker.status.has('atkDown')) m *= 0.75;
    if (target.status.has('defUp')) m *= 0.65;
    if (target.status.has('defDown')) m *= 1.3;
    if (target.guarding) m *= 0.5;
    if (target.broken > 0) m *= 2;
    if (type && target.weak.includes(type)) m *= 1.3;
    if (type) m *= this.weather?.damage?.[type] ?? 1;
    return m;
  }

  private damage(attacker: Fighter, target: Fighter, power: number, stat: 'phys' | 'mag', type?: DamageType) {
    const a = stat === 'phys' ? attacker.atk : attacker.mag;
    const d = target.broken > 0 ? target.dfn * 0.5 : target.dfn;
    const base = (a * power * 2.4 * 60) / (60 + d * (stat === 'phys' ? 2.5 : 1.5));
    const crit = stat === 'phys' && Math.random() < 0.06;
    const v = base * this.multiplier(attacker, target, type) * (0.92 + Math.random() * 0.16) * (crit ? 1.5 : 1);
    return { dmg: Math.max(1, Math.round(v)), crit };
  }

  /** One hit: damage, shields, break, popups. */
  private async hit(attacker: Fighter, target: Fighter, power: number, stat: 'phys' | 'mag', type: DamageType | undefined, fx: string, pierce = 0) {
    if (target.hp <= 0) return;
    const { dmg, crit } = this.damage(attacker, target, power, stat, type);
    target.hp = Math.max(0, target.hp - dmg);
    const weakHit = !!type && target.side === 'enemy' && target.weak.includes(type);
    target.actor.flash = 1;
    const col = FX_COLORS[fx] ?? FX_COLORS.slash;
    target.actor.setFlashColor(col);
    this.host.fx.burst(this.headOf(target).add(new Vector3(0, -0.3, 0.3)), FX_BURST[fx] ?? 'hit');
    this.hitStop(crit || weakHit ? 0.11 : 0.06);
    this.knockback(attacker, target, crit ? 0.6 : 0.35);
    if (target.hp > 0) target.actor.play(target.side === 'party' ? 'hurt' : 'hurt', 0.3, target.side === 'party' ? (target.guarding ? 'guard' : 'battle') : target.broken > 0 ? 'hurt' : 'idle');
    this.ui.popup(this.headOf(target), String(dmg), weakHit ? 'weak' : '');
    if (crit) this.ui.popup(this.headOf(target), 'Critical!', 'small');
    Sfx.play(crit ? 'crit' : FX_SOUND[fx] ?? 'hit');
    if (fx !== 'slash' && fx !== 'arrow') Sfx.play('hit');
    this.host.rig.shake(crit || weakHit ? 0.35 : 0.15);
    if (target.side === 'enemy') {
      if (type && weakHit && !this.known(target, type)) {
        this.st.setFlag(`weak:${target.def!.id}:${type}`);
        this.ui.popup(new Vector3(this.headOf(target).x, this.headOf(target).y + 0.6, this.headOf(target).z), `${TYPE_NAMES[type]} weakness!`, 'small');
      }
      if (target.broken === 0 && target.hp > 0) {
        const lose = (weakHit ? 1 : 0) + pierce;
        if (lose > 0) {
          target.shields = Math.max(0, target.shields - lose);
          if (target.shields === 0) {
            // broken: loses its turn this round (if not yet acted) and the next one
            target.broken = this.order.indexOf(target) > this.order.indexOf(this.current!) ? 2 : 2;
            target.actor.setPose('hurt');
            this.ui.popup(this.headOf(target), 'BREAK!', 'big');
            this.host.fx.burst(this.headOf(target), 'break');
            this.hitStop(0.2);
            Sfx.play('break');
            this.host.rig.shake(0.5);
          }
        }
      }
      if (target.hp <= 0) await this.kill(target);
    } else if (target.hp <= 0) {
      target.actor.setPose('ko');
      target.status.clear();
      target.bp = 0;
      Sfx.play('ko');
      this.ui.popup(this.headOf(target), 'Down', 'small');
    }
    this.renderTags();
    this.renderParty();
    await this.host.wait(0.22);
  }

  /** A short freeze of the animations on impact. */
  private hitStop(seconds: number) {
    Time.timeScale = 0.03;
    setTimeout(() => (Time.timeScale = this.running ? Battle.speed : 1), (seconds * 1000) / Battle.speed);
  }

  /** The target is pushed away from the attacker, then eases back home. */
  private knockback(from: Fighter, t: Fighter, dist: number) {
    const a = t.actor;
    const dx = t.home.x - from.home.x, dz = t.home.z - from.home.z, l = Math.hypot(dx, dz) || 1;
    const ox = (dx / l) * dist, oz = (dz / l) * dist;
    void (async () => {
      for (let k = 1; k <= 10; k++) {
        const e = k <= 2 ? k / 2 : 1 - ((k - 2) / 8) ** 2 * 0 - (k - 2) / 8;
        const x = t.home.x + ox * e, z = t.home.z + oz * e;
        if (t.hp > 0 || t.side === 'party') a.transform.position = new Vector3(x, World.groundY(x, z), z);
        await this.host.wait(0.03);
      }
      if (t.hp > 0 || t.side === 'party') a.transform.position = t.home.clone();
    })();
  }

  private async kill(t: Fighter) {
    t.actor.setPose('hurt');
    if (t.tagEl) t.tagEl.style.display = 'none';
    // fade out: shrink into the ground
    const a = t.actor;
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

  private async attack(f: Fighter, t: Fighter, boost: number) {
    const type = HEROES[f.member!.id].weapon;
    const ranged = type === 'bow' || type === 'book';
    if (!ranged) await this.stepTo(f, t, true);
    for (let k = 0; k <= boost; k++) {
      let target = t;
      if (target.hp <= 0) {
        const left = this.alive('enemy');
        if (!left.length) break;
        target = left[0];
      }
      f.actor.play('attack', 0.3, 'battle');
      await this.host.wait(0.12);
      await this.hit(f, target, 1, type === 'book' ? 'mag' : 'phys', type, ranged ? 'arrow' : 'slash');
    }
    if (!ranged) await this.stepTo(f, null, false);
    f.actor.setPose('battle');
  }

  private async useSkill(f: Fighter, sk: SkillDef, targets: Fighter[], boost: number) {
    this.msg(sk.name);
    const isAttack = sk.power !== undefined && sk.type !== undefined;
    f.actor.play(isAttack && sk.stat === 'phys' ? 'attack' : 'cast', 0.55, 'battle');
    if (!isAttack) Sfx.play(FX_SOUND[sk.fx] ?? 'magic');
    await this.host.wait(0.4);
    const pw = 1 + 0.6 * boost;
    if (isAttack) {
      const hits = (sk.hits ?? 1) + (sk.target === 'randomEnemies' ? boost : 0);
      for (let k = 0; k < hits; k++) {
        const list = sk.target === 'randomEnemies' ? [this.alive('enemy')[Math.floor(Math.random() * this.alive('enemy').length)]].filter(Boolean) : targets.filter((t) => t.hp > 0);
        if (!list.length) break;
        for (const t of list) await this.hit(f, t, sk.power! * (sk.target === 'randomEnemies' ? 1 : pw), sk.stat ?? 'phys', sk.type, sk.fx, sk.pierce ?? 0);
        if (sk.status) for (const t of list) if (t.hp > 0 && Math.random() < sk.status.chance) this.addStatus(t, sk.status.id, sk.status.turns);
      }
      if (sk.id === 'aim')
        for (const t of targets) for (const w of t.weak) this.st.setFlag(`weak:${t.def!.id}:${w}`);
    } else {
      for (const t of targets) {
        if (sk.revive) {
          if (t.hp > 0) continue;
          t.hp = Math.round(t.maxHp * sk.revive * (1 + 0.3 * boost));
          t.actor.setPose('battle');
          this.ui.popup(this.headOf(t), `+${t.hp}`, 'heal');
        }
        if (sk.heal && t.hp > 0) {
          const v = Math.round((f.mag * sk.heal * 2.2 + 10) * (1 + 0.5 * boost) * (0.95 + Math.random() * 0.1));
          const before = t.hp;
          t.hp = Math.min(t.maxHp, t.hp + v);
          this.ui.popup(this.headOf(t), `+${t.hp - before}`, 'heal');
        }
        if (sk.cure) t.status.delete('poison');
        if (sk.buff) this.addStatus(t, sk.buff.id, sk.buff.turns + boost);
        t.actor.flash = 0.8;
        t.actor.setFlashColor(FX_COLORS[sk.fx]);
        this.host.fx.burst(t.actor.transform.position.add(new Vector3(0, 0.2, 0.3)), FX_BURST[sk.fx] ?? 'sparkle');
      }
      this.renderParty();
      await this.host.wait(0.6);
    }
    this.msg(null);
    f.actor.setPose('battle');
  }

  private addStatus(t: Fighter, s: StatusId, turns: number) {
    t.status.set(s, Math.max(turns, t.status.get(s) ?? 0));
    this.ui.popup(new Vector3(this.headOf(t).x, this.headOf(t).y + 0.5, this.headOf(t).z), STATUS_NAMES[s], 'small');
  }

  private applyItem(t: Fighter, id: string) {
    const it = ITEMS[id];
    if (it.revive && t.hp <= 0) {
      t.hp = Math.round(t.maxHp * it.revive);
      t.actor.setPose('battle');
      this.ui.popup(this.headOf(t), `+${t.hp}`, 'heal');
    }
    if (it.heal && t.hp > 0) {
      const b = t.hp;
      t.hp = Math.min(t.maxHp, t.hp + it.heal);
      this.ui.popup(this.headOf(t), `+${t.hp - b}`, 'heal');
    }
    if (it.sp && t.hp > 0) {
      const b = t.sp;
      t.sp = Math.min(t.maxSp, t.sp + it.sp);
      this.ui.popup(this.headOf(t), `+${t.sp - b} SP`, 'sp');
    }
    if (it.cure) t.status.delete('poison');
    Sfx.play('heal');
  }

  // ---------------------------------------------------------------- enemy turn
  private async enemyTurn(f: Fighter) {
    const d = f.def!;
    // boss phases
    if (d.id === 'warden' && f.phase === 1 && f.hp < f.maxHp * 0.5) {
      f.phase = 2;
      f.weak = [...WARDEN_PHASE2_WEAK];
      f.maxShields = 12;
      if (f.broken === 0) f.shields = 12;
      this.msg('Morcant blazes up! His ashen armor shifts...');
      f.actor.play('cast', 1, 'idle');
      Sfx.play('fire');
      this.host.rig.shake(0.6);
      await this.host.wait(1.4);
      this.msg(null);
      this.renderTags();
    }
    const actions = d.id === 'warden' && f.phase === 2 ? 2 : d.id === 'alphawolf' && f.hp < f.maxHp * 0.4 ? 2 : 1;
    for (let a = 0; a < actions && f.hp > 0 && f.broken === 0; a++) {
      if (!this.alive('party').length) return;
      const total = d.moves.reduce((s, m) => s + m[1], 0);
      let r = Math.random() * total, move = d.moves[0][0];
      for (const [m, w] of d.moves) if ((r -= w) <= 0) {
        move = m;
        break;
      }
      if (move === 'howl' && f.status.has('atkUp')) move = 'attack';
      const party = this.alive('party');
      const pickOne = () => {
        // prefer the weakest a little
        const w = party.map((p) => 1 + (1 - p.hp / p.maxHp));
        let x = Math.random() * w.reduce((s, v) => s + v, 0);
        for (let i = 0; i < party.length; i++) if ((x -= w[i]) <= 0) return party[i];
        return party[0];
      };
      if (move === 'attack') {
        const t = pickOne();
        this.msg(`${f.name} attacks`);
        await this.stepTo(f, t, true);
        f.actor.play('attack', 0.35, 'idle');
        await this.host.wait(0.15);
        await this.hit(f, t, 1, 'phys', undefined, 'slash');
        await this.stepTo(f, null, false);
      } else {
        const sk = SKILLS[move];
        this.msg(`${f.name}: ${sk.name}`);
        f.actor.play('cast', 0.6, 'idle');
        Sfx.play(FX_SOUND[sk.fx] ?? 'magic');
        await this.host.wait(0.5);
        if (sk.target === 'self') {
          if (sk.buff) this.addStatus(f, sk.buff.id, sk.buff.turns);
          f.actor.flash = 0.8;
          await this.host.wait(0.5);
        } else {
          const targets = sk.target === 'allEnemies' ? party : [pickOne()];
          for (const t of targets) {
            await this.hit(f, t, sk.power ?? 1, sk.stat ?? 'mag', undefined, sk.fx);
            if (sk.status && t.hp > 0 && Math.random() < sk.status.chance) this.addStatus(t, sk.status.id, sk.status.turns);
          }
          if (move === 'drain') {
            const heal = Math.round(f.maxHp * 0.06);
            f.hp = Math.min(f.maxHp, f.hp + heal);
            this.ui.popup(this.headOf(f), `+${heal}`, 'heal');
          }
        }
      }
      this.msg(null);
      await this.host.wait(0.25);
    }
  }

  // ---------------------------------------------------------------- end
  private async finish(result: BattleResult): Promise<BattleResult> {
    this.msg(null);
    // write HP / SP back
    for (const f of this.fighters) {
      if (f.side !== 'party') continue;
      f.member!.hp = f.hp;
      f.member!.sp = f.sp;
      f.member!.poison = f.status.get('poison') ?? 0;
    }
    if (result === 'win') {
      const enemies = this.fighters.filter((f) => f.side === 'enemy');
      const diff = this.host.difficulty?.() ?? { hp: 1, atk: 1, xp: 1, gold: 1 };
      const xp = Math.round(enemies.reduce((s, e) => s + e.def!.xp, 0) * diff.xp);
      const gold = Math.round(enemies.reduce((s, e) => s + e.def!.gold, 0) * diff.gold);
      const drops: string[] = [];
      for (const e of enemies) for (const [id, p] of e.def!.drops ?? []) if (Math.random() < p) drops.push(id);
      Sfx.music('victory');
      for (const f of this.fighters) if (f.side === 'party' && f.hp > 0) f.actor.setPose('victory');
      this.st.data.gold += gold;
      for (const id of drops) this.st.give(id);
      this.ui.toast(`Victory! <b>+${xp} EXP</b> · <b>+${gold} gold</b>${drops.length ? ` · ${drops.map((d) => ITEMS[d].name).join(', ')}` : ''}`);
      await this.host.wait(0.6);
      for (const f of this.fighters) {
        if (f.side !== 'party' || f.hp <= 0 || xp <= 0) continue;
        const r = gainXp(f.member!, xp);
        if (r.levels > 0) {
          Sfx.play('levelup');
          this.ui.popup(this.headOf(f), `Level ${f.member!.level}!`, 'big');
          this.host.fx.burst(f.actor.transform.position.add(new Vector3(0, 0.1, 0.3)), 'levelup');
          this.ui.toast(`<b>${f.name}</b> reached level ${f.member!.level}!${r.learned.length ? ` Learned: <b>${r.learned.join(', ')}</b>` : ''}`);
          await this.host.wait(0.5);
        }
      }
      // fallen members get half the XP and stand up with 1 HP
      for (const f of this.fighters) if (f.side === 'party' && f.hp <= 0) {
        gainXp(f.member!, Math.floor(xp / 2));
        f.member!.hp = 1;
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

