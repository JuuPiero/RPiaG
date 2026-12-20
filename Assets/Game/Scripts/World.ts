// The map as the game sees it: the walk / region grid written by Tools~/make-world.mjs, ground heights
// (terrain + the bridge), dynamic blockers (closed gates, standing NPCs) and the places of the story.
import { Terrain, Vector3 } from '@pia/core';

export interface PlacesData {
  start: [number, number];
  bridge: { x: number; z: number; halfLen: number; halfW: number; y: number; arch: number };
  places: Record<string, [number, number]>;
}

export interface Blocker { x: number; z: number; r: number; active: boolean }

export class World {
  static width = 0;
  static height = 0;
  static ox = 0;
  static oz = 0;
  static grid: Uint8Array = new Uint8Array(0);
  static places: PlacesData | null = null;
  static blockers: Blocker[] = [];
  private static _p = new Vector3();

  static load(walk: { width: number; height: number; origin: [number, number]; rle: string }, places: PlacesData) {
    World.width = walk.width;
    World.height = walk.height;
    World.ox = walk.origin[0];
    World.oz = walk.origin[1];
    const bin = atob(walk.rle);
    const g = new Uint8Array(walk.width * walk.height);
    let k = 0;
    for (let i = 0; i < bin.length; i += 2) {
      const v = bin.charCodeAt(i), n = bin.charCodeAt(i + 1);
      g.fill(v, k, k + n);
      k += n;
    }
    World.grid = g;
    World.places = places;
    World.blockers = [];
  }

  static cell(x: number, z: number) {
    const i = Math.floor(x - World.ox), j = Math.floor(z - World.oz);
    if (i < 0 || j < 0 || i >= World.width || j >= World.height) return 0;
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

  /** Ground height at (x, z): the terrain, or the bridge deck over the river. */
  static groundY(x: number, z: number) {
    const t = Terrain.activeTerrain;
    let y = 0;
    if (t) {
      World._p.set(x, 0, z);
      y = t.sampleHeight(World._p) + t.getPosition().y;
    }
    const b = World.places?.bridge;
    if (b && Math.abs(x - b.x) < b.halfW + 0.3 && Math.abs(z - b.z) < b.halfLen) {
      const s = (z - (b.z - b.halfLen)) / (2 * b.halfLen);
      y = Math.max(y, b.y + b.arch * Math.sin(s * Math.PI) + 0.05);
    }
    return y;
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
