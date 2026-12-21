// The rules and the flow of a battle, without the engine: Battle.ts shows it (actors, popups, menus) through
// BattleView, Tools~/battle-sim.mjs runs thousands of them headless to balance Data.ts. Every random draw goes
// through `rng`, so a seeded run is repeatable.
//
// Shields + weaknesses ("Break": a weakness hit removes a shield, no shields = broken: the foe loses its turns
// until the end of the next round and takes double damage), Boost Points (+1 per round, up to 3 spent for more
// hits / power), statuses, passives, charged enemy moves (a Break cancels them), the Lantern Link gauge (fills on
// Breaks, spent on duo attacks) and the special rules of the mini-bosses.
import {
  AILMENTS, BOSS_IMMUNE, BOSS_SEASONS, CRESTS, SEASON_OF_WEATHER, type DamageType, ENEMIES, type EnemyDef, HEROES, ITEMS, type LinkDef, SKILLS, type SkillDef,
  type StatusId, WARDEN_PHASE2_WEAK, linkOf,
} from './Data';
import { type MemberState, battlePassives, mealXp, skillsOf, statsOf } from './State';

export type Side = 'party' | 'enemy';
export type BattleResult = 'win' | 'lose' | 'escape';

export interface Fighter {
  side: Side;
  name: string;
  /** hero id, or `e<i>` for the i-th enemy */
  key: string;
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
  /** rounds left broken (0 = not broken) */
  broken: number;
  bp: number;
  boostedThisRound: boolean;
  guarding: boolean;
  /** status → turns left */
  status: Map<StatusId, number>;
  weak: DamageType[];
  phase: number;
  /** active passives (heroes) */
  passives: string[];
  /** a charged move that lands on the foe's next turn (null = none) */
  charging: string | null;
  /** Last Stand used */
  endured: boolean;
  /** Old Silvergill under water: only Bow / Ice / Wind reach it */
  submerged: boolean;
  /** Sir Hollowhelm / the Moon Keeper: 'sun' | 'moon'; the Hollow Season: a Data.BOSS_SEASONS id */
  stance: string | null;
  /** the presentation's data (Battle.ts: actor, home, tag) */
  view?: unknown;
}

export type Action =
  | { kind: 'attack'; target: Fighter; boost: number; weapon: DamageType }
  | { kind: 'skill'; skill: SkillDef; targets: Fighter[]; boost: number }
  | { kind: 'item'; item: string; targets: Fighter[] }
  | { kind: 'guard' }
  | { kind: 'flee' }
  /** a smoke bomb (the item was taken by the menu) */
  | { kind: 'escape' }
  | { kind: 'link'; link: LinkDef; partner: Fighter; target: Fighter | null };

export interface HitResult {
  dmg: number;
  crit: boolean;
  /** struck a weakness of the target */
  weak: boolean;
  /** missed: blind attacker / Fleetfoot dodge / under water */
  miss: '' | 'miss' | 'dodge' | 'submerged';
  /** this hit broke the target */
  broke: boolean;
  /** this hit cancelled the target's charged move */
  cancelled: boolean;
  killed: boolean;
  /** a weakness the party didn't know yet */
  revealed: DamageType | null;
  /** Last Stand kept the target at 1 HP */
  endured: boolean;
  /** woke up the target */
  woke: boolean;
  counter: boolean;
}

/** What the battle shows: Battle.ts animates, the simulator does nothing (and chooses with autoAction). */
export interface BattleView {
  /** a hero's command (menus, or the auto-battle choice) */
  choose(f: Fighter): Promise<Action>;
  say(text: string | null): void;
  wait(seconds: number): Promise<void>;
  /** redraw tags / party / timeline */
  refresh(): void;
  turnStart(f: Fighter): void;
  /** the actor steps up / casts before an action, and back after it */
  actionStart(f: Fighter, kind: 'attack' | 'skill' | 'item' | 'link' | 'charge', target: Fighter | null, ranged: boolean, label?: string): Promise<void>;
  actionEnd(f: Fighter, kind: 'attack' | 'skill' | 'item' | 'link' | 'charge', ranged: boolean): Promise<void>;
  /** one swing of an attack */
  swing(f: Fighter): Promise<void>;
  hit(attacker: Fighter, target: Fighter, r: HitResult, fx: string, type: DamageType | undefined): Promise<void>;
  /** amount > 0; kind revive = stood up with that HP */
  heal(t: Fighter, amount: number, kind: 'hp' | 'sp' | 'revive', fx: string): void;
  status(t: Fighter, s: StatusId, on: boolean): void;
  /** a short line over a fighter (Immune, Guard, Shields restored...) */
  note(f: Fighter, text: string, kind?: '' | 'small' | 'big' | 'heal' | 'weak' | 'sp'): void;
  boost(f: Fighter, n: number, saved: boolean): void;
  /** poison / burn damage (dmg > 0) or regen (dmg < 0) at the start of a turn */
  tick(f: Fighter, dmg: number): Promise<void>;
  shieldsBack(f: Fighter): void;
  /** a boss changes (phase / stance / dive): message + effect */
  phase(f: Fighter, text: string, fx: 'fire' | 'ice' | 'light' | 'dark' | 'wind'): Promise<void>;
  /** the duo attack's opening (both heroes) */
  linkStart(a: Fighter, b: Fighter, link: LinkDef): Promise<void>;
  linkEnd(a: Fighter, b: Fighter): Promise<void>;
  kill(t: Fighter): Promise<void>;
  down(t: Fighter): void;
}

