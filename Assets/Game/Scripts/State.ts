// The saved state of a Cloudvale game (party, inventory, flags, quests, position) + derived stats and the
// save slots (PlayerPrefs, JSON).
import { PlayerPrefs } from '@pia/core';
import { GRAPHICS_PRESETS, guessPreset } from './Perf';
import { CRESTS, HEROES, ITEMS, MAX_LEVEL, MEALS, PASSIVES, SKILLS, type SkillDef, type StatKey, type Stats, passiveSlots, xpToNext } from './Data';
import { forgeBonus, mealStats } from './Life';
import type { WeatherSave } from './Sky';

export interface MemberState {
  id: string;
  level: number;
  xp: number;
  hp: number;
  sp: number;
  equip: { weapon: string; armor: string; accessory: string };
  poison: number;
  /** the Lantern Crest worn (Data.CRESTS id; missing = none) */
  crest?: string;
  /** JP earned per crest (kept when the crest is taken off) */
  jp?: Record<string, number>;
  /** passives in the slots (Data.PASSIVES ids; passiveSlots(level) of them count) */
  passives?: string[];
  /** skills learned outside levels / crests (the ultimates of the personal stories: ink `learn`) */
  learned?: string[];
}

/** Progress of a quest (definitions: Story/Quests.json, logic: Quests.ts). n = defeats toward the step's objective. */
export interface QuestState { step: number; done: boolean; n?: number }

export interface SaveData {
  version: 1;
  party: MemberState[];
  inventory: Record<string, number>;
  gold: number;
  flags: Record<string, number>;
  quests: Record<string, QuestState>;
  chests: string[];
  pos: [number, number];
  facing: string;
  playTime: number;
  shrine: string;
  savedAt: number;
  /** time of day (0-24) and the weather (Sky.ts); missing in old saves */
  hour?: number;
  weather?: WeatherSave;
  /** the quest the guide trail leads to (missing = the main quest) */
  tracked?: string;
  /** shrines visited (fast travel between them from the world map); missing in old saves */
  shrines?: string[];
  /** Lantern Crests found (Data.CRESTS ids) */
  crests?: string[];
  /** days since the start of the journey (Calendar.json; missing in old saves = 0) */
  day?: number;
  /** forge levels of weapons by item id (every copy of the item shares it) */
  forge?: Record<string, number>;
  /** the meal eaten at the Golden Goose and the battles it still lasts */
  meal?: { id: string; battles: number };
  /** fish caught: count and the longest (cm) */
  fish?: Record<string, { n: number; best: number }>;
  /** New Game+ round (0 / missing = the first journey) */
  ngPlus?: number;
  /** New Game+: members carried over who have not joined again yet (they come back as they were, Lv / gear / skills) */
  bench?: MemberState[];
}

/**
 * The parts of the save every member's stats read (forge levels, the meal): set by the GameState in use, so
 * statsOf keeps its one-argument form (menus, battles and the balance simulator call it everywhere).
 */
const shared: { forge: Record<string, number>; meal: { id: string; battles: number } | null } = { forge: {}, meal: null };

export interface Settings {
  music: number;
  sfx: number;
  textSpeed: number;
  tiltShift: boolean;
  encounterRate: number;
  /** the light trail toward the tracked quest's target */
  questGuide: boolean;
  /** 'High' = sun shadows up to 60 m (2 cascades), 'Low' = 35 m (1 cascade), 'Off' = none */
  shadows: 'High' | 'Low' | 'Off';
  /** enemy strength: Story (weaker foes, more EXP) / Normal / Hard (stronger foes, more gold) */
  difficulty: Difficulty;
  /** battle animation speed (1 or 2) */
  battleSpeed: number;
  /** saves into the Auto slot when entering a region, before a boss and after resting */
  autoSave: boolean;
  /** terrain grass density (0 = no grass - 1) */
  grass: number;
  /** rendered pixels per screen pixel (0.5 - 1), upscaled with FSR */
  renderScale: number;
  /** URP post-processing (bloom, grading) on / off */
  post: boolean;
  /** the round map in the corner of the screen */
  minimap: boolean;
  /** lower the graphics by itself while the game runs slowly (Perf.ts AutoQuality) */
  autoQuality: boolean;
  /** the on-screen stick and buttons (Touch.ts): 'Auto' = on touch screens */
  touch: 'Auto' | 'On' | 'Off';
}

