// Path planning for the quest guide trail (QuestGuide.ts): A* on the walk grid of Data/Walk.json (1 m cells),
// kept away from walls through a clearance map, then string-pulled, rounded (Chaikin, keeping corners whose cut would leave open ground) and resampled every
// STEP metres. Engine-free so Tools~/guide-test.mjs can run it in Node against the real map.

export interface WalkGrid { width: number; height: number; ox: number; oz: number; grid: Uint8Array }
export interface Circle { x: number; z: number; r: number }

/** A planned path: world points (x, z pairs) STEP metres apart, from the start to the target. */
export interface GuidePath { points: Float32Array; count: number; length: number }

export const STEP = 0.5;
const MAX_CLEAR = 4;
/** the walker's radius (World.walkable's r): blockers close the cells it couldn't stand on */
const BODY = 0.35;
const SQRT2 = Math.SQRT2;
/** cost multiplier by clearance (cells to the nearest blocked cell): hug the middle of roads and gaps */
const CLEAR_COST = [Infinity, 3, 1.35, 1.08, 1];

export class GuidePlanner {
  readonly w: number;
  readonly h: number;
  /** 0 = blocked, 1..MAX_CLEAR = Chebyshev distance to the nearest blocked cell */
  readonly clearance: Uint8Array;
  private g: Float32Array;
  private came: Int32Array;
  private seen: Uint32Array;
  private closed: Uint32Array;
  private stamp = 0;
  private heap = new Int32Array(4096);
  private heapF = new Float32Array(4096);
  private heapN = 0;
  private blockedNow: Uint32Array;
  /** nodes expanded by the last search (tests) */
  expanded = 0;

  constructor(private map: WalkGrid) {
    const n = map.width * map.height;
    this.w = map.width;
    this.h = map.height;
    this.clearance = new Uint8Array(n);
    this.g = new Float32Array(n);
    this.came = new Int32Array(n);
    this.seen = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    this.blockedNow = new Uint32Array(n);
    this.computeClearance();
  }