export interface BattleSetup {
  party: MemberState[];
  enemies: string[];
  difficulty?: { hp: number; atk: number; xp: number; gold: number };
  /** the region's strength (Data.REGION_SCALE): field foes only, bosses keep their numbers */
  scale?: { hp: number; atk: number; def?: number; xp: number; gold: number };
  weather?: { id: string; label: string; damage?: Partial<Record<string, number>> } | null;
  night?: boolean;
  noEscape?: boolean;
  /** weakness memory (flags `weak:<enemy>:<type>`) */
  knownWeak?(enemy: string, type: DamageType): boolean;
  learnWeak?(enemy: string, type: DamageType): void;
  rng?: () => number;
}

const RANGED: DamageType[] = ['bow', 'book'];
/** statuses counted down at the start of the bearer's turn (they act then) */
const TICKING: StatusId[] = ['poison', 'burn', 'regen'];
/** statuses that cost the bearer its turn */
const SKIPPING: StatusId[] = ['sleep', 'stun', 'webbed'];
/** what reaches a submerged foe */
const UNDERWATER: DamageType[] = ['bow', 'ice', 'wind'];

export const LINK_MAX = 100;
const ONE = { hp: 1, atk: 1, def: 1, xp: 1, gold: 1 };
const LINK_PER_BREAK = 34;
const LINK_PER_WEAK = 4;

export class BattleCore {
  fighters: Fighter[] = [];
  round = 0;
  /** this round's turn order */
  order: Fighter[] = [];
  current: Fighter | null = null;
  /** the Lantern Link gauge (0 - LINK_MAX), shared by the party */
  link = 0;
  escaped = false;
  /** items / gold taken by Pilfer (given at the end) */
  stolen: string[] = [];
  stolenGold = 0;
  readonly rng: () => number;
  /** statistics for the simulator */
  stats = { turns: 0, breaks: 0, links: 0, charges: 0, cancelled: 0, misses: 0 };

  constructor(readonly setup: BattleSetup, readonly view: BattleView) {
    this.rng = setup.rng ?? Math.random;
    const diff = setup.difficulty ?? { hp: 1, atk: 1, xp: 1, gold: 1 };
    for (const m of setup.party) {
      const s = statsOf(m);
      this.fighters.push({
        side: 'party', name: HEROES[m.id].name, key: m.id, member: m, hp: m.hp, maxHp: s.hp, sp: m.sp, maxSp: s.sp, atk: s.atk, dfn: s.def, mag: s.mag, spd: s.spd,
        shields: 0, maxShields: 0, broken: 0, bp: 1, boostedThisRound: false, guarding: false, status: new Map(m.poison > 0 ? [['poison', m.poison]] : []),
        weak: [], phase: 1, passives: battlePassives(m), charging: null, endured: false, submerged: false, stance: null,
      });
    }
    const n = setup.enemies.length;
    setup.enemies.forEach((id, i) => {
      const d = ENEMIES[id];
      const sc = !d.boss && setup.scale ? setup.scale : ONE;
      const count = setup.enemies.slice(0, i).filter((e) => e === id).length;
      const name = n > 1 && setup.enemies.filter((e) => e === id).length > 1 ? `${d.name} ${'ABCD'[count]}` : d.name;
      const season = d.mech === 'seasons' ? BOSS_SEASONS[SEASON_OF_WEATHER[setup.weather?.id ?? ''] ?? 2] : null;
      const stance = d.mech === 'stance' ? (setup.night ? 'moon' : 'sun') : season ? season.id : null;
      this.fighters.push({
        side: 'enemy', name, key: `e${i}`, def: d, hp: Math.round(d.stats.hp * diff.hp * sc.hp), maxHp: Math.round(d.stats.hp * diff.hp * sc.hp), sp: 0, maxSp: 0,
        atk: Math.round(d.stats.atk * diff.atk * sc.atk), dfn: Math.round(d.stats.def * (sc.def ?? 1)), mag: Math.round(d.stats.mag * diff.atk * sc.atk), spd: d.stats.spd,
        shields: d.shields, maxShields: d.shields, broken: 0, bp: 0, boostedThisRound: false, guarding: false, status: new Map(),
        weak: season ? [...season.weak] : stance && d.stances ? [...d.stances[stance as 'sun' | 'moon']] : [...d.weak], phase: 1, passives: [], charging: null, endured: false, submerged: false, stance,
      });
    });
  }

  alive(side: Side) {
    return this.fighters.filter((f) => f.side === side && f.hp > 0);
  }

  known(f: Fighter, t: DamageType) {
    return !!f.def && (this.setup.knownWeak?.(f.def.id, t) ?? false);
  }

  /** The weather's multiplier on a damage type. */
  private weatherDamage(t: DamageType | undefined) {
    return t ? this.setup.weather?.damage?.[t] ?? 1 : 1;
  }