export type Difficulty = 'Story' | 'Normal' | 'Hard';
/** Enemy HP / ATK and reward multipliers per difficulty. */
export const DIFFICULTY: Record<Difficulty, { hp: number; atk: number; xp: number; gold: number }> = {
  Story: { hp: 0.7, atk: 0.75, xp: 1.25, gold: 1 },
  Normal: { hp: 1, atk: 1, xp: 1, gold: 1 },
  Hard: { hp: 1.35, atk: 1.2, xp: 1.1, gold: 1.25 },
};

const PREFIX = 'cloudvale.';
export const SLOT_COUNT = 3;
/** slot 0 = the Auto slot (written by the game, only loaded by the player) */
export const AUTO_SLOT = 0;

export class GameState {
  data: SaveData;

  constructor(data?: SaveData) {
    this.data = data ?? GameState.fresh();
    this.bind();
    // saves from before crests / passives (v1.2): fill the passive slots once
    for (const m of this.data.party) if (!m.passives) fillPassiveSlots(m);
  }

  /** Makes this state the one statsOf reads (forge levels, meal). */
  bind() {
    shared.forge = this.data.forge ??= {};
    shared.meal = this.data.meal ?? null;
  }

  // ---- forge / meals / fish
  forgeLevel(id: string) {
    return this.data.forge?.[id] ?? 0;
  }
  setForgeLevel(id: string, lv: number) {
    (this.data.forge ??= {})[id] = lv;
    this.bind();
    for (const m of this.data.party) this.clampVitals(m);
  }
  eat(id: string) {
    this.data.meal = { id, battles: MEALS[id].battles };
    this.bind();
  }
  /** One battle fought: the meal wears off after its battles. */
  mealBattle() {
    const m = this.data.meal;
    if (!m) return;
    if (--m.battles <= 0) delete this.data.meal;
    this.bind();
    for (const p of this.data.party) this.clampVitals(p);
  }
  caught(fish: string) {
    return this.data.fish?.[fish]?.n ?? 0;
  }
  /** Records a catch; true = a new record length. */
  addCatch(fish: string, size: number) {
    const f = ((this.data.fish ??= {})[fish] ??= { n: 0, best: 0 });
    f.n++;
    const record = size > f.best;
    if (record) f.best = size;
    return record;
  }
  private clampVitals(m: MemberState) {
    const s = statsOf(m);
    m.hp = Math.min(m.hp, s.hp);
    m.sp = Math.min(m.sp, s.sp);
  }

  static fresh(): SaveData {
    return {
      version: 1,
      party: [GameState.newMember('alden', 1)],
      inventory: { ricecake: 4, antidote: 2 },
      gold: 120,
      flags: {},
      quests: {},
      chests: [],
      pos: [0, 0],
      facing: 'down',
      playTime: 0,
      shrine: 'shrine_village',
      savedAt: 0,
    };
  }

