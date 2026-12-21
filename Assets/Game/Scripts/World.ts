// The map as the game sees it: the walk / region grids written by Tools~/make-world.mjs (one per area: Cloudvale,
// Saltmere Harbour, Frostpeak Pass, the Undercroft — the current area's grid is the one in width / height / ox / oz /
// grid), ground heights (terrains + the bridge + piers), dynamic blockers (closed gates, standing NPCs) and the
// places of the story.
import { Terrain, Vector3 } from '@pia/core';

/** What footsteps sound like (World.surfaceAt, Sfx.footstep). */
export type Surface = 'grass' | 'dirt' | 'sand' | 'stone' | 'wood' | 'snow' | 'ice' | 'water';
/** Terrain layer asset name → surface. */
const SURFACE_OF: Record<string, Surface> = {
  Meadow: 'grass', LushGrass: 'grass', ForestFloor: 'grass', Path: 'dirt', Sand: 'sand', Cliff: 'stone', Cobble: 'stone',
  Snow: 'snow', SnowPath: 'snow', Ice: 'ice', FrostRock: 'stone', CryptRock: 'stone',
};

export interface AreaInfo {
  id: string;
  name: string;
  /** world x, z of the grid's corner + its size in metres */
  bounds: [number, number, number, number];
  /** water level (the map draws water below it), -1e9 = none */
  water: number;
  /** pier decks: [x0, z0, x1, z1, y] (world) */
  decks: [number, number, number, number, number][];
  /** fog colour / near / far (null = by region) */
  mood: [number[], number, number] | null;
  /** fixed snow cover (Frostpeak: 1) */
  snow: number;
  /** region number → encounter table / name key */
  regions: Record<string, string>;
}

export interface TravelDest { pos: [number, number]; facing: string; area: string; y?: number }

export interface PlacesData {
  start: [number, number];
  bridge: { x: number; z: number; halfLen: number; halfW: number; y: number; arch: number };
  places: Record<string, [number, number]>;
  areas?: AreaInfo[];
  travel?: Record<string, TravelDest>;
  areaPlaces?: Record<string, [number, number]>;
}

interface WalkFile { width: number; height: number; origin: [number, number]; rle: string }
interface AreaGrid { info: AreaInfo; width: number; height: number; ox: number; oz: number; grid: Uint8Array }

export interface Blocker { x: number; z: number; r: number; active: boolean }

export class World {
  static width = 0;
  static height = 0;
  static ox = 0;
  static oz = 0;
  static grid: Uint8Array = new Uint8Array(0);
  static places: PlacesData | null = null;
  static blockers: Blocker[] = [];
  /** every area's grid; the current one is also in width / height / ox / oz / grid */
  static areas: AreaGrid[] = [];
  static area = 'cloudvale';
  static waterLevel = 9.2;
  private static _p = new Vector3();

  private static decode(walk: WalkFile) {
    const bin = atob(walk.rle);
    const g = new Uint8Array(walk.width * walk.height);
    let k = 0;
    for (let i = 0; i < bin.length; i += 2) {
      const v = bin.charCodeAt(i), n = bin.charCodeAt(i + 1);
      g.fill(v, k, k + n);
      k += n;
    }
    return g;
  }

  /** `walk` = Cloudvale's grid, `areaWalks` = the other areas' (in Places.json "areas" order after Cloudvale). */
  static load(walk: WalkFile, places: PlacesData, areaWalks: WalkFile[] = []) {
    World.places = { ...places, places: { ...places.places, ...(places.areaPlaces ?? {}) } };
    World.blockers = [];
    const infos = places.areas ?? [{ id: 'cloudvale', name: 'Cloudvale', bounds: [walk.origin[0], walk.origin[1], walk.width, walk.height], water: 9.2, decks: [], mood: null, snow: 0, regions: {} } as AreaInfo];
    const walks = [walk, ...areaWalks];
    World.areas = [];
    infos.forEach((info, i) => {
      const w = walks[i];
      if (w) World.areas.push({ info, width: w.width, height: w.height, ox: w.origin[0], oz: w.origin[1], grid: World.decode(w) });
    });
    World.setArea('cloudvale');
  }

  /** Makes an area's grid the current one (the map, the quest guide and `cell` read it). */
  static setArea(id: string) {
    const a = World.areas.find((x) => x.info.id === id) ?? World.areas[0];
    if (!a) return;
    World.area = a.info.id;
    World.width = a.width;
    World.height = a.height;
    World.ox = a.ox;
    World.oz = a.oz;
    World.grid = a.grid;
    World.waterLevel = a.info.water;
  }

  /** The area a world position lies in (by grid bounds; Cloudvale when none). */
  static areaAt(x: number, z: number): string {
    for (const a of World.areas) if (x >= a.ox && z >= a.oz && x < a.ox + a.width && z < a.oz + a.height) return a.info.id;
    return 'cloudvale';
  }

  static areaInfo(id = World.area): AreaInfo | null {
    return World.areas.find((x) => x.info.id === id)?.info ?? null;
  }

  static cell(x: number, z: number) {
    let i = Math.floor(x - World.ox), j = Math.floor(z - World.oz);
    if (i < 0 || j < 0 || i >= World.width || j >= World.height) {
      // another area's grid (positions of things far from the party: region names of shrines, travel targets)
      for (const a of World.areas) {
        i = Math.floor(x - a.ox);
        j = Math.floor(z - a.oz);
        if (i >= 0 && j >= 0 && i < a.width && j < a.height) return a.grid[j * a.width + i];
      }
      return 0;
    }
    return World.grid[j * World.width + i];
  }

