// Procedural models of the Windy Hill sample: toon trees (crowns of round leaf clumps — a blob plus fringe cards
// whose normals point away from the clump centre, so cel shading reads each clump as one soft ball), a cottage,
// a fence, a bench. Geometry only: every part is drawn with the sample's own toon materials.
import { Geo, cross, norm } from './glb.mjs';
import { rng, fbm } from './noise.mjs';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Geo with a second uv set (TEXCOORD_1): `u2` is written with every vertex. */
export class TGeo extends Geo {
  constructor() {
    super();
    this.uvs2 = [];
    this.u2 = [0, 0];
  }
  vert(p, n, uv) {
    this.uvs2.push(this.u2[0], this.u2[1]);
    return super.vert(p, n, uv);
  }
  tri(a, b, c, n, uvs = [[0, 0], [1, 0], [0.5, 1]]) {
    const i = [this.vert(a, n, uvs[0]), this.vert(b, n, uvs[1]), this.vert(c, n, uvs[2])];
    this.indices.push(i[0], i[1], i[2]);
  }
  /** Box from its centre and three orthogonal half-axis vectors; uvs in metres / `uvScale`. */
  box(c, ax, ay, az, uvScale = 1) {
    const axes = [ax, ay, az];
    for (let k = 0; k < 3; k++)
      for (const s of [1, -1]) {
        const A = axes[k], B = axes[(k + 1) % 3], C = axes[(k + 2) % 3];
        const n = mul(norm(A), s);
        const [U, V] = dot(cross(B, C), n) > 0 ? [B, C] : [C, B];
        const fc = add(c, mul(A, s));
        const lu = Math.hypot(...U) / uvScale, lv = Math.hypot(...V) / uvScale;
        this.card(sub(sub(fc, U), V), sub(add(fc, U), V), add(add(fc, U), V), add(sub(fc, U), V), n, n, n, n, [[-lu, -lv], [lu, -lv], [lu, lv], [-lu, lv]], false);
      }
  }
  /** Axis-aligned box from a min corner and a size. */
  aabb(min, size, uvScale = 1) {
    this.box(add(min, mul(size, 0.5)), [size[0] / 2, 0, 0], [0, size[1] / 2, 0], [0, 0, size[2] / 2], uvScale);
  }
  /** Box between two points (a beam), `w` x `h` cross-section, `up` = roughly up. */
  beam(p0, p1, w, h, up = [0, 1, 0]) {
    const ax = mul(sub(p1, p0), 0.5);
    const d = norm(ax);
    const side = norm(cross(d, up));
    const u = cross(side, d);
    this.box(lerp3(p0, p1, 0.5), ax, mul(u, h / 2), mul(side, w / 2));
  }
  primitive(material) {
    return { ...super.primitive(material), uvs2: this.uvs2 };
  }
}

/**
 * A crown of leaf clumps into `g`: per clump an opaque squashed blob (atlas right half) and `cards` fringe
 * cards around it (atlas left half, alpha-tested). Normals = away from the clump centre, bent a little away
 * from the crown centre. uv2 = (height in the crown 0..1, a random value per clump).
 */
