// Applies the season (Life.seasonLook, Data/Calendar.json) and wet ground (rain) to the world:
// - terrain layers: grass / ground tints by season; every layer darker and glossier while wet;
// - grass blades (terrain detail prototypes): healthy / dry colours by season, changed in small steps only
//   (each change rebuilds the grass patches);
// - foliage materials (_Color by season);
// - the global `_Wetness` read by the Painted / Thatch / Foliage shaders (darker, sky sheen, puddles);
// - snow cover (`_Snow`, same shaders: snow on faces turned up, on roofs and tree tops; terrain and grass turn pale):
//   builds up while it snows, melts over a day and a half in winter and a few hours in other seasons.
import { Color, GameObject, type Material, Shader, Terrain, type TerrainLayer } from '@pia/core';
import type { Rgb } from './Life';

type LayerKind = 'grass' | 'ground' | 'stone' | 'fixed';

interface LayerRt { layer: TerrainLayer; kind: LayerKind; tint: Rgb; tintMin: Rgb; smooth: number }
interface FoliageRt { mat: Material; color: number[] }
interface DetailRt { healthy: Rgb; dry: Rgb }

// the pass's own layers (snow, ice, frost rock) and the Undercroft's crypt rock keep their look all year
const kindOf = (name: string): LayerKind => (/snow|ice|frost|crypt/i.test(name) ? 'fixed' : /grass|meadow|moss/i.test(name) ? 'grass' : /cliff|cobble|rock|stone|path/i.test(name) ? 'stone' : 'ground');
/** grass colour steps (a change rebuilds the grass patches) */
const GRASS_STEP = 0.035;
/** snow albedo (sRGB) the terrain layers blend to through Diffuse Remap Min / Max */
const SNOW: Rgb = [0.93, 0.95, 1];

export class Seasons {
  /** 0 = dry, 1 = soaked (follows the weather's `wet`: soaks in quickly, dries over a few game hours) */
  wetness = 0;
  /** 0 = none, 1 = deep snow */
  snowCover = 0;
  /** the area's own snow (Frostpeak Pass: 1), used instead of snowCover while set */
  forceSnow: number | null = null;
  private lastSnow = -1;
  /** the player's grass density setting (snow thins the grass below it) */
  private grassBase = 1;
  private densityApplied = -1;
  private layers: LayerRt[] = [];
  private foliage: FoliageRt[] = [];
  private details: DetailRt[] = [];
  private detailsOf = new Map<object, DetailRt[]>();
  private grassApplied: Rgb = [-1, -1, -1];
  private lastWet = -1;
  private lastLook = '';

  constructor(foliageMaterials: Material[]) {
    this.grassBase = Terrain.activeTerrain?.detailObjectDensity ?? 1;
    // every terrain's layers (areas share some of them), once each
    for (const t of GameObject.findObjectsByType(Terrain, true)) {
      for (const l of t.terrainData?.terrainLayers ?? []) {
        if (!l || this.layers.some((x) => x.layer === l)) continue;
        const c = l.diffuseRemapMax, m = l.diffuseRemapMin;
        this.layers.push({ layer: l, kind: kindOf(l.name ?? ''), tint: [c.r, c.g, c.b], tintMin: [m.r, m.g, m.b], smooth: l.smoothness });
      }
    }
    // grass colours as authored, per terrain (before any season touches them)
    for (const t of GameObject.findObjectsByType(Terrain, true)) {
      const d = t.terrainData;
      if (!d || this.detailsOf.has(d)) continue;
      this.detailsOf.set(d, d.detailPrototypes.map((p) => ({ healthy: [p.healthyColor.r, p.healthyColor.g, p.healthyColor.b] as Rgb, dry: [p.dryColor.r, p.dryColor.g, p.dryColor.b] as Rgb })));
    }
    this.retarget();
    for (const m of foliageMaterials) {
      if (!m) continue;
      const c = m.getColor('_Color');
      this.foliage.push({ mat: m, color: c ? [c.r, c.g, c.b, c.a] : [1, 1, 1, 1] });
    }
  }

  /** The party changed areas: the active terrain's grass is the one to colour / thin now. */
  retarget() {
    const d = Terrain.activeTerrain?.terrainData;
    this.details = (d && this.detailsOf.get(d)) ?? [];
    this.grassApplied = [-1, -1, -1];
    this.densityApplied = -1;
    this.lastLook = '';
  }

  /** the player's grass density (settings); snow cover thins it further */
  setGrassDensity(v: number) {
    this.grassBase = v;
    this.densityApplied = -1;
    this.applyDensity(this.lastSnow < 0 ? 0 : this.lastSnow);
  }

