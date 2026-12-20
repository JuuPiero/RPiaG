// The quest guide: a ribbon of lantern light on the ground from the party leader toward the tracked quest's
// target, with pulses flowing toward it and a pillar of light on the target when it is close. The path comes
// from GuidePath.ts (A* on the walk grid); the ribbon is one script mesh drawn with Cloudvale/Quest Guide.
import { Color, GameObject, Material, Mesh, MeshFilter, MeshRenderer, Vector2, Vector3 } from '@pia/core';
import { type Circle, type GuidePath, GuidePlanner, STEP } from './GuidePath';
import { World } from './World';

/** A resolved target: where it is and a key that changes when it is another thing. */
export interface GuideTarget { x: number; z: number; key: string }

/** How much of the path is drawn ahead of the leader (metres). */
const AHEAD = 24;
const WIDTH = 0.62;
const LIFT = 0.12;
/** hidden when the leader is this close to the target */
const ARRIVED = 2.2;
const PILLAR_RANGE = 30;

export class QuestGuide {
  planner: GuidePlanner;
  private path: GuidePath | null = null;
  private targetKey = '';
  private tx = 0;
  private tz = 0;
  private plannedAt = -99;
  /** index of the path point nearest to the leader */
  private near = 0;
  private alpha = 0;
  private go: GameObject;
  private mesh = new Mesh();
  private renderer: MeshRenderer;
  private material: Material | null;
  private builtAt = NaN;
  private builtAlpha = -1;

  constructor(material: Material | null) {
    this.planner = new GuidePlanner({ width: World.width, height: World.height, ox: World.ox, oz: World.oz, grid: World.grid });
    this.go = new GameObject('Quest Guide');
    this.mesh.name = 'Quest Guide Ribbon';
    this.go.addComponent(MeshFilter).mesh = this.mesh;
    this.renderer = this.go.addComponent(MeshRenderer);
    this.material = material;
    if (this.material) this.renderer.sharedMaterials = [this.material];
    this.renderer.castShadows = false;
    this.renderer.receiveShadows = false;
    this.renderer.enabled = false;
  }

  /** A new walk grid (the party changed areas). */
  rebuild() {
    this.planner = new GuidePlanner({ width: World.width, height: World.height, ox: World.ox, oz: World.oz, grid: World.grid });
    this.reset();
  }

  /** Drops the path (teleports, scene changes). */
  reset() {
    this.path = null;
    this.targetKey = '';
    this.alpha = 0;
    this.renderer.enabled = false;
  }

  /**
   * Per frame. `show` = the guide may be visible now (field mode, setting on), `target` = the tracked quest's
   * current target (null = nothing to guide to), `blockers` = closed gates.
   */
  update(dt: number, now: number, show: boolean, leader: Vector3, target: GuideTarget | null, blockers: readonly Circle[]) {
    const dTarget = target ? Math.hypot(target.x - leader.x, target.z - leader.z) : Infinity;
    if (target && (target.key !== this.targetKey || Math.hypot(target.x - this.tx, target.z - this.tz) > 1.5)) {
      this.targetKey = target.key;
      this.tx = target.x;
      this.tz = target.z;
      this.replan(leader, blockers, now);
    }
    const want = show && !!target && !!this.path && dTarget > ARRIVED;
    this.alpha = want ? Math.min(1, this.alpha + dt * 2.5) : Math.max(0, this.alpha - dt * 3);
    if (this.alpha <= 0) {
      if (this.renderer.enabled) this.renderer.enabled = false;
      return;
    }
    if (!this.path) return;
    // follow the leader along the path; off the path (a detour, a fight, a shortcut) → plan again
    const off = this.track(leader);
    if (want && (off > 1.6 || now - this.plannedAt > 15)) {
      this.replan(leader, blockers, now);
      if (!this.path) return;
      this.track(leader);
    }
    const s0 = this.near * STEP;
    if (s0 !== this.builtAt || Math.abs(this.alpha - this.builtAlpha) > 0.02) this.build(s0);
    if (!this.renderer.enabled) this.renderer.enabled = true;
  }