export function crown(g, clumps, { seed = 1, cards = 9, bend = 0.35 } = {}) {
  const R = rng(seed);
  let yMin = Infinity, yMax = -Infinity;
  const cc = [0, 0, 0];
  for (const c of clumps) {
    yMin = Math.min(yMin, c.c[1] - c.r);
    yMax = Math.max(yMax, c.c[1] + c.r);
    for (let k = 0; k < 3; k++) cc[k] += c.c[k] / clumps.length;
  }
  const nrm = (p, c) => norm(add(mul(norm(sub(p, c)), 1 - bend), mul(norm(sub(p, cc)), bend)));
  for (const { c, r } of clumps) {
    const rnd = R();
    // blob
    const W = 10, H = 7, base = g.positions.length / 3;
    for (let j = 0; j <= H; j++)
      for (let i = 0; i <= W; i++) {
        const th = (j / H) * Math.PI, ph = (i / W) * Math.PI * 2;
        const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const k = 0.88 + fbm(d[0] * 1.5 + c[0], d[2] * 1.5 + d[1] + c[2], { seed: seed + 5, octaves: 2 }) * 0.18;
        const p = add(c, [d[0] * r * k, d[1] * r * k * 0.86, d[2] * r * k]);
        g.u2 = [(p[1] - yMin) / (yMax - yMin), rnd];
        g.vert(p, nrm(p, c), [0.51 + (i / W) * 0.48, 0.02 + (j / H) * 0.96]);
      }
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const a = base + j * (W + 1) + i, b = a + W + 1;
        g.indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    // fringe cards on the surface, more of them on the top
    for (let k = 0; k < cards; k++) {
      let d = norm([R() * 2 - 1, R() * 1.6 - 0.5, R() * 2 - 1]);
      const p0 = add(c, mul([d[0], d[1] * 0.86, d[2]], r * 0.86));
      const ref = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let t1 = norm(cross(d, ref));
      let t2 = cross(d, t1);
      const a = R() * Math.PI;
      [t1, t2] = [add(mul(t1, Math.cos(a)), mul(t2, Math.sin(a))), add(mul(t2, Math.cos(a)), mul(t1, -Math.sin(a)))];
      // tilt the card out of the tangent plane (volume)
      t2 = norm(add(t2, mul(d, 0.55)));
      const s = r * (0.62 + R() * 0.32);
      const P = [sub(sub(p0, mul(t1, s)), mul(t2, s)), sub(add(p0, mul(t1, s)), mul(t2, s)), add(add(p0, mul(t1, s)), mul(t2, s)), add(sub(p0, mul(t1, s)), mul(t2, s))];
      const ns = P.map((p) => nrm(p, c));
      const uv0 = [[0.01, 0.01], [0.49, 0.01], [0.49, 0.99], [0.01, 0.99]];
      const firstVert = g.positions.length / 3;
      g.u2 = [(p0[1] - yMin) / (yMax - yMin), rnd];
      g.card(P[0], P[1], P[2], P[3], ns[0], ns[1], ns[2], ns[3], uv0);
      // the height gradient per vertex
      for (let v = 0; v < 4; v++) g.uvs2[(firstVert + v) * 2] = Math.max(0, Math.min(1, (P[v][1] - yMin) / (yMax - yMin)));
    }
  }
  return { yMin, yMax };
}

/** Trunk + limbs to the clump centres (bark), crown (foliage). */
function tree({ seed, trunkH, trunkR, clumps, cards = 9, flare = 1.35, limbTo = 0.55 }) {
  const R = rng(seed);
  const bark = new TGeo(), leaves = new TGeo();
  bark.cylinder([0, -0.4, 0], [0, 0.8, 0], trunkR * flare, trunkR, 10, 2, 2, 2);
  bark.cylinder([0, 0.8, 0], [0, trunkH, 0], trunkR, trunkR * 0.7, 10, 4, 2, 2);
  for (const c of clumps) {
    if (R() > limbTo) continue;
    const start = [0, trunkH * (0.7 + R() * 0.3), 0];
    const end = lerp3(start, c.c, 0.8);
    bark.cylinder(start, end, trunkR * 0.45, trunkR * 0.18, 6, 2, 1, 2);
  }
  crown(leaves, clumps, { seed, cards });
  return { bark, leaves };
}

/** The big lone tree on the hill: a wide, layered dome of clumps. */
export function heroTree(seed = 7) {
  const R = rng(seed);
  const clumps = [];
  const add2 = (c, r) => clumps.push({ c, r });
  // lower wide ring, middle ring, top
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + R() * 0.4;
    add2([Math.cos(a) * (6.6 + R() * 1.4), 9 + R() * 1.4, Math.sin(a) * (6.6 + R() * 1.4)], 2.6 + R() * 0.8);
  }
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.4 + R() * 0.4;
    add2([Math.cos(a) * (4 + R()), 12 + R() * 1.4, Math.sin(a) * (4 + R())], 2.9 + R() * 0.7);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + R();
    add2([Math.cos(a) * 1.8, 14.6 + R() * 1.2, Math.sin(a) * 1.8], 2.8 + R() * 0.6);
  }
  add2([0, 10.6, 0], 3.6);
  return tree({ seed, trunkH: 9.5, trunkR: 0.75, clumps, cards: 12, flare: 1.7, limbTo: 0.85 });
}