  private applyDensity(sn: number) {
    // quarter steps: each change rebuilds the grass patches
    const d = this.grassBase * (1 - 0.8 * (Math.round(sn * 4) / 4));
    if (d === this.densityApplied) return;
    this.densityApplied = d;
    const t = Terrain.activeTerrain;
    if (t) t.detailObjectDensity = d;
  }

  /**
   * `look` = season colours, `wetTarget` = the weather's wet value now, `hours` = game hours that passed,
   * `dt` = real seconds.
   */
  update(look: { grass: Rgb; foliage: Rgb; ground: Rgb }, wetTarget: number, hours: number, dt: number, snowing = false, winter = false) {
    if (this.forceSnow === null) {
      if (snowing) this.snowCover = Math.min(1, this.snowCover + dt / 40);
      else this.snowCover = Math.max(0, this.snowCover - hours / (winter ? 36 : 4));
    }
    const sn = Math.round((this.forceSnow ?? this.snowCover) * 50) / 50;
    // soak in over ~20 s of rain, dry out over ~3 game hours
    if (wetTarget > this.wetness) this.wetness = Math.min(wetTarget, this.wetness + dt / 20);
    else this.wetness = Math.max(wetTarget, this.wetness - hours / 3);
    const w = Math.round(this.wetness * 50) / 50;
    const key = `${look.grass.map((v) => v.toFixed(3))}|${look.foliage.map((v) => v.toFixed(3))}|${look.ground.map((v) => v.toFixed(3))}`;
    if (w === this.lastWet && key === this.lastLook && sn === this.lastSnow) return;
    const lookChanged = key !== this.lastLook || sn !== this.lastSnow;
    this.lastWet = w;
    this.lastLook = key;
    this.lastSnow = sn;
    Shader.setGlobalFloat('_Wetness', w);
    Shader.setGlobalFloat('_Snow', sn);
    // snow cover turns the season's tints pale (multipliers: they lift red / blue over the green textures)
    const pale = (t: Rgb, to: Rgb, k: number): Rgb => [t[0] + (to[0] - t[0]) * k, t[1] + (to[1] - t[1]) * k, t[2] + (to[2] - t[2]) * k];
    look = { grass: pale(look.grass, [1.6, 1.25, 1.85], sn * 0.85), foliage: pale(look.foliage, [1.05, 1.08, 1.15], sn * 0.5), ground: pale(look.ground, [1.4, 1.38, 1.5], sn * 0.85) };
    this.applyDensity(sn);
    for (const l of this.layers) {
      if (l.kind === 'fixed') continue;
      const t = l.kind === 'grass' ? look.grass : l.kind === 'ground' ? look.ground : ([1, 1, 1] as Rgb);
      const dark = 1 - (l.kind === 'stone' ? 0.3 : 0.24) * w;
      // snow: albedo = texture × (max − min) + min, both moved towards the snow colour (paths and cliffs keep more texture)
      const k = sn * (l.kind === 'stone' ? 0.6 : 0.92);
      const mx = (i: number) => (l.tint[i] * t[i] + (SNOW[i] * 1.04 - l.tint[i] * t[i]) * k) * dark;
      const mn = (i: number) => (l.tintMin[i] + (SNOW[i] * 0.8 - l.tintMin[i]) * k) * dark;
      l.layer.diffuseRemapMin = new Color(mn(0), mn(1), mn(2), 0);
      l.layer.diffuseRemapMax = new Color(mx(0), mx(1), mx(2), 1);
      l.layer.smoothness = Math.min(0.9, l.smooth + (l.kind === 'stone' ? 0.6 : 0.42) * w);
    }
    if (!lookChanged) return;
    for (const f of this.foliage) f.mat.setColor('_Color', new Color(f.color[0] * look.foliage[0], f.color[1] * look.foliage[1], f.color[2] * look.foliage[2], f.color[3]));
    const g = look.grass;
    if (Math.max(Math.abs(g[0] - this.grassApplied[0]), Math.abs(g[1] - this.grassApplied[1]), Math.abs(g[2] - this.grassApplied[2])) >= GRASS_STEP) {
      this.grassApplied = [g[0], g[1], g[2]];
      const protos = Terrain.activeTerrain?.terrainData?.detailPrototypes ?? [];
      protos.forEach((p, i) => {
        const b = this.details[i];
        if (!b) return;
        p.healthyColor = new Color(b.healthy[0] * g[0], b.healthy[1] * g[1], b.healthy[2] * g[2], 1);
        p.dryColor = new Color(b.dry[0] * g[0], b.dry[1] * g[1], b.dry[2] * g[2], 1);
      });
    }
  }
}