  /**
   * New Game+ from a cleared journey: heroes (levels, gear, crests, skills), gold, items and records carry over; key
   * items, flags (but monster weaknesses and recipes), quests and chests start again. Everyone but Alden waits on the
   * bench until the story brings them back.
   */
  static plusFrom(old: SaveData): GameState {
    const d = GameState.fresh();
    const keep = (k: string) => k.startsWith('weak:') || k.startsWith('recipe_');
    const members = (JSON.parse(JSON.stringify([...old.party, ...(old.bench ?? [])])) as MemberState[]).map((m) => ({ ...m, poison: 0 }));
    d.party = members.filter((m) => m.id === 'alden');
    d.bench = members.filter((m) => m.id !== 'alden');
    d.inventory = Object.fromEntries(Object.entries(old.inventory).filter(([k, n]) => n > 0 && ITEMS[k] && ITEMS[k].kind !== 'key'));
    for (const m of members) for (const slot of ['weapon', 'armor', 'accessory'] as const) if (m.equip[slot] && ITEMS[m.equip[slot]]?.kind === 'key') m.equip[slot] = '';
    d.gold = old.gold;
    d.flags = Object.fromEntries(Object.entries(old.flags).filter(([k]) => keep(k)));
    d.crests = [...(old.crests ?? [])];
    d.forge = { ...(old.forge ?? {}) };
    d.fish = { ...(old.fish ?? {}) };
    d.ngPlus = (old.ngPlus ?? 0) + 1;
    const g = new GameState(d);
    for (const m of d.party) {
      const s = statsOf(m);
      m.hp = s.hp;
      m.sp = s.sp;
    }
    return g;
  }

  static newMember(id: string, level: number): MemberState {
    const h = HEROES[id];
    const m: MemberState = { id, level, xp: 0, hp: 1, sp: 1, equip: { ...h.startEquip }, poison: 0, jp: {}, passives: [] };
    fillPassiveSlots(m);
    const s = statsOf(m);
    m.hp = s.hp;
    m.sp = s.sp;
    return m;
  }

  // ---- party
  get party() {
    return this.data.party;
  }
  member(id: string) {
    return this.data.party.find((m) => m.id === id) ?? null;
  }
  addMember(id: string) {
    if (this.member(id)) return;
    const back = this.data.bench?.findIndex((b) => b.id === id) ?? -1;
    if (back >= 0) {
      const m = this.data.bench!.splice(back, 1)[0];
      const s = statsOf(m);
      m.hp = s.hp;
      m.sp = s.sp;
      this.data.party.push(m);
      return;
    }
    const lv = Math.max(1, Math.round(this.data.party.reduce((a, m) => a + m.level, 0) / this.data.party.length));
    const m = GameState.newMember(id, lv);
    m.xp = 0;
    this.data.party.push(m);
  }
  /** Puts a crest on a member (taking it off whoever wore it); '' takes theirs off. */
  wearCrest(member: MemberState, crest: string) {
    if (crest) for (const m of this.data.party) if (m.crest === crest) delete m.crest;
    if (crest) member.crest = crest;
    else delete member.crest;
    const s = statsOf(member);
    member.hp = Math.min(member.hp, s.hp);
    member.sp = Math.min(member.sp, s.sp);
  }
  healAll() {
    for (const m of this.data.party) {
      const s = statsOf(m);
      m.hp = s.hp;
      m.sp = s.sp;
      m.poison = 0;
    }
  }

  // ---- inventory
  count(id: string) {
    return this.data.inventory[id] ?? 0;
  }
  give(id: string, n = 1) {
    this.data.inventory[id] = this.count(id) + n;
    if (this.data.inventory[id] <= 0) delete this.data.inventory[id];
  }
  take(id: string, n = 1) {
    if (this.count(id) < n) return false;
    this.give(id, -n);
    return true;
  }
  /** items owned + equipped copies of an equipment id */
  owned(id: string) {
    let n = this.count(id);
    for (const m of this.data.party) if (m.equip.weapon === id || m.equip.armor === id || m.equip.accessory === id) n++;
    return n;
  }
  equip(member: MemberState, slot: 'weapon' | 'armor' | 'accessory', id: string) {
    const old = member.equip[slot];
    if (id && !this.take(id)) return false;
    if (old) this.give(old);
    member.equip[slot] = id;
    const s = statsOf(member);
    member.hp = Math.min(member.hp, s.hp);
    member.sp = Math.min(member.sp, s.sp);
    return true;
  }

  // ---- flags (declared in Story/Quests.json)
  flag(name: string) {
    return this.data.flags[name] ?? 0;
  }
  setFlag(name: string, v = 1) {
    this.data.flags[name] = v;
  }