/** A round meadow tree (~7-9 m). */
export function roundTree(seed = 11) {
  const R = rng(seed);
  const clumps = [{ c: [0, 6.2, 0], r: 2.3 }];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + R() * 0.5;
    clumps.push({ c: [Math.cos(a) * 1.9, 5 + R() * 1.6, Math.sin(a) * 1.9], r: 1.5 + R() * 0.5 });
  }
  clumps.push({ c: [0.3, 7.9, -0.2], r: 1.7 });
  return tree({ seed, trunkH: 5.2, trunkR: 0.28, clumps, cards: 8 });
}

/** A tall narrow cypress-like tree (~12 m). */
export function tallTree(seed = 13) {
  const R = rng(seed);
  const clumps = [];
  for (let k = 0; k < 9; k++) {
    const t = k / 8;
    const r = 1.25 * Math.sin(Math.PI * (0.18 + t * 0.78)) + 0.35;
    clumps.push({ c: [(R() - 0.5) * 0.4, 2.4 + t * 9.2, (R() - 0.5) * 0.4], r });
  }
  return tree({ seed, trunkH: 3, trunkR: 0.2, clumps, cards: 6, limbTo: 0 });
}

/** A low bush (~1.4 m). */
export function bushModel(seed = 17) {
  const R = rng(seed);
  const clumps = [];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + R();
    clumps.push({ c: [Math.cos(a) * 0.7, 0.55 + R() * 0.3, Math.sin(a) * 0.7], r: 0.62 + R() * 0.25 });
  }
  clumps.push({ c: [0, 0.95, 0], r: 0.75 });
  const leaves = new TGeo();
  crown(leaves, clumps, { seed, cards: 7 });
  return { leaves };
}

/**
 * Cottage (footprint 8 x 6 m, door facing +z, origin = centre of the footprint on the ground):
 * meshes walls, roof, stone (foundation, chimney, step), glass, trim (window frames), shutters, wood (door).
 */