  private replan(leader: Vector3, blockers: readonly Circle[], now: number) {
    this.plannedAt = now;
    this.path = this.planner.find(leader.x, leader.z, this.tx, this.tz, blockers);
    this.near = 0;
    this.builtAt = NaN;
  }

  /** Moves `near` to the path point closest to the leader (searching a window ahead); returns that distance. */
  private track(leader: Vector3): number {
    const p = this.path!.points, n = this.path!.count;
    let best = this.near, bestD = Infinity;
    const end = Math.min(n - 1, this.near + 40);
    for (let i = Math.max(0, this.near - 6); i <= end; i++) {
      const d = (p[2 * i] - leader.x) ** 2 + (p[2 * i + 1] - leader.z) ** 2;
      if (d < bestD) (bestD = d), (best = i);
    }
    this.near = best;
    return Math.sqrt(bestD);
  }

  /** Rebuilds the ribbon from `s0` (+ a small gap in front of the leader) to AHEAD metres on, and the pillar. */
  private build(s0: number) {
    this.builtAt = s0;
    this.builtAlpha = this.alpha;
    const path = this.path!, p = path.points, n = path.count;
    const start = Math.min(n - 1, this.near + Math.round(0.9 / STEP));
    const last = Math.min(n - 1, start + Math.round(AHEAD / STEP));
    const verts: Vector3[] = [], uvs: Vector2[] = [], cols: Color[] = [], tris: number[] = [];
    const a = this.alpha;
    const toEnd = (i: number) => (n - 1 - i) * STEP; // metres left to the target: the pattern stays put on the ground
    const reachesTarget = last === n - 1;
    for (let i = start; i <= last; i++) {
      const x = p[2 * i], z = p[2 * i + 1];
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      let tx = p[2 * i1] - p[2 * i0], tz = p[2 * i1 + 1] - p[2 * i0 + 1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const nx = -tz * WIDTH * 0.5, nz = tx * WIDTH * 0.5;
      const along = (i - start) * STEP, left = (last - i) * STEP;
      // fade in after the leader's feet, out at the far end (or a short taper into the target)
      const fade = Math.min(1, 0.15 + along / 1.6) * Math.min(1, reachesTarget ? left / 0.8 + 0.25 : left / 7);
      const u = toEnd(i);
      for (const side of [-1, 1]) {
        const vx = x + nx * side, vz = z + nz * side;
        verts.push(new Vector3(vx, World.groundY(vx, vz) + LIFT, vz));
        uvs.push(new Vector2(u, side < 0 ? 0 : 1));
        cols.push(new Color(1, 1, 1, fade * a));
      }
      if (i > start) {
        const b = verts.length - 4;
        tris.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    // a pillar of light on the target when it is near: two crossed quads, v 2..3 = bottom..top
    const tx = p[2 * n - 2], tz = p[2 * n - 1];
    const dist = toEnd(this.near);
    if (dist < PILLAR_RANGE) {
      const pa = a * Math.min(1, (PILLAR_RANGE - dist) / 8);
      const y = World.groundY(tx, tz);
      for (const [dx, dz] of [[0.8, 0], [0, 0.8]]) {
        const b = verts.length;
        for (const [k, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
          verts.push(new Vector3(tx + dx * k, y + v * 6.5 - 0.2, tz + dz * k));
          uvs.push(new Vector2(k < 0 ? 0 : 1, 2 + v));
          cols.push(new Color(1, 1, 1, pa));
        }
        tris.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    this.mesh.clear();
    if (tris.length === 0) return;
    this.mesh.setVertices(verts);
    this.mesh.uv = uvs;
    this.mesh.colors = cols;
    this.mesh.setTriangles(tris);
  }
}
