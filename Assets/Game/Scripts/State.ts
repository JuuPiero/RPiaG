// The saved state of a Cloudvale game (party, inventory, flags, quests, position) + derived stats and the
// save slots (PlayerPrefs, JSON).
import { PlayerPrefs } from '@pia/core';
import { HEROES, ITEMS, MAX_LEVEL, SKILLS, type StatKey, type Stats, xpToNext } from './Data';
import type { WeatherSave } from './Sky';

export interface MemberState {
  id: string;
  level: number;
  xp: number;
  hp: number;
  sp: number;
  equip: { weapon: string; armor: string; accessory: string };
  poison: number;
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
}

export interface Settings {
  music: number;
  sfx: number;
  textSpeed: number;
  tiltShift: boolean;
  encounterRate: number;
  /** the light trail toward the tracked quest's target */
  questGuide: boolean;
  /** 'High' = sun shadows up to 60 m (2 cascades), 'Low' = 35 m (1 cascade) */
  shadows: 'High' | 'Low';
  /** enemy strength: Story (weaker foes, more EXP) / Normal / Hard (stronger foes, more gold) */
  difficulty: Difficulty;
  /** battle animation speed (1 or 2) */
  battleSpeed: number;
  /** saves into the Auto slot when entering a region, before a boss and after resting */
  autoSave: boolean;
  /** terrain grass density (0.25 - 1) */
  grass: number;
  /** rendered pixels per screen pixel (0.5 - 1), upscaled with FSR */
  renderScale: number;
  /** URP post-processing (bloom, grading) on / off */
  post: boolean;
  /** the round map in the corner of the screen */
  minimap: boolean;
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

  static newMember(id: string, level: number): MemberState {
    const h = HEROES[id];
    const m: MemberState = { id, level, xp: 0, hp: 1, sp: 1, equip: { ...h.startEquip }, poison: 0 };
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
    const lv = Math.max(1, Math.round(this.data.party.reduce((a, m) => a + m.level, 0) / this.data.party.length));
    const m = GameState.newMember(id, lv);
    m.xp = 0;
    this.data.party.push(m);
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
      difficulty: 'Normal', battleSpeed: 1, autoSave: true, grass: 1, renderScale: 1, post: true, minimap: true,
    };
    try {
      return { ...def, ...JSON.parse(PlayerPrefs.getString(`${PREFIX}settings`, '{}')) };
    } catch {
      return def;
    }
  }
  static saveSettings(s: Settings) {
    PlayerPrefs.setString(`${PREFIX}settings`, JSON.stringify(s));
    PlayerPrefs.save();
  }
}

/** Stats of a member: base + growth × (level − 1) + equipment bonuses. */
export function statsOf(m: MemberState): Stats {
  const h = HEROES[m.id];
  const s = {} as Stats;
  for (const k of Object.keys(h.base) as StatKey[]) s[k] = Math.round(h.base[k] + h.growth[k] * (m.level - 1));
  for (const id of [m.equip.weapon, m.equip.armor, m.equip.accessory]) {
    const b = id ? ITEMS[id]?.bonus : undefined;
    if (b) for (const k of Object.keys(b) as StatKey[]) s[k] += b[k] ?? 0;
  }
  return s;
}

export function skillsOf(m: MemberState) {
  return HEROES[m.id].skills.filter(([, lv]) => m.level >= lv).map(([id]) => SKILLS[id]);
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
  return { levels, learned };
}

export const formatTime = (sec: number) => {
  const h = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60);
  return `${h}:${String(mm).padStart(2, '0')}`;
};