export function cottage() {
  const walls = new TGeo(), roof = new TGeo(), stone = new TGeo(), glass = new TGeo(), trim = new TGeo(), shutters = new TGeo(), wood = new TGeo();
  const W = 8, D = 6, F = 0.45, Hw = 3.0, ridge = 2.5;
  const top = F + Hw;
  stone.aabb([-W / 2 - 0.12, -0.6, -D / 2 - 0.12], [W + 0.24, F + 0.6, D + 0.24]);
  walls.aabb([-W / 2, F, -D / 2], [W, Hw, D], 1.5);
  // gables (ends at ±x), ridge along x
  for (const s of [1, -1]) {
    const x = (s * W) / 2;
    const a = [x, top, s > 0 ? D / 2 : -D / 2], b = [x, top, s > 0 ? -D / 2 : D / 2], c = [x, top + ridge, 0];
    walls.tri(a, b, c, [s, 0, 0], [[0, 0], [D / 1.5, 0], [D / 3, ridge / 1.5]]);
  }
  // roof slabs with overhang
  const ov = 0.6, len = W / 2 + 0.55, th = 0.11;
  for (const s of [1, -1]) {
    const eave = [0, top - ov * (ridge / (D / 2)), s * (D / 2 + ov)];
    const rid = [0, top + ridge + 0.08, 0];
    const along = mul(sub(eave, rid), 0.5);
    const n = norm(cross(along, [s, 0, 0]));
    const nn = n[1] < 0 ? mul(n, -1) : n;
    roof.box(add(lerp3(rid, eave, 0.5), mul(nn, th)), [len, 0, 0], along, mul(nn, th), 1.2);
  }
  // ridge cap
  roof.box([0, top + ridge + 0.2, 0], [len, 0, 0], [0, 0.1, 0], [0, 0, 0.16]);
  // chimney + step
  stone.aabb([1.9, top + 0.6, -1.6], [0.75, 2.6, 0.75]);
  stone.aabb([1.8, top + 3.15, -1.7], [0.95, 0.18, 0.95]);
  stone.aabb([1.55, 0, D / 2], [1.4, 0.32, 0.7]);
  // door (wood) + frame
  const door = [2.25, F, D / 2];
  wood.aabb([door[0] - 0.55, door[1], door[2] - 0.02], [1.1, 2.15, 0.08]);
  trim.aabb([door[0] - 0.68, door[1], door[2]], [0.13, 2.3, 0.1]);
  trim.aabb([door[0] + 0.55, door[1], door[2]], [0.13, 2.3, 0.1]);
  trim.aabb([door[0] - 0.68, door[1] + 2.15, door[2]], [1.36, 0.15, 0.1]);
  // windows: [centre x or z, wall] — glass, frame, cross bars, shutters on the front
  const win = (c, n, t, shut) => {
    const w = 0.95, h = 1.05, y = F + 1.0;
    const o = add(c, mul(n, 0.02));
    glass.box(add(o, [0, y + h / 2, 0]), mul(t, w / 2), [0, h / 2, 0], mul(n, 0.02));
    const fr = add(c, mul(n, 0.06));
    trim.box(add(fr, [0, y - 0.06, 0]), mul(t, w / 2 + 0.12), [0, 0.07, 0], mul(n, 0.07));
    trim.box(add(fr, [0, y + h + 0.06, 0]), mul(t, w / 2 + 0.12), [0, 0.07, 0], mul(n, 0.07));
    trim.box(add(add(fr, mul(t, -w / 2 - 0.05)), [0, y + h / 2, 0]), mul(t, 0.06), [0, h / 2, 0], mul(n, 0.07));
    trim.box(add(add(fr, mul(t, w / 2 + 0.05)), [0, y + h / 2, 0]), mul(t, 0.06), [0, h / 2, 0], mul(n, 0.07));
    trim.box(add(fr, [0, y + h / 2, 0]), mul(t, 0.03), [0, h / 2, 0], mul(n, 0.04));
    trim.box(add(fr, [0, y + h * 0.55, 0]), mul(t, w / 2), [0, 0.03, 0], mul(n, 0.04));
    // flower box under the window
    wood.box(add(add(c, mul(n, 0.2)), [0, y - 0.22, 0]), mul(t, w / 2 + 0.1), [0, 0.13, 0], mul(n, 0.16));
    if (shut)
      for (const s of [-1, 1]) shutters.box(add(add(c, mul(n, 0.05)), add(mul(t, s * (w / 2 + 0.42)), [0, y + h / 2, 0])), mul(t, 0.3), [0, h / 2 + 0.05, 0], mul(n, 0.04));
  };
  for (const x of [-0.5, -2.6]) win([x, 0, D / 2], [0, 0, 1], [1, 0, 0], true);
  for (const x of [-2, 1.4]) win([x, 0, -D / 2], [0, 0, -1], [-1, 0, 0], true);
  win([W / 2, 0, 0.6], [1, 0, 0], [0, 0, -1], false);
  win([-W / 2, 0, -0.6], [-1, 0, 0], [0, 0, 1], false);
  return { walls, roof, stone, glass, trim, shutters, wood };
}

/** A wooden fence along points [x, y (ground), z] (posts at each point, two rails). */
export function fence(points) {
  const g = new TGeo();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    g.aabb([p[0] - 0.08, p[1] - 0.3, p[2] - 0.08], [0.16, 1.45, 0.16], 0.5);
    if (i > 0) {
      const q = points[i - 1];
      for (const h of [0.5, 0.95]) g.beam([q[0], q[1] + h, q[2]], [p[0], p[1] + h, p[2]], 0.07, 0.13);
    }
  }
  return g;
}

/** A garden bench (2 m), origin = centre on the ground, seat facing +z. */
export function bench() {
  const g = new TGeo();
  for (const x of [-0.85, 0.85]) {
    g.aabb([x - 0.05, 0, -0.05], [0.1, 0.45, 0.42]);
    g.aabb([x - 0.05, 0.45, -0.1], [0.1, 0.5, 0.1]);
  }
  for (let k = 0; k < 3; k++) g.aabb([-1, 0.45, -0.05 + k * 0.15], [2, 0.05, 0.12]);
  for (let k = 0; k < 2; k++) g.aabb([-1, 0.62 + k * 0.17, -0.1], [2, 0.12, 0.05]);
  return g;
}
