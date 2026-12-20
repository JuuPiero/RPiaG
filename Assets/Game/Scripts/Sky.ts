// Time of day and weather as plain data + pure logic (no engine imports, tested in Node by Tools~/sky-test.mjs).
// Data: Assets/Game/Data/Clock.json (the day's light keys) and Assets/Game/Data/Weather.json (weather states and
// per-region tables). Atmosphere.ts applies the sampled values to the scene.

export type Rgb = [number, number, number];

/** One light key of the day, at `hour` (0-24). */
export interface ClockKey {
  hour: number;
  /** sun (by day) or moon (by night) colour and intensity */
  sunColor: Rgb;
  sunIntensity: number;
  /** sky / environment light strength (RenderSettings.ambientIntensity) */
  ambient: number;
  fogColor: Rgb;
  /** grading on top of the scene's profile: exposure offset (stops), colour filter, white-balance temperature */
  exposure: number;
  filter: Rgb;
  temperature: number;
  /** 0 = lamps out, 1 = every lamp, torch and window lit */
  lamps: number;
}

export interface ClockFile {
  /** real seconds per game hour while exploring */
  secondsPerHour: number;
  /** hour of a new game */
  startHour: number;
  /** night for gameplay (shops, monsters, dialogue): from `nightFrom` to `nightTo`, across midnight */
  nightFrom: number;
  nightTo: number;
  /** hour of the morning after resting at the inn */
  wakeHour: number;
  /** sun path: azimuth (degrees, 0 = north / +z, 90 = east / +x) at noon, max elevation at noon */
  sunAzimuthNoon: number;
  sunElevationNoon: number;
  moonElevation: number;
  keys: ClockKey[];
}

export interface WeatherState {
  /** rain streaks per second around the camera (0 = dry) */
  rain: number;
  /** snowflakes per second around the camera (missing = 0) */
  snow?: number;
  /** extra darkening of the light by clouds (0-1) */
  clouds: number;
  /** fog: 0 = the region's normal distances, 1 = thick mist */
  fog: number;
  /** wind strength (leaves, sway, audio) */
  wind: number;
  /** mean seconds between lightning strikes (0 = none) */
  lightning: number;
  /** wet ground darkening (0-1) */
  wet: number;
  /** battle damage multipliers by damage type while this weather holds */
  damage?: Partial<Record<string, number>>;
  /** line shown on the HUD */
  label: string;
}

export interface WeatherRegion {
  /** [state, weight] */
  table: [string, number][];
  /** game hours a state holds before the next roll: [min, max] */
  hold: [number, number];
}

export interface WeatherFile {
  /** real seconds a change of weather takes */
  blendSeconds: number;
  states: Record<string, WeatherState>;
  /** region number (World.region) → table; "default" for the rest */
  regions: Record<string, WeatherRegion>;
}

// ---------------------------------------------------------------- clock

/** Wraps an hour into [0, 24). */
export const wrapHour = (h: number) => ((h % 24) + 24) % 24;