  /** Multi-source BFS from blocked cells (and the map border), Chebyshev distance capped at MAX_CLEAR. */
  private computeClearance() {
    const { w, h } = this, c = this.clearance, grid = this.map.grid;
    const q = new Int32Array(w * h);
    let qh = 0, qt = 0;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        if (!(grid[k] & 1)) {
          c[k] = 0;
          q[qt++] = k;
        } else c[k] = i === 0 || j === 0 || i === w - 1 || j === h - 1 ? 1 : 255;
      }
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (c[j * w + i] === 1) q[qt++] = j * w + i;
    while (qh < qt) {
      const k = q[qh++], d = c[k];
      if (d >= MAX_CLEAR) continue;
      const i = k % w, j = (k - i) / w;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ni = i + di, nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
          const nk = nj * w + ni;
          if (c[nk] > d + 1) {
            c[nk] = d + 1;
            q[qt++] = nk;
          }
        }
      }
    }
    for (let k = 0; k < c.length; k++) if (c[k] > MAX_CLEAR) c[k] = MAX_CLEAR;
  }

  cellOf(x: number, z: number): number {
    const i = Math.floor(x - this.map.ox), j = Math.floor(z - this.map.oz);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -1;
    return j * this.w + i;
  }

  private open(k: number) {
    return this.clearance[k] > 0 && this.blockedNow[k] !== this.stamp;
  }

  /** The nearest open cell to (x, z) within `radius` cells (-1 = none). */
  private nearestOpen(x: number, z: number, radius: number): number {
    const k0 = this.cellOf(x, z);
    if (k0 >= 0 && this.open(k0)) return k0;
    const ci = Math.floor(x - this.map.ox), cj = Math.floor(z - this.map.oz);
    let best = -1, bestD = Infinity;
    for (let dj = -radius; dj <= radius; dj++) {
      for (let di = -radius; di <= radius; di++) {
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
        const k = j * this.w + i;
        if (!this.open(k)) continue;
        const d = di * di + dj * dj - this.clearance[k] * 0.01;
        if (d < bestD) (bestD = d), (best = k);
      }
    }
    return best;
  }

  private push(k: number, f: number) {
    if (this.heapN === this.heap.length) {
      const h = new Int32Array(this.heap.length * 2), hf = new Float32Array(this.heap.length * 2);
      h.set(this.heap);
      hf.set(this.heapF);
      this.heap = h;
      this.heapF = hf;
    }
    let i = this.heapN++;
    const H = this.heap, F = this.heapF;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (F[p] <= f) break;
      H[i] = H[p];
      F[i] = F[p];
      i = p;
    }
    H[i] = k;
    F[i] = f;
  }

  private pop(): number {
    const H = this.heap, F = this.heapF;
    const top = H[0];
    const n = --this.heapN;
    if (n > 0) {
      const k = H[n], f = F[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && F[c + 1] < F[c]) c++;
        if (F[c] >= f) break;
        H[i] = H[c];
        F[i] = F[c];
        i = c;
      }
      H[i] = k;
      F[i] = f;
    }
    return top;
  }

  /**
   * A path from (sx, sz) to (tx, tz), or null when the target can't be reached. `blockers` = circles that
   * close cells for this search (closed gates). The path starts at the start and ends at the target itself
   * when its cell is open, else at the nearest open cell (an NPC standing in a doorway).
   */
  find(sx: number, sz: number, tx: number, tz: number, blockers: readonly Circle[] = []): GuidePath | null {
    this.stamp++;
    if (this.stamp === 0xffffffff) {
      this.seen.fill(0);
      this.closed.fill(0);
      this.blockedNow.fill(0);
      this.stamp = 1;
    }
    const st = this.stamp, w = this.w, ox = this.map.ox, oz = this.map.oz;
    for (const b0 of blockers) {
      const b = { x: b0.x, z: b0.z, r: b0.r + BODY };
      const i0 = Math.max(0, Math.floor(b.x - b.r - ox)), i1 = Math.min(w - 1, Math.floor(b.x + b.r - ox));
      const j0 = Math.max(0, Math.floor(b.z - b.r - oz)), j1 = Math.min(this.h - 1, Math.floor(b.z + b.r - oz));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const dx = i + 0.5 + ox - b.x, dz = j + 0.5 + oz - b.z;
          if (dx * dx + dz * dz < b.r * b.r) this.blockedNow[j * w + i] = st;
        }
      }
    }
    const s = this.nearestOpen(sx, sz, 3), t = this.nearestOpen(tx, tz, 6);
    if (s < 0 || t < 0) return null;
    const ti = t % w, tj = (t - ti) / w;
    const hx = (k: number) => {
      const i = k % w, j = (k - i) / w;
      const dx = Math.abs(i - ti), dz = Math.abs(j - tj);
      return dx > dz ? dx + (SQRT2 - 1) * dz : dz + (SQRT2 - 1) * dx;
    };
    this.heapN = 0;
    this.g[s] = 0;
    this.seen[s] = st;
    this.came[s] = -1;
    this.push(s, hx(s));
    this.expanded = 0;
    let found = false;
    while (this.heapN > 0) {
      const k = this.pop();
      if (this.closed[k] === st) continue;
      this.closed[k] = st;
      this.expanded++;
      if (k === t) {
        found = true;
        break;
      }
      const i = k % w, j = (k - i) / w, gk = this.g[k];
      for (let d = 0; d < 8; d++) {
        const di = d < 3 ? d - 1 : d < 5 ? (d === 3 ? -1 : 1) : d - 6;
        const dj = d < 3 ? -1 : d < 5 ? 0 : 1;
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= w || nj >= this.h) continue;
        const nk = nj * w + ni;
        if (this.closed[nk] === st || !this.open(nk)) continue;
        // no corner cutting
        if (di && dj && (!this.open(j * w + ni) || !this.open(nj * w + i))) continue;
        const ng = gk + (di && dj ? SQRT2 : 1) * CLEAR_COST[this.clearance[nk]];
        if (this.seen[nk] !== st || ng < this.g[nk]) {
          this.seen[nk] = st;
          this.g[nk] = ng;
          this.came[nk] = k;
          this.push(nk, ng + hx(nk));
        }
      }
    }
    if (!found) return null;
    // cells → world points (cell centres), the real start / target at the ends
    const cells: number[] = [];
    for (let k = t; k !== -1; k = this.came[k]) cells.push(k);
    cells.reverse();
    const pts: number[] = [sx, sz];
    for (let n = 1; n < cells.length - 1; n++) {
      const k = cells[n], i = k % w;
      pts.push(i + 0.5 + ox, (k - i) / w + 0.5 + oz);
    }
    const tOpen = this.cellOf(tx, tz) === t;
    pts.push(tOpen ? tx : (t % w) + 0.5 + ox, tOpen ? tz : Math.floor(t / w) + 0.5 + oz);
    return resample(this.round(this.round(this.pull(pts))), STEP);
  }

  /**
   * Clear straight line between two points: every cell the segment passes through (a grid walk, not samples:
   * samples 0.3 m apart let a diagonal clip a blocked cell's corner) is open with at least `need` clearance.
   * The cells of the two ends aren't tested (the callers check them).
   */
  private clear(ax: number, az: number, bx: number, bz: number, need: number) {
    const x0 = ax - this.map.ox, z0 = az - this.map.oz, dx = bx - ax, dz = bz - az;
    let i = Math.floor(x0), j = Math.floor(z0);
    const ti = Math.floor(bx - this.map.ox), tj = Math.floor(bz - this.map.oz);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const ddx = dx !== 0 ? Math.abs(1 / dx) : Infinity, ddz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
    let tx = dx !== 0 ? (dx > 0 ? i + 1 - x0 : x0 - i) * ddx : Infinity;
    let tz = dz !== 0 ? (dz > 0 ? j + 1 - z0 : z0 - j) * ddz : Infinity;
    for (let guard = Math.abs(ti - i) + Math.abs(tj - j) + 2; guard > 0; guard--) {
      if (tx < tz) (i += si), (tx += ddx);
      else (j += sj), (tz += ddz);
      if (i === ti && j === tj) return true;
      if (i < 0 || j < 0 || i >= this.w || j >= this.h) return false;
      const k = j * this.w + i;
      if (!this.open(k) || this.clearance[k] < need) return false;
    }
    return true;
  }

  /** String pulling: keeps a point only when the straight line past it would leave the corridor. */
  private pull(pts: number[]): number[] {
    const n = pts.length / 2;
    if (n <= 2) return pts;
    // the corridor's own clearance per point (never ask a line to be wider than the cells it replaces)
    const need = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
      const k = this.cellOf(pts[2 * p], pts[2 * p + 1]);
      need[p] = k < 0 ? 1 : Math.max(1, Math.min(2, this.clearance[k]));
    }
    const out = [pts[0], pts[1]];
    let a = 0;
    while (a < n - 1) {
      let best = a + 1, minNeed = need[a + 1];
      for (let b = a + 2; b < n && b <= a + 48; b++) {
        minNeed = Math.min(minNeed, need[b]);
        if (this.clear(pts[2 * a], pts[2 * a + 1], pts[2 * b], pts[2 * b + 1], minNeed)) best = b;
      }
      out.push(pts[2 * best], pts[2 * best + 1]);
      a = best;
    }
    return out;
  }

  /** Chaikin corner cutting that keeps a corner whose cut would leave open ground. */
  private round(p: number[]): number[] {
    const n = p.length / 2;
    if (n < 3) return p;
    const out = [p[0], p[1]];
    for (let i = 1; i < n - 1; i++) {
      const ax = p[2 * i - 2], az = p[2 * i - 1], bx = p[2 * i], bz = p[2 * i + 1], cx = p[2 * i + 2], cz = p[2 * i + 3];
      // the first / last segment is cut at its inner quarter only, so the ends stay where they are
      const fa = i === 1 ? 0.5 : 0.75, fc = i === n - 2 ? 0.5 : 0.75;
      const qx = ax * (1 - fa) + bx * fa, qz = az * (1 - fa) + bz * fa;
      const rx = cx * (1 - fc) + bx * fc, rz = cz * (1 - fc) + bz * fc;
      const kq = this.cellOf(qx, qz), kr = this.cellOf(rx, rz);
      if (kq >= 0 && kr >= 0 && this.open(kq) && this.open(kr) && this.clear(qx, qz, rx, rz, 1)) out.push(qx, qz, rx, rz);
      else out.push(bx, bz);
    }
    out.push(p[2 * n - 2], p[2 * n - 1]);
    return out;
  }
}