  // ---- saving
  static slotKey(slot: number) {
    return `${PREFIX}slot${slot}`;
  }
  save(slot: number) {
    this.data.savedAt = Date.now();
    PlayerPrefs.setString(GameState.slotKey(slot), JSON.stringify(this.data));
    PlayerPrefs.setInt(`${PREFIX}lastSlot`, slot);
    PlayerPrefs.save();
  }
  static load(slot: number): GameState | null {
    const s = PlayerPrefs.getString(GameState.slotKey(slot), '');
    if (!s) return null;
    try {
      const d = JSON.parse(s) as SaveData;
      if (d.version !== 1) return null;
      return new GameState(d);
    } catch {
      return null;
    }
  }
  static summary(slot: number): SaveData | null {
    return GameState.load(slot)?.data ?? null;
  }
  /** Slots whose journey reached the ending (New Game+ can start from them). */
  static clearedSlots(): number[] {
    const out: number[] = [];
    for (let i = AUTO_SLOT; i <= SLOT_COUNT; i++) if ((GameState.summary(i)?.flags.ending ?? 0) > 0) out.push(i);
    return out;
  }
  static lastSlot(): number {
    let best = -1, t = -1;
    for (let i = AUTO_SLOT; i <= SLOT_COUNT; i++) {
      const d = GameState.summary(i);
      if (d && d.savedAt > t) (t = d.savedAt), (best = i);
    }
    return best;
  }
  static loadSettings(): Settings {
    const def: Settings = {
      music: 0.55, sfx: 0.7, textSpeed: 1, tiltShift: true, encounterRate: 1, questGuide: true, shadows: 'High',
      difficulty: 'Normal', battleSpeed: 1, autoSave: true, grass: 1, renderScale: 1, post: true, minimap: true, autoQuality: true,
      touch: 'Auto',
    };
    try {
      const saved = PlayerPrefs.getString(`${PREFIX}settings`, '');
      // first run: graphics guessed from the machine (integrated GPUs / few cores start lighter)
      if (!saved) return { ...def, ...GRAPHICS_PRESETS[guessPreset()] };
      return { ...def, ...JSON.parse(saved) };
    } catch {
      return def;
    }
  }
  static saveSettings(s: Settings) {
    PlayerPrefs.setString(`${PREFIX}settings`, JSON.stringify(s));
    PlayerPrefs.save();
  }
}

/** Stats of a member: base + growth × (level − 1) + equipment and crest bonuses, then Vigor / Deep Focus. */
export function statsOf(m: MemberState): Stats {
  const h = HEROES[m.id];
  const s = {} as Stats;
  for (const k of Object.keys(h.base) as StatKey[]) s[k] = Math.round(h.base[k] + h.growth[k] * (m.level - 1));
  for (const id of [m.equip.weapon, m.equip.armor, m.equip.accessory]) {
    const b = id ? ITEMS[id]?.bonus : undefined;
    if (b) for (const k of Object.keys(b) as StatKey[]) s[k] += b[k] ?? 0;
    const f = id ? forgeBonus(id, shared.forge[id] ?? 0) : null;
    if (f) for (const k of Object.keys(f) as StatKey[]) s[k] += f[k] ?? 0;
  }
  const cb = m.crest ? CRESTS[m.crest]?.bonus : undefined;
  if (cb) for (const k of Object.keys(cb) as StatKey[]) s[k] += cb[k] ?? 0;
  const p = activePassives(m);
  if (p.includes('vigor')) s.hp = Math.round(s.hp * 1.1);
  if (p.includes('focus')) s.sp = Math.round(s.sp * 1.15);
  return mealStats(s, shared.meal?.id);
}

/** JP a member has in a crest. */
export const jpOf = (m: MemberState, crest: string) => m.jp?.[crest] ?? 0;