export function isNight(c: ClockFile, hour: number): boolean {
  const h = wrapHour(hour);
  return c.nightFrom > c.nightTo ? h >= c.nightFrom || h < c.nightTo : h >= c.nightFrom && h < c.nightTo;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** The light of the day at `hour`: keys blended smoothly (smoothstep between neighbours, wrapping at midnight). */
export function sampleClock(c: ClockFile, hour: number): ClockKey {
  const h = wrapHour(hour);
  const keys = c.keys;
  let i = keys.length - 1;
  for (let k = 0; k < keys.length; k++) if (keys[k].hour <= h) i = k;
  const a = keys[i], b = keys[(i + 1) % keys.length];
  let span = b.hour - a.hour;
  if (span <= 0) span += 24;
  let d = h - a.hour;
  if (d < 0) d += 24;
  const t0 = Math.min(1, Math.max(0, d / span));
  const t = t0 * t0 * (3 - 2 * t0);
  return {
    hour: h,
    sunColor: lerp3(a.sunColor, b.sunColor, t),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    ambient: lerp(a.ambient, b.ambient, t),
    fogColor: lerp3(a.fogColor, b.fogColor, t),
    exposure: lerp(a.exposure, b.exposure, t),
    filter: lerp3(a.filter, b.filter, t),
    temperature: lerp(a.temperature, b.temperature, t),
    lamps: lerp(a.lamps, b.lamps, t),
  };
}

/**
 * Direction the light comes FROM (unit vector, y up) at `hour`: the sun crosses the sky from east (nightTo) to
 * west (nightFrom); at night the moon takes the same arc, lower. `moon` tells which one it is.
 */
export function lightDirection(c: ClockFile, hour: number): { x: number; y: number; z: number; moon: boolean } {
  const h = wrapHour(hour);
  const moon = isNight(c, h);
  const day = wrapHour(c.nightFrom - c.nightTo);
  // 0 at rise, 0.5 at the top, 1 at set
  const f = moon ? wrapHour(h - c.nightFrom) / (24 - day) : wrapHour(h - c.nightTo) / day;
  const peak = moon ? c.moonElevation : c.sunElevationNoon;
  // stays a little above the horizon so shadows never become endless
  const elev = Math.max(12, Math.sin(f * Math.PI) * peak) * (Math.PI / 180);
  const az = (c.sunAzimuthNoon + (f - 0.5) * 150) * (Math.PI / 180);
  return { x: Math.sin(az) * Math.cos(elev), y: Math.sin(elev), z: Math.cos(az) * Math.cos(elev), moon };
}

/** "6:05 AM" */
export function formatClock(hour: number): string {
  const h = wrapHour(hour);
  let hh = Math.floor(h);
  let mm = Math.floor((h - hh) * 60 + 1e-6);
  if (mm >= 60) {
    mm = 0;
    hh = (hh + 1) % 24;
  }
  const ampm = hh < 12 ? 'AM' : 'PM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
}

/** Game hours to add to reach `target` o'clock (always forward, 0 < result ≤ 24). */
export function hoursUntil(from: number, target: number): number {
  const d = wrapHour(target - from);
  return d === 0 ? 24 : d;
}

// ---------------------------------------------------------------- weather

/** What is saved: the state now, the one it blends towards, the blend and when the next roll happens. */
export interface WeatherSave {
  from: string;
  to: string;
  /** 0 = all `from`, 1 = all `to` */
  t: number;
  /** game hours left before the next roll */
  hold: number;
  seed: number;
}

/** Small deterministic random (mulberry32) so weather rolls replay the same from a save. */
export function nextRandom(seed: number): [number, number] {
  let s = (seed + 0x6d2b79f5) | 0;
  let r = Math.imul(s ^ (s >>> 15), 1 | s);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  return [((r ^ (r >>> 14)) >>> 0) / 4294967296, s];
}

export class WeatherSim {
  from: string;
  to: string;
  t: number;
  hold: number;
  seed: number;
  /** season multipliers of the table weights (Calendar.json `weather`; a state at 0 never comes) */
  weights: Record<string, number> | null = null;

  constructor(private file: WeatherFile, save?: Partial<WeatherSave>) {
    this.from = save?.from && file.states[save.from] ? save.from : 'clear';
    this.to = save?.to && file.states[save.to] ? save.to : this.from;
    this.t = typeof save?.t === 'number' ? Math.min(1, Math.max(0, save.t)) : 1;
    this.hold = typeof save?.hold === 'number' ? save.hold : 2;
    this.seed = typeof save?.seed === 'number' ? save.seed | 0 : 12345;
  }

  /** The table of a region (or the default one). */
  region(r: number | string): WeatherRegion {
    return this.file.regions[String(r)] ?? this.file.regions.default;
  }

  private random(): number {
    const [v, s] = nextRandom(this.seed);
    this.seed = s;
    return v;
  }

  /** Picks the next state from a region's table (weighted). */
  roll(r: number | string): string {
    const table = this.region(r).table.filter(([s]) => this.file.states[s]).map(([s, w]): [string, number] => [s, w * this.weightOf(s)]).filter(([, w]) => w > 0);
    const total = table.reduce((n, [, w]) => n + w, 0);
    let x = this.random() * total;
    for (const [s, w] of table) {
      x -= w;
      if (x <= 0) return s;
    }
    return table[table.length - 1]?.[0] ?? 'clear';
  }

  private weightOf(s: string) {
    return this.weights?.[s] ?? 1;
  }

  /** Starts blending towards `state` (`instant` = no blend, e.g. after loading or a cutscene). */
  set(state: string, instant = false) {
    if (!this.file.states[state]) return;
    if (instant) {
      this.from = this.to = state;
      this.t = 1;
      return;
    }
    if (state === this.to) return;
    // a new change while blending starts from what is visible now (the nearer state)
    this.from = this.t < 0.5 ? this.from : this.to;
    this.to = state;
    this.t = this.from === state ? 1 : 0;
  }

  /**
   * Advances by `realSeconds` (blend) and `gameHours` (holds); rolls a new state for region `r` when the hold
   * runs out. A region whose table doesn't list the current state changes at once (blended).
   */
  step(realSeconds: number, gameHours: number, r: number | string) {
    if (this.t < 1) this.t = Math.min(1, this.t + realSeconds / Math.max(0.001, this.file.blendSeconds));
    const reg = this.region(r);
    const allowed = reg.table.some(([s, w]) => s === this.to && w * this.weightOf(s) > 0);
    this.hold -= gameHours;
    if (this.hold <= 0 || !allowed) {
      this.set(this.roll(r));
      this.hold = reg.hold[0] + this.random() * (reg.hold[1] - reg.hold[0]);
    }
  }

  /** The blended weather now. */
  mix(): WeatherState {
    const a = this.file.states[this.from], b = this.file.states[this.to];
    const t = this.t * this.t * (3 - 2 * this.t);
    const damage: Record<string, number> = {};
    for (const k of new Set([...Object.keys(a.damage ?? {}), ...Object.keys(b.damage ?? {})])) {
      damage[k] = lerp(a.damage?.[k] ?? 1, b.damage?.[k] ?? 1, t);
    }
    return {
      rain: lerp(a.rain, b.rain, t),
      snow: lerp(a.snow ?? 0, b.snow ?? 0, t),
      clouds: lerp(a.clouds, b.clouds, t),
      fog: lerp(a.fog, b.fog, t),
      wind: lerp(a.wind, b.wind, t),
      lightning: t < 0.5 ? a.lightning : b.lightning,
      wet: lerp(a.wet, b.wet, t),
      damage,
      label: t < 0.5 ? a.label : b.label,
    };
  }

  /** The state that rules gameplay (the one being blended towards once past half way). */
  get current(): string {
    return this.t < 0.5 ? this.from : this.to;
  }

  /** Back to a saved weather (or clear when there is none). */
  restore(save?: Partial<WeatherSave>) {
    const o = new WeatherSim(this.file, save);
    this.from = o.from;
    this.to = o.to;
    this.t = o.t;
    this.hold = o.hold;
    this.seed = o.seed;
  }

  save(): WeatherSave {
    return { from: this.from, to: this.to, t: this.t, hold: this.hold, seed: this.seed };
  }
}
