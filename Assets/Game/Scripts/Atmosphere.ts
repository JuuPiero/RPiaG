// Applies the time of day and the weather (Sky.ts, data in Data/Clock.json + Data/Weather.json) to the scene:
// sun / moon direction, colour and strength, sky light, fog, a runtime grading Volume over the scene's profile,
// lamps (point lights on lantern posts, by the cottages and the torches) that light up at dusk, rain + splashes
// around the party, lightning flashes with thunder, and the nature ambience (birds / crickets / owls, rain, wind).
import { Color, GameObject, Light, ParticleSystem, Quaternion, RenderSettings, ScriptableObject, Time, Transform, Vector3 } from '@pia/core';
import { Volume, VolumeProfile } from 'com.pia.urp';
import { Sfx } from './Audio';
import { type ClockFile, type ClockKey, type WeatherFile, type WeatherState, WeatherSim, formatClock, isNight, lightDirection, sampleClock, wrapHour } from './Sky';

/** Region fog mood by day: colour, start, end. */
export type Mood = [number[], number, number];

interface Lamp { light: Light; base: number }

const NOON_FOG: [number, number, number] = [0.86, 0.86, 0.82];
const HOUSES = /^(Elder's House|The Golden Goose Inn|General Store|Smithy|Cottage|Small Cottage|Alden's Cottage|Barn)$/;

export class Atmosphere {
  hour: number;
  readonly weather: WeatherSim;
  key: ClockKey;
  sky: WeatherState;
  private sun: Light | null;
  private lamps: Lamp[] = [];
  private grading: VolumeProfile | null = null;
  private baseExposure = 0;
  private baseTemperature = 0;
  private baseSaturation = 0;
  private carried: Light | null = null;
  private mood: Mood = [[0.86, 0.84, 0.78, 1], 70, 420];
  private rain: ParticleSystem | null = null;
  private splash: ParticleSystem | null = null;
  private rainRoot: GameObject | null = null;
  private snow: ParticleSystem | null = null;
  private snowRoot: GameObject | null = null;
  private flash = 0;
  private flashT = 0;
  private nextStrike = 0;
  private follow: Transform | null = null;
  private _dir = new Vector3();
  private _fog = new Color(0, 0, 0, 1);
  private _sunColor = new Color(1, 1, 1, 1);
  private _filter = new Color(1, 1, 1, 1);
  /** true while a menu / battle / cutscene holds the clock */
  paused = false;
  /** quieter ambience (battles, menus) */
  quiet = false;

  constructor(private clock: ClockFile, weatherFile: WeatherFile, hour: number, weatherSave?: unknown) {
    this.hour = wrapHour(hour);
    this.weather = new WeatherSim(weatherFile, weatherSave as never);
    this.key = sampleClock(clock, this.hour);
    this.sky = this.weather.mix();
    this.sun = GameObject.find('Sun')?.getComponent(Light) ?? null;
    this.collectLamps();
    this.makeGrading();
    const fx = GameObject.find('FX');
    for (const t of fx?.transform.children ?? []) {
      if (t.gameObject.name === 'Weather rain') {
        this.rainRoot = t.gameObject;
        this.rain = t.find('Streaks')?.getComponent(ParticleSystem) ?? null;
        this.splash = t.find('Splashes')?.getComponent(ParticleSystem) ?? null;
      } else if (t.gameObject.name === 'Weather snow') {
        this.snowRoot = t.gameObject;
        this.snow = t.find('Flakes')?.getComponent(ParticleSystem) ?? null;
      }
    }
    this.nextStrike = Time.unscaledTime + 6;
  }

  get night(): boolean {
    return isNight(this.clock, this.hour);
  }

  get clockText(): string {
    return formatClock(this.hour);
  }