/** Skills of the worn crest learned so far (enough JP in it). */
export function crestSkills(m: MemberState): SkillDef[] {
  const c = m.crest ? CRESTS[m.crest] : undefined;
  if (!c) return [];
  const jp = jpOf(m, c.id);
  return c.skills.filter(([, need]) => jp >= need).map(([id]) => SKILLS[id]);
}

/** The hero's own skills (by level), then the worn crest's. */
export function skillsOf(m: MemberState): SkillDef[] {
  return [...HEROES[m.id].skills.filter(([, lv]) => m.level >= lv).map(([id]) => SKILLS[id]), ...(m.learned ?? []).filter((id) => SKILLS[id]).map((id) => SKILLS[id]), ...crestSkills(m)];
}

/** Passives a member can put in a slot: the hero's (by level) + those of every crest mastered by them. */
export function knownPassives(m: MemberState): string[] {
  const out = HEROES[m.id].passives.filter(([, lv]) => m.level >= lv).map(([id]) => id);
  for (const c of Object.values(CRESTS)) if (jpOf(m, c.id) >= c.masterJp && !out.includes(c.passive)) out.push(c.passive);
  return out;
}

/** The passives at work: the slotted ones the member knows, as many as the level's slots. */
export function activePassives(m: MemberState): string[] {
  const known = knownPassives(m);
  return (m.passives ?? []).filter((p) => known.includes(p) && PASSIVES[p]).slice(0, passiveSlots(m.level));
}

/** The passives at work in a battle: the slotted ones + the meal's (Data.MEALS passive). */
export function battlePassives(m: MemberState): string[] {
  const p = activePassives(m);
  const extra = shared.meal ? MEALS[shared.meal.id]?.passive : undefined;
  return extra && !p.includes(extra) ? [...p, extra] : p;
}

/** EXP multiplier of the meal eaten (1 = none). */
export const mealXp = () => 1 + ((shared.meal && MEALS[shared.meal.id]?.xp) || 0);

/** Puts newly known passives into free slots (the player can rearrange them in Menu ▸ Passives). */
export function fillPassiveSlots(m: MemberState) {
  const slots = passiveSlots(m.level);
  const cur = activePassives(m);
  for (const p of knownPassives(m)) if (cur.length < slots && !cur.includes(p)) cur.push(p);
  m.passives = cur;
}

/** Adds JP to the worn crest; returns the skills (and the passive, once mastered) learned. */
export function gainJp(m: MemberState, jp: number): string[] {
  const c = m.crest ? CRESTS[m.crest] : undefined;
  if (!c || jp <= 0) return [];
  const before = jpOf(m, c.id);
  const after = Math.min(c.masterJp, before + jp);
  (m.jp ??= {})[c.id] = after;
  const learned = c.skills.filter(([, need]) => before < need && after >= need).map(([id]) => SKILLS[id].name);
  if (before < c.masterJp && after >= c.masterJp) {
    learned.push(`${PASSIVES[c.passive].name} (passive)`);
    fillPassiveSlots(m);
  }
  return learned;
}

/** Adds XP; returns the levels gained and skills learned. */
export function gainXp(m: MemberState, xp: number): { levels: number; learned: string[] } {
  const before = skillsOf(m).length;
  let levels = 0;
  m.xp += xp;
  while (m.level < MAX_LEVEL && m.xp >= xpToNext(m.level)) {
    m.xp -= xpToNext(m.level);
    const old = statsOf(m);
    m.level++;
    levels++;
    const s = statsOf(m);
    m.hp += s.hp - old.hp;
    m.sp += s.sp - old.sp;
  }
  const learned = skillsOf(m).slice(before).map((k) => k.name);
  if (levels > 0) {
    // passives learned at these levels
    for (const [p, lv] of HEROES[m.id].passives) if (lv > m.level - levels && lv <= m.level) learned.push(`${PASSIVES[p].name} (passive)`);
    fillPassiveSlots(m);
  }
  return { levels, learned };
}

export const formatTime = (sec: number) => {
  const h = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60);
  return `${h}:${String(mm).padStart(2, '0')}`;
};