  // ---------------------------------------------------------------- flow
  async run(): Promise<BattleResult> {
    const v = this.view;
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
      // Sir Hollowhelm changes stance every 3 rounds
      for (const f of this.alive('enemy')) {
        if (f.def?.mech === 'seasons' && this.round > 1 && (this.round - 1) % 3 === 0) {
          // the Hollow Season turns to the next season: new weaknesses (its 20 shields don't come back: the year wears down)
          const i = (BOSS_SEASONS.findIndex((s) => s.id === f.stance) + 1) % BOSS_SEASONS.length;
          const s = BOSS_SEASONS[i];
          f.stance = s.id;
          f.weak = [...s.weak];
          await v.phase(f, `${f.name} turns to ${s.label}! Its weaknesses change.`, s.fx);
          continue;
        }
        if (f.def?.mech !== 'stance' || !f.def.stances || this.round === 1 || (this.round - 1) % 3 !== 0) continue;
        f.stance = f.stance === 'sun' ? 'moon' : 'sun';
        f.weak = [...f.def.stances[f.stance as 'sun' | 'moon']];
        if (f.broken === 0) f.shields = f.maxShields;
        await v.phase(f, `${f.name} takes the Stance of the ${f.stance === 'sun' ? 'Sun' : 'Moon'}! His weaknesses change.`, f.stance === 'sun' ? 'light' : 'dark');
      }
      this.order = this.estimateOrder(true);
      v.refresh();
      for (const f of this.order) {
        if (f.hp <= 0) continue;
        if (f.side === 'enemy' && f.broken > 0) continue;
        this.current = f;
        v.turnStart(f);
        this.stats.turns++;
        const canAct = await this.startOfTurn(f);
        if (f.hp > 0 && canAct) {
          if (f.side === 'party') await this.partyTurn(f);
          else await this.enemyTurn(f);
        }
        this.current = null;
        if (this.escaped) result = 'escape';
        else if (this.alive('enemy').length === 0) result = 'win';
        else if (this.alive('party').length === 0) result = 'lose';
        if (result) break;
      }
      // end of round: timed statuses wear off, broken foes recover after their lost round
      for (const f of this.fighters) {
        for (const [s, n] of f.status) {
          if (TICKING.includes(s) || SKIPPING.includes(s)) continue;
          if (n <= 1) {
            f.status.delete(s);
            if (f.hp > 0) v.status(f, s, false);
          } else f.status.set(s, n - 1);
        }
        if (f.broken > 0 && --f.broken === 0 && f.hp > 0) {
          f.shields = f.maxShields;
          v.shieldsBack(f);
        }
      }
      v.refresh();
      if (this.round > 60 && !result) result = 'lose'; // a stalemate (the simulator's guard)
    }
    return result;
  }

  /** Speed order of a round (`roll`: with this round's random spread, else the estimate the timeline shows). */
  estimateOrder(roll = false) {
    const list = this.fighters.filter((f) => f.hp > 0 && !(f.side === 'enemy' && f.broken > 1));
    const key = new Map<Fighter, number>();
    for (const f of list) {
      let s = f.spd * (roll ? 0.85 + this.rng() * 0.3 : 1);
      if (f.status.has('frost')) s *= 0.6;
      if (f.status.has('haste')) s *= 1.4;
      if (this.round <= 1 && f.passives.includes('firststrike')) s *= 4;
      key.set(f, s);
    }
    return list.sort((a, b) => key.get(b)! - key.get(a)!);
  }

  /** Poison / burn / regen / Meditation / Lantern Warmth; returns false when the fighter loses this turn. */
  private async startOfTurn(f: Fighter): Promise<boolean> {
    const v = this.view;
    for (const s of TICKING) {
      const n = f.status.get(s);
      if (!n) continue;
      // a boss's Regen (the Hollow Season's Thaw Bloom) restores 2 %: 6 % of 36 000 HP outran a party out of SP
      const share = s === 'poison' ? 0.07 : s === 'burn' ? 0.06 : f.def?.boss ? -0.02 : -0.06;
      let dmg = Math.max(1, Math.round(f.maxHp * Math.abs(share))) * Math.sign(share);
      if (dmg > 0) dmg = Math.min(dmg, f.hp - 1);
      if (dmg !== 0) {
        f.hp = Math.min(f.maxHp, f.hp - dmg);
        await v.tick(f, dmg);
      }
      if (n <= 1) {
        f.status.delete(s);
        v.status(f, s, false);
      } else f.status.set(s, n - 1);
    }
    if (f.passives.includes('regen') && f.hp < f.maxHp) {
      const h = Math.min(f.maxHp - f.hp, Math.max(1, Math.round(f.maxHp * 0.04)));
      f.hp += h;
      v.heal(f, h, 'hp', 'heal');
    }
    if (f.passives.includes('meditate') && f.sp < f.maxSp) f.sp = Math.min(f.maxSp, f.sp + Math.max(1, Math.round(f.maxSp * 0.04)));
    for (const s of SKIPPING) {
      const n = f.status.get(s);
      if (!n) continue;
      if (n <= 1 || s === 'stun') {
        f.status.delete(s);
        v.status(f, s, false);
      } else f.status.set(s, n - 1);
      v.note(f, s === 'sleep' ? 'Zzz...' : s === 'stun' ? 'Stunned!' : 'Caught in the web!', 'small');
      v.refresh();
      await v.wait(0.5);
      return false;
    }
    v.refresh();
    return true;
  }

  // ---------------------------------------------------------------- party
  private async partyTurn(f: Fighter) {
    const a = await this.view.choose(f);
    await this.execute(f, a);
  }

  /** Runs a hero's action (menus and auto-battle both end here). */
  async execute(f: Fighter, a: Action) {
    const v = this.view;
    switch (a.kind) {
      case 'attack': {
        this.spendBoost(f, a.boost);
        const ranged = RANGED.includes(a.weapon);
        await v.actionStart(f, 'attack', a.target, ranged);
        for (let k = 0; k <= a.boost; k++) {
          let target = a.target;
          if (target.hp <= 0) {
            const left = this.alive('enemy');
            if (!left.length) break;
            target = left[0];
          }
          await v.swing(f);
          await this.hit(f, target, 1, a.weapon === 'book' ? 'mag' : 'phys', a.weapon, ranged ? 'arrow' : 'slash');
        }
        await v.actionEnd(f, 'attack', ranged);
        return;
      }
      case 'skill': {
        this.spendBoost(f, a.boost);
        f.sp -= a.skill.sp;
        await this.useSkill(f, a.skill, a.targets, a.boost);
        return;
      }
      case 'item': {
        await v.actionStart(f, 'item', null, true, ITEMS[a.item].name);
        for (const t of a.targets) this.applyItem(t, a.item);
        v.refresh();
        await v.wait(0.7);
        await v.actionEnd(f, 'item', true);
        return;
      }
      case 'guard':
        f.guarding = true;
        f.bp = Math.min(5, f.bp + 1);
        v.note(f, 'Guard', 'small');
        await v.wait(0.5);
        return;
      case 'escape':
        v.say('Smoke bomb! The party slips away.');
        await v.wait(0.8);
        this.escaped = true;
        return;
      case 'flee': {
        v.say('Fleeing...');
        await v.wait(0.6);
        if (this.rng() < 0.55 + 0.05 * this.round) this.escaped = true;
        else {
          v.say('Couldn\'t escape!');
          await v.wait(0.7);
        }
        v.say(null);
        return;
      }
      case 'link':
        await this.useLink(f, a.partner, a.link, a.target);
        return;
    }
  }

  private spendBoost(f: Fighter, b: number) {
    if (b <= 0) return;
    const saved = f.passives.includes('bpsaver') && this.rng() < 0.3;
    if (!saved) f.bp -= b;
    f.boostedThisRound = true;
    this.view.boost(f, b, saved);
  }

  /** Skills the fighter may use now (SP, Silence). */
  canUse(f: Fighter, sk: SkillDef) {
    return f.sp >= sk.sp && !f.status.has('silence');
  }

  /** Weapons a hero can attack with: their own, and their crest's when it differs. */
  weapons(f: Fighter): DamageType[] {
    const own = HEROES[f.member!.id].weapon;
    const c = f.member!.crest;
    const w = c ? (CREST_WEAPON[c] ?? null) : null;
    return w && w !== own ? [own, w] : [own];
  }

  /** Partners for a Lantern Link (gauge full, partner standing and free to act, a duo attack for the pair). */
  linkPartners(f: Fighter): { partner: Fighter; link: LinkDef }[] {
    if (this.link < LINK_MAX) return [];
    const out: { partner: Fighter; link: LinkDef }[] = [];
    for (const p of this.alive('party')) {
      if (p === f || SKIPPING.some((s) => p.status.has(s))) continue;
      const l = linkOf(f.key, p.key);
      if (l) out.push({ partner: p, link: l });
    }
    return out;
  }

  private async useSkill(f: Fighter, sk: SkillDef, targets: Fighter[], boost: number) {
    const v = this.view;
    const isAttack = sk.power !== undefined && sk.type !== undefined;
    await v.actionStart(f, 'skill', null, !(isAttack && sk.stat === 'phys'), sk.name);
    const pw = 1 + 0.6 * boost;
    if (isAttack) {
      const hits = (sk.hits ?? 1) + (sk.target === 'randomEnemies' ? boost : 0);
      for (let k = 0; k < hits; k++) {
        const left = this.alive('enemy');
        const list = sk.target === 'randomEnemies' ? [left[Math.floor(this.rng() * left.length)]].filter(Boolean) : targets.filter((t) => t.hp > 0);
        if (!list.length) break;
        for (const t of list) {
          const r = await this.hit(f, t, sk.power! * (sk.target === 'randomEnemies' ? 1 : pw), sk.stat ?? 'phys', sk.type, sk.fx, sk.pierce ?? 0);
          if (r && !r.miss && sk.steal && t.hp >= 0) this.steal(f, t);
        }
        if (sk.status) for (const t of list) if (t.hp > 0) this.tryStatus(t, sk.status.id, sk.status.turns, sk.status.chance);
      }
      if (sk.id === 'aim') for (const t of targets) for (const w of t.weak) if (t.def) this.setup.learnWeak?.(t.def.id, w);
    } else if (sk.status && !sk.heal && !sk.buff) {
      // an ailment without damage (Blinding Dust)
      for (const t of targets) if (t.hp > 0) this.tryStatus(t, sk.status.id, sk.status.turns, sk.status.chance);
      v.refresh();
      await v.wait(0.5);
    } else {
      const all = sk.revive && sk.target === 'allAllies' ? this.fighters.filter((x) => x.side === 'party') : targets;
      for (const t of all) {
        if (sk.revive && t.hp <= 0) {
          t.hp = Math.max(1, Math.round(t.maxHp * sk.revive * (1 + 0.3 * boost)));
          v.heal(t, t.hp, 'revive', sk.fx);
        }
        if (sk.heal && t.hp > 0) {
          const amount = Math.round((f.mag * sk.heal * 2.2 + 10) * (1 + 0.5 * boost) * (0.95 + this.rng() * 0.1));
          const before = t.hp;
          t.hp = Math.min(t.maxHp, t.hp + amount);
          v.heal(t, t.hp - before, 'hp', sk.fx);
        }
        if (t.hp <= 0) continue;
        if (sk.cure) this.cure(t, ['poison']);
        if (sk.cureAll) this.cure(t, AILMENTS);
        if (sk.buff) this.addStatus(t, sk.buff.id, sk.buff.turns + boost);
        for (const b of sk.buffs ?? []) this.addStatus(t, b.id, b.turns + boost);
      }
      v.refresh();
      await v.wait(0.6);
    }
    await v.actionEnd(f, 'skill', true);
  }

  private steal(f: Fighter, t: Fighter) {
    const drops = t.def?.drops ?? [];
    if (drops.length && this.rng() < 0.6) {
      const [id] = drops[Math.floor(this.rng() * drops.length)];
      if (ITEMS[id]?.kind === 'consumable') {
        this.stolen.push(id);
        this.view.note(f, `Stole ${ITEMS[id].name}!`, 'small');
        return;
      }
    }
    const gold = Math.max(3, Math.round((t.def?.gold ?? 5) * 0.5));
    this.stolenGold += gold;
    this.view.note(f, `Stole ${gold} gold!`, 'small');
  }

  private async useLink(f: Fighter, p: Fighter, l: LinkDef, target: Fighter | null) {
    const v = this.view;
    this.link = 0;
    this.stats.links++;
    await v.linkStart(f, p, l);
    const statOf = (x: Fighter) => (l.stat === 'phys' ? x.atk : l.stat === 'mag' ? x.mag : Math.max(x.atk, x.mag));
    const power = (statOf(f) + statOf(p)) * 0.62;
    const targets = l.target === 'allEnemies' ? this.alive('enemy') : [target && target.hp > 0 ? target : this.alive('enemy')[0]].filter(Boolean) as Fighter[];
    for (const t of targets) {
      await this.hit(f, t, l.power, l.stat === 'phys' ? 'phys' : 'mag', l.type, l.fx, l.pierce, power);
      if (l.status && t.hp > 0) this.tryStatus(t, l.status.id, l.status.turns, l.status.chance);
    }
    for (const a of this.alive('party')) {
      if (l.healParty) {
        const h = Math.min(a.maxHp - a.hp, Math.round(a.maxHp * l.healParty));
        if (h > 0) {
          a.hp += h;
          v.heal(a, h, 'hp', 'heal');
        }
      }
      if (l.cureParty) this.cure(a, AILMENTS);
      if (l.buffParty) this.addStatus(a, l.buffParty.id, l.buffParty.turns);
    }
    v.refresh();
    await v.linkEnd(f, p);
  }

  private applyItem(t: Fighter, id: string) {
    const it = ITEMS[id];
    const v = this.view;
    if (it.revive && t.hp <= 0) {
      t.hp = Math.round(t.maxHp * it.revive);
      v.heal(t, t.hp, 'revive', 'heal');
    }
    if (it.heal && t.hp > 0) {
      const b = t.hp;
      t.hp = Math.min(t.maxHp, t.hp + it.heal);
      v.heal(t, t.hp - b, 'hp', 'heal');
    }
    if (it.sp && t.hp > 0) {
      const b = t.sp;
      t.sp = Math.min(t.maxSp, t.sp + it.sp);
      v.heal(t, t.sp - b, 'sp', 'heal');
    }
    if (it.cure) this.cure(t, ['poison']);
    if (it.cureAll) this.cure(t, AILMENTS);
  }

  // ---------------------------------------------------------------- statuses
  private cure(t: Fighter, list: StatusId[]) {
    for (const s of list) if (t.status.delete(s)) this.view.status(t, s, false);
  }

  addStatus(t: Fighter, s: StatusId, turns: number) {
    const w = this.setup.weather?.id ?? '';
    // rain puts burns out after one turn; storms make frost last longer
    if (s === 'burn' && (w === 'rain' || w === 'storm')) turns = 1;
    if (s === 'frost' && w === 'storm') turns += 2;
    t.status.set(s, Math.max(turns, t.status.get(s) ?? 0));
    this.view.status(t, s, true);
  }

  /** An ailment with a chance (bosses shrug off sleep / stun / webs, Steadfast halves the chance). */
  tryStatus(t: Fighter, s: StatusId, turns: number, chance: number) {
    if (t.def?.boss && BOSS_IMMUNE.includes(s)) {
      this.view.note(t, 'Immune', 'small');
      return false;
    }
    if (t.passives.includes('statusward')) chance *= 0.5;
    if (this.rng() >= chance) return false;
    this.addStatus(t, s, turns);
    return true;
  }

  // ---------------------------------------------------------------- damage
  private multiplier(attacker: Fighter, target: Fighter, type: DamageType | undefined, stat: 'phys' | 'mag') {
    let m = 1;
    if (attacker.status.has('atkUp')) m *= 1.3;
    if (attacker.status.has('atkDown')) m *= 0.75;
    if (target.status.has('defUp')) m *= 0.65;
    if (target.status.has('defDown')) m *= 1.3;
    if (target.guarding) m *= 0.5;
    if (target.broken > 0) m *= 2;
    const weak = !!type && target.weak.includes(type);
    if (weak) m *= attacker.passives.includes('weakhunter') ? 1.3 * 1.2 : 1.3;
    if (type && attacker.passives.includes('elementalist') && (type === 'fire' || type === 'ice' || type === 'light' || type === 'wind')) m *= 1.15;
    if (attacker.passives.includes('nightowl') && this.setup.night) m *= 1.2;
    m *= this.weatherDamage(type);
    void stat;
    return m;
  }

  /** Damage of one hit (`statValue` overrides the attacker's ATK / MAG: duo attacks). */
  damage(attacker: Fighter, target: Fighter, power: number, stat: 'phys' | 'mag', type?: DamageType, statValue?: number) {
    const a = statValue ?? (stat === 'phys' ? attacker.atk : attacker.mag);
    const d = target.broken > 0 ? target.dfn * 0.5 : target.dfn;
    const base = (a * power * 2.4 * 60) / (60 + d * (stat === 'phys' ? 2.5 : 1.5));
    const crit = stat === 'phys' && this.rng() < 0.06;
    const v = base * this.multiplier(attacker, target, type, stat) * (0.92 + this.rng() * 0.16) * (crit ? 1.5 : 1);
    return { dmg: Math.max(1, Math.round(v)), crit };
  }

  /** One hit: misses, damage, Last Stand, shields / Break / charge cancel, link gauge, counters, KOs. */
  async hit(attacker: Fighter, target: Fighter, power: number, stat: 'phys' | 'mag', type: DamageType | undefined, fx: string, pierce = 0, statValue?: number, isCounter = false): Promise<HitResult | null> {
    if (target.hp <= 0) return null;
    const r: HitResult = { dmg: 0, crit: false, weak: false, miss: '', broke: false, cancelled: false, killed: false, revealed: null, endured: false, woke: false, counter: isCounter };
    if (target.submerged && !(type && UNDERWATER.includes(type))) r.miss = 'submerged';
    else if (stat === 'phys' && attacker.status.has('blind') && this.rng() < 0.5) r.miss = 'miss';
    else if (stat === 'phys' && target.passives.includes('evasion') && this.rng() < 0.15) r.miss = 'dodge';
    if (r.miss) {
      this.stats.misses++;
      await this.view.hit(attacker, target, r, fx, type);
      return r;
    }
    const { dmg, crit } = this.damage(attacker, target, power, stat, type, statValue);
    r.dmg = dmg;
    r.crit = crit;
    target.hp = Math.max(0, target.hp - dmg);
    if (target.hp <= 0 && target.passives.includes('endure') && !target.endured && dmg > 1) {
      target.hp = 1;
      target.endured = true;
      r.endured = true;
    }
    if (target.status.delete('sleep')) {
      r.woke = true;
      this.view.status(target, 'sleep', false);
    }
    r.weak = !!type && target.side === 'enemy' && target.weak.includes(type);
    if (target.side === 'enemy') {
      if (r.weak) {
        this.link = Math.min(LINK_MAX, this.link + LINK_PER_WEAK);
        if (type && !this.known(target, type)) {
          this.setup.learnWeak?.(target.def!.id, type);
          r.revealed = type;
        }
      }
      if (target.broken === 0 && target.hp > 0) {
        const lose = (r.weak ? 1 : 0) + pierce + (r.weak && attacker.passives.includes('shieldbreaker') && this.rng() < 0.25 ? 1 : 0);
        if (lose > 0) {
          target.shields = Math.max(0, target.shields - lose);
          if (target.shields === 0) {
            // broken: loses its turn this round (if it hasn't acted yet) and the next one
            target.broken = 2;
            r.broke = true;
            this.stats.breaks++;
            this.link = Math.min(LINK_MAX, this.link + LINK_PER_BREAK);
            if (target.charging) {
              target.charging = null;
              r.cancelled = true;
              this.stats.cancelled++;
            }
            if (target.submerged) target.submerged = false;
          }
        }
      }
      r.killed = target.hp <= 0;
    } else r.killed = target.hp <= 0;
    await this.view.hit(attacker, target, r, fx, type);
    if (r.killed) {
      if (target.side === 'enemy') await this.view.kill(target);
      else {
        target.status.clear();
        target.bp = 0;
        this.view.down(target);
      }
    } else if (!isCounter && stat === 'phys' && target.side === 'party' && attacker.side === 'enemy' && attacker.hp > 0 && target.passives.includes('counter') && this.rng() < 0.3) {
      this.view.note(target, 'Counter!', 'small');
      const w = HEROES[target.member!.id].weapon;
      await this.hit(target, attacker, 0.8, w === 'book' ? 'mag' : 'phys', w, RANGED.includes(w) ? 'arrow' : 'slash', 0, undefined, true);
    }
    return r;
  }

  // ---------------------------------------------------------------- enemies
  private async enemyTurn(f: Fighter) {
    const v = this.view;
    const d = f.def!;
    // Morcant's second phase
    if (d.id === 'warden' && f.phase === 1 && f.hp < f.maxHp * 0.5) {
      f.phase = 2;
      f.weak = [...WARDEN_PHASE2_WEAK];
      f.maxShields = 12;
      if (f.broken === 0) f.shields = 12;
      await v.phase(f, 'Morcant blazes up! His ashen armor shifts...', 'fire');
    }
    const fast = d.mech === 'tailwind' && ((this.setup.weather?.damage?.wind ?? 1) > 1 || f.hp < f.maxHp * 0.5);
    const actions = d.id === 'warden' && f.phase === 2 ? 2 : d.id === 'alphawolf' && f.hp < f.maxHp * 0.4 ? 2 : fast ? 2 : d.actions ?? 1;
    for (let a = 0; a < actions && f.hp > 0 && f.broken === 0; a++) {
      if (!this.alive('party').length) return;
      // a charged move lands now
      if (f.charging) {
        const sk = SKILLS[f.charging];
        f.charging = null;
        await this.enemySkill(f, sk, `${f.name} unleashes ${sk.name}!`);
        break;
      }
      if (d.charge && this.round > 1 && this.rng() < d.charge.chance) {
        f.charging = d.charge.skill;
        this.stats.charges++;
        await v.actionStart(f, 'charge', null, true, d.charge.text);
        await v.wait(1.1);
        await v.actionEnd(f, 'charge', true);
        break;
      }
      let move = this.pickMove(d);
      // the Hollow Season favours its season's move (the others stay possible)
      if (d.mech === 'seasons' && move !== 'attack' && this.rng() < 0.5) move = BOSS_SEASONS.find((s) => s.id === f.stance)?.move ?? move;
      if (move === 'bloom' && f.status.has('regen')) move = 'attack';
      if (move === 'howl' && f.status.has('atkUp')) move = 'attack';
      if (move === 'shieldwall' && f.status.has('defUp')) move = 'attack';
      if (move !== 'attack' && f.status.has('silence')) move = 'attack';
      if (move === 'attack') {
        const t = this.pickTarget();
        v.say(`${f.name} attacks`);
        await v.actionStart(f, 'attack', t, false);
        await v.swing(f);
        await this.hit(f, t, 1, 'phys', undefined, 'slash');
        await v.actionEnd(f, 'attack', false);
      } else await this.enemySkill(f, SKILLS[move], `${f.name}: ${SKILLS[move].name}`);
      v.say(null);
      await v.wait(0.25);
    }
    // Old Silvergill dives / surfaces after each of its turns
    if (d.mech === 'submerge' && f.hp > 0 && f.broken === 0) {
      f.submerged = !f.submerged;
      await v.phase(f, f.submerged ? `${f.name} dives under the water! Only arrows, ice and wind reach it.` : `${f.name} surfaces!`, f.submerged ? 'ice' : 'wind');
    }
  }

  private pickMove(d: EnemyDef) {
    const total = d.moves.reduce((s, m) => s + m[1], 0);
    let r = this.rng() * total;
    for (const [m, w] of d.moves) if ((r -= w) <= 0) return m;
    return d.moves[0][0];
  }

  /** A hero for a single-target enemy move: a taunting one most of the time, else the weaker a little more often. */
  private pickTarget(): Fighter {
    const party = this.alive('party');
    const taunt = party.filter((p) => p.status.has('taunt'));
    if (taunt.length && this.rng() < 0.75) return taunt[0];
    const w = party.map((p) => 1 + (1 - p.hp / p.maxHp));
    let x = this.rng() * w.reduce((s, v) => s + v, 0);
    for (let i = 0; i < party.length; i++) if ((x -= w[i]) <= 0) return party[i];
    return party[0];
  }

  private async enemySkill(f: Fighter, sk: SkillDef, label: string) {
    const v = this.view;
    v.say(label);
    await v.actionStart(f, 'skill', null, true, undefined);
    if (sk.target === 'self') {
      if (sk.buff) this.addStatus(f, sk.buff.id, sk.buff.turns);
      for (const b of sk.buffs ?? []) this.addStatus(f, b.id, b.turns);
      await v.wait(0.5);
    } else {
      const targets = sk.target === 'allEnemies' ? this.alive('party') : [this.pickTarget()];
      for (const t of targets) {
        let dealt = 0;
        if (sk.power !== undefined) {
          const r = await this.hit(f, t, sk.power, sk.stat ?? 'mag', undefined, sk.fx);
          dealt = r?.dmg ?? 0;
        }
        if (t.hp > 0 && sk.status) this.tryStatus(t, sk.status.id, sk.status.turns, sk.status.chance);
        if (t.hp > 0 && sk.drainBp && t.bp > 0) {
          t.bp = Math.max(0, t.bp - sk.drainBp);
          v.note(t, `BP −${sk.drainBp}`, 'small');
        }
        if (sk.lifesteal && dealt > 0) f.hp = Math.min(f.maxHp, f.hp + Math.round(dealt * sk.lifesteal));
      }
      if (sk.id === 'drain') {
        const heal = Math.round(f.maxHp * 0.06);
        f.hp = Math.min(f.maxHp, f.hp + heal);
        v.heal(f, heal, 'hp', 'dark');
      }
      if (!sk.power) await v.wait(0.4);
    }
    v.refresh();
    await v.actionEnd(f, 'skill', true);
  }

  // ---------------------------------------------------------------- auto-battle
  /**
   * The party's own choice (Auto, and the simulator): revive / heal / cure when an ally is in danger, a duo attack
   * on a broken or charging foe, else the strongest hit on the best target — broken foes first (double damage),
   * then known weaknesses, then charging foes (enough Boost to break them), then the fewest shields.
   */
  autoAction(f: Fighter): Action {
    const silenced = f.status.has('silence');
    const skills = silenced ? [] : skillsOf(f.member!).filter((s) => f.sp >= s.sp);
    const allies = this.alive('party');
    const fallen = this.fighters.filter((x) => x.side === 'party' && x.hp <= 0);
    const reviveSk = skills.find((s) => s.revive);
    if (fallen.length && reviveSk) return { kind: 'skill', skill: reviveSk, targets: reviveSk.target === 'allAllies' ? allies : [fallen[0]], boost: 0 };
    const hurt = allies.filter((x) => x.hp < x.maxHp * 0.4).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    if (hurt.length) {
      const all = skills.find((s) => s.heal && s.target === 'allAllies' && !s.revive);
      const one = skills.find((s) => s.heal && s.target === 'ally');
      if (all && hurt.length > 1) return { kind: 'skill', skill: all, targets: allies, boost: 0 };
      if (one) return { kind: 'skill', skill: one, targets: [hurt[0]], boost: 0 };
    }
    const locked = allies.find((x) => x.status.has('webbed') || x.status.has('silence') || (x.status.has('sleep') && x !== f));
    const cureAll = skills.find((s) => s.cureAll);
    if (locked && cureAll) return { kind: 'skill', skill: cureAll, targets: allies, boost: 0 };
    const poisoned = allies.find((x) => x.status.has('poison') || x.status.has('burn'));
    const cure = skills.find((s) => s.cure || s.cureAll);
    if (poisoned && cure && f.sp > f.maxSp * 0.5) return { kind: 'skill', skill: cure, targets: cure.target === 'allAllies' ? allies : [poisoned], boost: 0 };
    const enemies = this.alive('enemy');
    if (!enemies.length) return { kind: 'guard' };
    // a duo attack when the gauge is full and a foe is open to it
    const partners = this.linkPartners(f);
    if (partners.length) {
      const open = enemies.find((e) => e.broken > 0 || e.charging) ?? (enemies.length > 1 || enemies[0].def?.boss ? enemies[0] : null);
      if (open) {
        const best = partners.sort((a, b) => (b.link.target === 'allEnemies' ? enemies.length : 1.6) - (a.link.target === 'allEnemies' ? enemies.length : 1.6))[0];
        return { kind: 'link', link: best.link, partner: best.partner, target: open };
      }
    }
    // keep some SP for healing on the healer
    const reserve = HEROES[f.member!.id].skills.some(([id]) => SKILLS[id].heal) ? f.maxSp * 0.35 : 0;
    const weapons = this.weapons(f);
    const reach = (t: Fighter, type: DamageType | undefined) => !t.submerged || (!!type && UNDERWATER.includes(type));
    let best: { score: number; sk: SkillDef | null; weapon: DamageType; t: Fighter } | null = null;
    for (const t of enemies) {
      const rank = (type: DamageType | undefined) => (!reach(t, type) ? 0 : t.broken > 0 ? 3 : type && this.known(t, type) && t.weak.includes(type) ? (t.charging ? 2.6 : 2) : 1);
      const base = (1 + (t.maxShields - t.shields) * 0.04) * (t.broken > 0 ? 2 : 1);
      for (const w of weapons) {
        const sc = base * rank(w);
        if (!best || sc > best.score) best = { score: sc, sk: null, weapon: w, t };
      }
      for (const s of skills) {
        if (s.power === undefined || !s.type || f.sp - s.sp < reserve) continue;
        const count = s.target === 'allEnemies' ? enemies.length : 1;
        const sc = base * rank(s.type) * s.power * (s.hits ?? 1) * (count > 1 ? 0.8 * count : 1) * 0.92;
        if (sc > best!.score) best = { score: sc, sk: s, weapon: weapons[0], t };
      }
    }
    const b = best!;
    const weakHit = (type: DamageType | undefined) => !!type && b.t.weak.includes(type) && this.known(b.t, type);
    let boost = b.t.broken > 0 ? f.bp : f.bp >= 5 ? 1 : 0;
    // enough hits to break a charging foe before its move lands
    if (!b.sk && b.t.charging && b.t.broken === 0 && weakHit(b.weapon)) boost = Math.max(boost, b.t.shields - 1);
    boost = Math.max(0, Math.min(3, f.bp, boost));
    if (!b.sk) return { kind: 'attack', target: b.t, boost, weapon: b.weapon };
    const targets = b.sk.target === 'allEnemies' || b.sk.target === 'randomEnemies' ? enemies : [b.t];
    return { kind: 'skill', skill: b.sk, targets, boost };
  }

  // ---------------------------------------------------------------- rewards
  /** XP, gold, drops (rolled) and JP of a won battle. */
  rewards() {
    const diff = this.setup.difficulty ?? { hp: 1, atk: 1, xp: 1, gold: 1 };
    const enemies = this.fighters.filter((f) => f.side === 'enemy');
    const sc = (e: Fighter) => (!e.def!.boss && this.setup.scale ? this.setup.scale : ONE);
    const xp = Math.round(enemies.reduce((s, e) => s + e.def!.xp * sc(e).xp, 0) * diff.xp * mealXp());
    const gold = Math.round(enemies.reduce((s, e) => s + e.def!.gold * sc(e).gold, 0) * diff.gold);
    const jp = enemies.reduce((s, e) => s + (e.def!.jp ?? Math.max(1, Math.round((e.def!.xp * sc(e).xp) / 3))), 0);
    const drops: string[] = [];
    for (const e of enemies) for (const [id, p] of e.def!.drops ?? []) if (this.rng() < p) drops.push(id);
    return { xp, gold, jp, drops };
  }
}

/** crest id → its weapon */
const CREST_WEAPON: Record<string, DamageType> = Object.fromEntries(Object.values(CRESTS).map((c) => [c.id, c.weapon]));
