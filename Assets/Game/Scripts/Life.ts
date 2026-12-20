// The living world as plain data + pure logic (no engine imports, tested in Node by Tools~/life-test.mjs):
// the calendar (days, seasons, the Lantern Festival), villagers' daily schedules, fishing, Gorm's forge and Bram's
// meals. Data: Assets/Game/Data/Calendar.json, Schedules.json and the FISH / MEALS / FORGE_* tables of Data.ts.
import { FISH, FORGE_LEVELS, ITEMS, MAX_FORGE, MEALS, type FishDef, type FishSpot, type MealDef, type StatKey, type Stats } from './Data';

export type Rgb = [number, number, number];

// ---------------------------------------------------------------- calendar

export interface SeasonDef {
  id: string;
  name: string;
  /** tint of the grass terrain layers and grass blades */
  grass: Rgb;
  /** tint of the foliage materials (trees, bushes) */
  foliage: Rgb;
  /** tint of the dirt / forest floor layers */
  ground: Rgb;
  /** weather weight multipliers (Weather.json state ids; missing = 1) */
  weather: Record<string, number>;
}

export interface CalendarFile {
  daysPerSeason: number;
  /** the first day of a new game: season index, day of the season (1-based) */
  start: [number, number];
  seasons: SeasonDef[];
  /** the last fraction of a season over which its colours turn into the next one's */
  blend: number;
  festival: { name: string; season: string; day: number; from: number; to: number };
}

export interface DateInfo {
  /** 1-based */
  year: number;
  /** index into seasons */
  season: number;
  /** 1-based day of the season */
  day: number;
  id: string;
  name: string;
}

/** The date of `dayIndex` (days since the start of a new game). */
export function dateOf(cal: CalendarFile, dayIndex: number): DateInfo {
  const n = cal.daysPerSeason, s = cal.seasons.length;
  const abs = Math.max(0, Math.floor(dayIndex)) + cal.start[0] * n + (cal.start[1] - 1);
  const season = Math.floor(abs / n) % s;
  return { year: Math.floor(abs / (n * s)) + 1, season, day: (abs % n) + 1, id: cal.seasons[season].id, name: cal.seasons[season].name };
}

export function formatDate(d: DateInfo): string {
  return `${d.name} ${d.day}, Year ${d.year}`;
}

/** Is the festival day (any hour). */
export function festivalDay(cal: CalendarFile, dayIndex: number): boolean {
  const d = dateOf(cal, dayIndex);
  return d.id === cal.festival.season && d.day === cal.festival.day;
}

/** Is the festival on now (its day, between its hours). */
export function festivalNow(cal: CalendarFile, dayIndex: number, hour: number): boolean {
  return festivalDay(cal, dayIndex) && hour >= cal.festival.from && hour < cal.festival.to;
}