/** Points `step` metres apart along the polyline (the last one = its end). */
export function resample(p: number[], step: number): GuidePath {
  const n = p.length / 2;
  let length = 0;
  for (let i = 1; i < n; i++) length += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
  const count = Math.max(2, Math.ceil(length / step) + 1);
  const out = new Float32Array(count * 2);
  let seg = 0, segStart = 0, segLen = n > 1 ? Math.hypot(p[2] - p[0], p[3] - p[1]) : 0;
  for (let c = 0; c < count; c++) {
    const s = Math.min(length, c * step);
    while (seg < n - 2 && s > segStart + segLen) {
      segStart += segLen;
      seg++;
      segLen = Math.hypot(p[2 * seg + 2] - p[2 * seg], p[2 * seg + 3] - p[2 * seg + 1]);
    }
    const f = segLen > 0 ? Math.min(1, Math.max(0, (s - segStart) / segLen)) : 0;
    out[2 * c] = p[2 * seg] + (p[2 * seg + 2] - p[2 * seg]) * f;
    out[2 * c + 1] = p[2 * seg + 1] + (p[2 * seg + 3] - p[2 * seg + 1]) * f;
  }
  out[2 * count - 2] = p[2 * n - 2];
  out[2 * count - 1] = p[2 * n - 1];
  return { points: out, count, length };
}