  static region(x: number, z: number) {
    return World.cell(x, z) >> 1;
  }

  /** Walkable for a body of radius `r` at (x, z): grid cells under a few probe points + dynamic blockers. */
  static walkable(x: number, z: number, r = 0.3, ignore: Blocker | null = null) {
    if (!(World.cell(x, z) & 1)) return false;
    if (!(World.cell(x + r, z) & 1) || !(World.cell(x - r, z) & 1) || !(World.cell(x, z + r) & 1) || !(World.cell(x, z - r) & 1)) return false;
    for (const b of World.blockers) {
      if (!b.active || b === ignore) continue;
      const dx = x - b.x, dz = z - b.z;
      if (dx * dx + dz * dz < (b.r + r) * (b.r + r)) return false;
    }
    return true;
  }

  static addBlocker(x: number, z: number, r: number): Blocker {
    const b = { x, z, r, active: true };
    World.blockers.push(b);
    return b;
  }

  /** Ground height at (x, z): the terrain under it, the bridge deck over the river, a pier over the sea. */
  static groundY(x: number, z: number) {
    let t = Terrain.activeTerrain;
    if (t) {
      const p = t.getPosition(), s = t.terrainData?.size;
      if (s && (x < p.x || z < p.z || x > p.x + s.x || z > p.z + s.z)) {
        t = null;
        for (const o of Terrain.activeTerrains) {
          const q = o.getPosition(), r = o.terrainData?.size;
          if (r && x >= q.x && z >= q.z && x <= q.x + r.x && z <= q.z + r.z) (t = o);
        }
      }
    }
    let y = 0;
    if (t) {
      World._p.set(x, 0, z);
      y = t.sampleHeight(World._p) + t.getPosition().y;
    }
    const decks = World.areaInfo()?.decks;
    if (decks) for (const d of decks) if (x >= d[0] - 0.2 && x <= d[2] + 0.2 && z >= d[1] - 0.2 && z <= d[3] + 0.2) y = Math.max(y, d[4]);
    const b = World.places?.bridge;
    if (b && Math.abs(x - b.x) < b.halfW + 0.3 && Math.abs(z - b.z) < b.halfLen) {
      const s = (z - (b.z - b.halfLen)) / (2 * b.halfLen);
      y = Math.max(y, b.y + b.arch * Math.sin(s * Math.PI) + 0.05);
    }
    return y;
  }

  /**
   * What the ground at (x, z) is made of, for footsteps: piers / the bridge = wood, below the water line = water,
   * else the strongest terrain layer (its asset name: Meadow → grass, Cobble → stone, Snow → snow...).
   */
  static surfaceAt(x: number, z: number): Surface {
    const decks = World.areaInfo()?.decks;
    if (decks) for (const d of decks) if (x >= d[0] - 0.2 && x <= d[2] + 0.2 && z >= d[1] - 0.2 && z <= d[3] + 0.2) return 'wood';
    const b = World.places?.bridge;
    if (b && Math.abs(x - b.x) < b.halfW + 0.3 && Math.abs(z - b.z) < b.halfLen) return 'wood';
    const t = World.terrainAt(x, z);
    if (!t) return 'stone';
    World._p.set(x, 0, z);
    if (t.sampleHeight(World._p) + t.getPosition().y < World.waterLevel + 0.12) return 'water';
    const td = t.terrainData, p = t.getPosition();
    if (!td || !td.alphamapResolution) return 'grass';
    const r = td.alphamapResolution;
    const i = Math.max(0, Math.min(r - 1, Math.floor(((x - p.x) / td.size.x) * r)));
    const j = Math.max(0, Math.min(r - 1, Math.floor(((z - p.z) / td.size.z) * r)));
    const w = td.getAlphamaps(i, j, 1, 1)[0][0];
    let best = 0;
    for (let l = 1; l < w.length; l++) if (w[l] > w[best]) best = l;
    return SURFACE_OF[td.terrainLayers[best]?.name ?? ''] ?? 'grass';
  }

  /** The terrain under (x, z) (several areas: several terrains). */
  static terrainAt(x: number, z: number): Terrain | null {
    for (const o of Terrain.activeTerrains) {
      const q = o.getPosition(), r = o.terrainData?.size;
      if (r && x >= q.x && z >= q.z && x <= q.x + r.x && z <= q.z + r.z) return o;
    }
    return null;
  }

  static place(name: string): [number, number] {
    return World.places?.places[name] ?? [0, 0];
  }

  /** Moves (x, z) by (dx, dz) with sliding along blocked cells; returns the new position. */
  static slide(x: number, z: number, dx: number, dz: number, r = 0.3, ignore: Blocker | null = null): [number, number] {
    if (World.walkable(x + dx, z + dz, r, ignore)) return [x + dx, z + dz];
    if (dx !== 0 && World.walkable(x + dx, z, r, ignore)) return [x + dx, z];
    if (dz !== 0 && World.walkable(x, z + dz, r, ignore)) return [x, z + dz];
    // diagonal nudges around corners
    const len = Math.hypot(dx, dz);
    if (len > 0) {
      for (const a of [0.6, -0.6, 1.1, -1.1]) {
        const c = Math.cos(a), s = Math.sin(a);
        const nx = (dx * c - dz * s) * 0.7, nz = (dx * s + dz * c) * 0.7;
        if (World.walkable(x + nx, z + nz, r, ignore)) return [x + nx, z + nz];
      }
    }
    return [x, z];
  }
}