  setFollow(t: Transform | null) {
    // the hero carries a small lantern: lit with the village lamps
    if (t && !this.carried) {
      const go = new GameObject('Hand Lantern');
      go.transform.setParent(t, false);
      go.transform.setLocalPosition(0.3, 1.6, 0.6);
      const l = go.addComponent(Light);
      l.type = 'Point';
      l.color = new Color(1, 0.74, 0.45, 1);
      l.intensity = 0;
      l.range = 7;
      l.shadows = 'No Shadows';
      this.carried = l;
      this.lamps.push({ light: l, base: 1.7 });
    }
    this.follow = t;
  }

  setMood(m: Mood) {
    this.mood = m;
  }

  /** Jumps the clock (inn, loading); the light follows at once. */
  setHour(h: number) {
    this.hour = wrapHour(h);
  }

  // ---------------------------------------------------------------- setup
  private collectLamps() {
    // point lights already in the scene (torches, braziers): brighter at night
    for (const l of GameObject.findObjectsByType(Light, true)) {
      if (l.type !== 'Point') continue;
      const name = l.gameObject.name;
      if (name === 'Torch Light' || name === 'Brazier Light') this.lamps.push({ light: l, base: -l.intensity });
    }
    const add = (parent: Transform, y: number, color: number[], intensity: number, range: number, dz = 0) => {
      const go = new GameObject('Night Lamp');
      go.transform.setParent(parent, false);
      go.transform.setLocalPosition(0, y, dz);
      const l = go.addComponent(Light);
      l.type = 'Point';
      l.color = new Color(color[0], color[1], color[2], 1);
      l.intensity = 0;
      l.range = range;
      l.shadows = 'No Shadows';
      this.lamps.push({ light: l, base: intensity });
    };
    const village = GameObject.find('Village');
    const meadow = GameObject.find('Meadow');
    for (const g of [village, meadow]) {
      for (const t of g?.transform.children ?? []) {
        const n = t.gameObject.name;
        if (n === 'Lantern Post') add(t, 2.7, [1, 0.72, 0.4], 2.4, 9);
        else if (HOUSES.test(n)) add(t, 1.6, [1, 0.66, 0.36], 2.6, 10, 2.6);
      }
    }
  }

  private makeGrading() {
    const base = GameObject.find('Global Volume')?.getComponent(Volume)?.profile ?? null;
    this.baseExposure = base?.colorAdjustments.added ? base.colorAdjustments.postExposure : 0;
    this.baseTemperature = base?.whiteBalance.added ? base.whiteBalance.temperature : 0;
    this.baseSaturation = base?.colorAdjustments.added ? base.colorAdjustments.saturation : 0;
    const p = ScriptableObject.createInstance(VolumeProfile);
    const ca = p.add('colorAdjustments');
    ca.overrides = ['postExposure', 'colorFilter', 'saturation'];
    const wb = p.add('whiteBalance');
    wb.overrides = ['temperature'];
    const go = new GameObject('Time of Day Volume');
    const v = go.addComponent(Volume);
    v.priority = 10;
    v.profile = p;
    this.grading = p;
  }