/** Days until the next festival day (0 = today). */
export function daysToFestival(cal: CalendarFile, dayIndex: number): number {
  for (let k = 0; k <= cal.daysPerSeason * cal.seasons.length; k++) if (festivalDay(cal, dayIndex + k)) return k;
  return -1;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Season colours now: a season keeps its look, then turns into the next one's over its last `blend` part. */
export function seasonLook(cal: CalendarFile, dayIndex: number, hour: number): { grass: Rgb; foliage: Rgb; ground: Rgb } {
  const d = dateOf(cal, dayIndex);
  const a = cal.seasons[d.season], b = cal.seasons[(d.season + 1) % cal.seasons.length];
  const p = (d.day - 1 + Math.min(24, Math.max(0, hour)) / 24) / cal.daysPerSeason;
  const k = Math.max(0, (p - (1 - cal.blend)) / cal.blend);
  const t = k * k * (3 - 2 * k);
  return { grass: mix3(a.grass, b.grass, t), foliage: mix3(a.foliage, b.foliage, t), ground: mix3(a.ground, b.ground, t) };
}

// ---------------------------------------------------------------- schedules

export interface ScheduleEntry {
  /** hour this entry starts (0-24); the entry with the latest `from` ≤ the hour rules (wrapping midnight) */
  from: number;
  /** spot id (Schedules.json spots) */
  at: string;
  /** indoors: the villager walks to the spot (a door) and goes inside */
  hidden?: boolean;
  /** where to go instead while it rains (a `*_door` spot = goes inside there) */
  rain?: string;
  wander?: number;
  face?: string;
}
export interface SchedulesFile {
  /** spot id → world [x, z] (same space as Places.json) */
  spots: Record<string, [number, number]>;
  npcs: Record<string, { entries: ScheduleEntry[]; festival?: string }>;
}
export interface Placement { spot: string; x: number; z: number; hidden: boolean; wander: number; face?: string }

/** Where a villager should be at `hour` (null = no schedule: the villager keeps its own place). */
export function placementOf(file: SchedulesFile, npcId: string, hour: number, wet: boolean, festival: boolean): Placement | null {
  const s = file.npcs[npcId];
  if (!s?.entries.length) return null;
  if (festival && s.festival && file.spots[s.festival]) {
    const [x, z] = file.spots[s.festival];
    return { spot: s.festival, x, z, hidden: false, wander: 1.5 };
  }
  const sorted = [...s.entries].sort((a, b) => a.from - b.from);
  let e = sorted[sorted.length - 1];
  for (const c of sorted) if (c.from <= hour) e = c;
  let spot = e.at, hidden = !!e.hidden;
  if (wet && e.rain) (spot = e.rain), (hidden = e.rain.endsWith('_door'));
  const p = file.spots[spot];
  if (!p) return null;
  return { spot, x: p[0], z: p[1], hidden, wander: hidden ? 0 : e.wander ?? 0, face: e.face };
}

// ---------------------------------------------------------------- fishing

const inHours = (h: number, r: [number, number]) => (r[0] <= r[1] ? h >= r[0] && h < r[1] : h >= r[0] || h < r[1]);

/** Fish that may bite at a spot now, with their weights. */
export function fishCandidates(spot: FishSpot, hour: number, weather: string, season: string): { fish: FishDef; weight: number }[] {
  const out: { fish: FishDef; weight: number }[] = [];
  for (const f of Object.values(FISH)) {
    if (!f.spots.includes(spot)) continue;
    if (f.hours && !inHours(hour, f.hours)) continue;
    if (f.weather && !f.weather.includes(weather)) continue;
    if (f.seasons && !f.seasons.includes(season)) continue;
    out.push({ fish: f, weight: f.weight });
  }
  return out;
}

/** A weighted pick (`r` in [0, 1)). */
export function pickFish(c: { fish: FishDef; weight: number }[], r: number): FishDef | null {
  const total = c.reduce((n, x) => n + x.weight, 0);
  let x = r * total;
  for (const k of c) {
    x -= k.weight;
    if (x < 0) return k.fish;
  }
  return c[c.length - 1]?.fish ?? null;
}

/**
 * The reeling game of a fish: a marker sweeps a bar back and forth, Confirm while it is inside the catch zone.
 * zone = width as a fraction of the bar, speed = sweeps per second, hits = good presses needed, misses = allowed.
 */
export function reelOf(difficulty: number): { zone: number; speed: number; hits: number; misses: number; bite: number } {
  const d = Math.min(5, Math.max(1, difficulty));
  return { zone: 0.34 - d * 0.045, speed: 0.55 + d * 0.17, hits: d <= 2 ? 1 : d <= 4 ? 2 : 3, misses: d >= 5 ? 1 : 2, bite: 0.9 - d * 0.08 };
}

/** Length of a caught fish (cm, one decimal) from a roll in [0, 1): small ones are common. */
export function fishSize(f: FishDef, r: number): number {
  return Math.round((f.size[0] + (f.size[1] - f.size[0]) * r * r) * 10) / 10;
}

// ---------------------------------------------------------------- forge

/** The cost of forging a weapon from `level` to `level + 1` (null at the top). */
export function forgeCost(level: number) {
  return level >= 0 && level < MAX_FORGE ? FORGE_LEVELS[level] : null;
}

/** What `level` forge levels add to an item: +10 % of each positive stat per level, at least +1. */
export function forgeBonus(itemId: string, level: number): Partial<Stats> {
  const b = ITEMS[itemId]?.bonus;
  const out: Partial<Stats> = {};
  if (!b || level <= 0) return out;
  for (const k of Object.keys(b) as StatKey[]) {
    const v = b[k] ?? 0;
    if (v > 0) out[k] = Math.max(level, Math.round(v * 0.1 * level));
  }
  return out;
}

/** Item name with its forge level ("Iron Sword +2"). */
export function forgedName(itemId: string, level: number) {
  const n = ITEMS[itemId]?.name ?? itemId;
  return level > 0 ? `${n} +${level}` : n;
}

// ---------------------------------------------------------------- meals

/** Is a meal's recipe known: from the start, by flag recipe_<id>, or by having caught its fish. */
export function mealKnown(m: MealDef, flag: (name: string) => number, caught: (fish: string) => number): boolean {
  if (m.learn === 'start') return true;
  if (m.learn === 'flag') return flag(`recipe_${m.id}`) > 0;
  return caught(m.learn) > 0 || flag(`recipe_${m.id}`) > 0;
}

/** Applies a meal's stat multipliers to stats (rounded). */
export function mealStats(s: Stats, mealId: string | undefined): Stats {
  const m = mealId ? MEALS[mealId] : undefined;
  if (!m?.stats) return s;
  for (const k of Object.keys(m.stats) as StatKey[]) s[k] = Math.round(s[k] * (1 + (m.stats[k] ?? 0)));
  return s;
}