  // ---------------------------------------------------------------- per frame
  /** `dt` real seconds; the clock moves only while not paused. Returns the game hours that passed. */
  update(dt: number, region: number): number {
    const hours = this.paused ? 0 : dt / this.clock.secondsPerHour;
    this.hour = wrapHour(this.hour + hours);
    this.weather.step(dt, hours, region);
    const k = (this.key = sampleClock(this.clock, this.hour));
    const w = (this.sky = this.weather.mix());
    this.lightning(dt, w);

    // sun / moon
    const d = lightDirection(this.clock, this.hour);
    if (this.sun) {
      this._dir.set(-d.x, -d.y, -d.z);
      this.sun.transform.rotation = Quaternion.lookRotation(this._dir);
      const dim = 1 - w.clouds * 0.95;
      this._sunColor.r = k.sunColor[0];
      this._sunColor.g = k.sunColor[1];
      this._sunColor.b = k.sunColor[2];
      this.sun.color = this._sunColor;
      this.sun.intensity = k.sunIntensity * dim + this.flash * 2.5;
      this.sun.shadowStrength = 0.78 * (1 - w.clouds * 0.85);
    }
    RenderSettings.ambientIntensity = k.ambient * (1 - w.clouds * 0.3) + this.flash * 1.2;

    // fog: the region's mood tinted by the hour, greyed and pulled in by clouds / mist / rain
    const m = this.mood;
    const grey = 0.5 + 0.25 * k.ambient;
    const thick = Math.min(1, w.fog + w.rain / 1500);
    for (let i = 0; i < 3; i++) {
      const tinted = (m[0][i] * k.fogColor[i]) / NOON_FOG[i];
      const c = tinted + (grey * k.fogColor[i] / NOON_FOG[i] * 0.9 - tinted) * Math.min(1, w.clouds + w.fog * 0.6);
      if (i === 0) this._fog.r = c;
      else if (i === 1) this._fog.g = c;
      else this._fog.b = c;
    }
    RenderSettings.fogColor = this._fog;
    RenderSettings.fogStartDistance = m[1] + (6 - m[1]) * thick;
    RenderSettings.fogEndDistance = m[2] + (60 - m[2]) * thick;

    // grading over the scene's profile
    const g = this.grading;
    if (g) {
      g.colorAdjustments.postExposure = this.baseExposure + k.exposure - w.clouds * 0.45 + this.flash * 1.5;
      // overcast light is flat and grey
      g.colorAdjustments.saturation = this.baseSaturation - w.clouds * 34;
      const cool = w.clouds * 0.14;
      this._filter.r = k.filter[0] * (1 - cool);
      this._filter.g = k.filter[1] * (1 - cool * 0.7);
      this._filter.b = k.filter[2];
      g.colorAdjustments.colorFilter = this._filter;
      g.whiteBalance.temperature = this.baseTemperature + k.temperature - w.clouds * 10;
    }

    // lamps: on at dusk, brighter in bad weather
    const lit = Math.min(1, k.lamps + w.clouds * 0.35);
    for (const l of this.lamps) {
      if (l.base < 0) l.light.intensity = -l.base * (0.75 + 0.6 * lit);
      else l.light.intensity = l.base * lit;
    }

    // rain around the party
    const rainOn = w.rain > 1;
    if (this.rainRoot && this.rainRoot.activeSelf !== rainOn) this.rainRoot.setActive(rainOn);
    if (rainOn && this.rainRoot) {
      if (this.follow) this.rainRoot.transform.position = this.follow.position;
      if (this.rain) this.rain.emission.rateOverTime.constantMax = w.rain;
      if (this.splash) this.splash.emission.rateOverTime.constantMax = w.rain * 0.22;
    }
    // snow around the party (winter)
    const snowOn = (w.snow ?? 0) > 1;
    if (this.snowRoot && this.snowRoot.activeSelf !== snowOn) this.snowRoot.setActive(snowOn);
    if (snowOn && this.snowRoot) {
      if (this.follow) this.snowRoot.transform.position = this.follow.position;
      if (this.snow) this.snow.emission.rateOverTime.constantMax = w.snow ?? 0;
    }
    Sfx.ambience(Math.min(1, w.rain / 900), w.wind, this.night, this.quiet);
    return hours;
  }

  private lightning(dt: number, w: WeatherState) {
    const now = Time.unscaledTime;
    if (this.flashT > 0) {
      this.flashT -= dt;
      // two quick pulses
      const t = 0.45 - this.flashT;
      this.flash = t < 0.08 ? 1 : t < 0.16 ? 0.15 : t < 0.24 ? 0.7 : Math.max(0, 0.7 * (1 - (t - 0.24) / 0.2));
      if (this.flashT <= 0) this.flash = 0;
    }
    if (w.lightning <= 0) {
      this.nextStrike = Math.max(this.nextStrike, now + 4);
      return;
    }
    if (now >= this.nextStrike) {
      this.nextStrike = now + w.lightning * (0.5 + Math.random());
      this.flashT = 0.45;
      Sfx.thunder(Math.random());
    }
  }
}
