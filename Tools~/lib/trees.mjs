// Procedural tree / bush / boulder models (GLB): trunks as tapered cylinders, foliage as two-sided alpha cards
// with soft "crown" normals (light wraps around the canopy instead of showing every card).
import { Geo, cross, norm } from './glb.mjs';
import { rng, fbm } from './noise.mjs';

const UP = [0, 1, 0];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Conifer (spruce / fir): stacked rings of drooping branch cards. */
export function conifer({ seed = 1, height = 15, radius = 3.2, tiers = 24, trunk = 0.3 } = {}) {
  const R = rng(seed);
  const bark = new Geo(), leaves = new Geo();
  bark.cylinder([0, -0.3, 0], [0, height, 0], trunk, 0.03, 9, 6, 2, 3);
  const y0 = height * 0.12;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = y0 + (height - 0.5 - y0) * t;
    const rad = radius * Math.pow(1 - t, 1.1) * (0.85 + R() * 0.3) + 0.35;
    const K = Math.round(4 + 3 * (1 - t));
    for (let k = 0; k < K; k++) {
      const a = (k / K) * Math.PI * 2 + i * 0.9 + (R() - 0.5) * 0.5;
      const out = [Math.cos(a), 0, Math.sin(a)];
      const side = [-Math.sin(a), 0, Math.cos(a)];
      const p0 = [0, y, 0];
      const droop = rad * (0.25 + R() * 0.2);
      const p1 = add(add(p0, mul(out, rad)), [0, -droop, 0]);
      const w0 = 0.2, w1 = 0.4 + rad * 0.32;
      // the crown normal: outwards from the axis, leaning up
      const n = norm(add(mul(out, 0.75), [0, 0.65, 0]));
      const n0 = norm(add(mul(out, 0.3), [0, 1, 0]));
      leaves.card(sub(p0, mul(side, w0)), sub(p1, mul(side, w1)), add(p1, mul(side, w1)), add(p0, mul(side, w0)), n0, n, n, n0);
      // a second card turned around the branch (volume)
      const tilt = norm(add(mul(side, 0.5), [0, 0.86, 0]));
      leaves.card(sub(p0, mul(tilt, w0)), sub(p1, mul(tilt, w1 * 0.8)), add(p1, mul(tilt, w1 * 0.8)), add(p0, mul(tilt, w0)), n0, n, n, n0);
    }
  }
  // the leader at the top
  for (let k = 0; k < 2; k++) {
    const a = k * Math.PI * 0.5;
    const s = [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45];
    const n = [Math.sin(a), 0.6, -Math.cos(a)];
    leaves.card(sub([0, height - 1.4, 0], s), add([0, height - 1.4, 0], s), add([0, height + 0.2, 0], mul(s, 0.2)), sub([0, height + 0.2, 0], mul(s, 0.2)), n, n, n, n, [[0, 0], [0, 1], [1, 1], [1, 0]]);
  }
  return { bark, leaves };
}

/** Broadleaf tree: trunk, a few limbs and a crown of leaf-cluster cards. */
export function broadleaf({ seed = 2, trunkHeight = 5, crown = [4.6, 3.6, 4.6], crownY = 8.5, trunk = 0.36, clumps = 16, cards = 16, clumpRadius = 1.9 } = {}) {
  const R = rng(seed);
  const bark = new Geo(), leaves = new Geo();
  bark.cylinder([0, -0.3, 0], [0, trunkHeight, 0], trunk, trunk * 0.62, 10, 5, 2, 3);
  const centre = [0, crownY, 0];
  const ends = [];
  const limbs = 5;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + R() * 0.6;
    const start = [0, trunkHeight * (0.75 + R() * 0.25), 0];
    const tilt = 0.55 + R() * 0.35;
    const len = 3 + R() * 2;
    const dir = norm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]);
    const end = add(start, mul(dir, len));
    bark.cylinder(start, end, trunk * 0.5, trunk * 0.15, 6, 3, 1, 3);
    ends.push(end);
  }
  bark.cylinder([0, trunkHeight * 0.9, 0], [0, crownY + crown[1] * 0.4, 0], trunk * 0.5, 0.06, 7, 3, 1, 3);
  const centres = [...ends, [0, crownY + crown[1] * 0.5, 0]];
  while (centres.length < clumps) {
    const a = R() * Math.PI * 2, u = R() * 2 - 1, rr = Math.cbrt(R()) * 0.85;
    const d = [Math.sqrt(1 - u * u) * Math.cos(a), u * 0.8, Math.sqrt(1 - u * u) * Math.sin(a)];
    centres.push([centre[0] + d[0] * crown[0] * rr, centre[1] + d[1] * crown[1] * rr, centre[2] + d[2] * crown[2] * rr]);
  }
  for (const c of centres) {
    for (let k = 0; k < cards; k++) {
      const a = R() * Math.PI * 2, u = R() * 2 - 1;
      const dir = [Math.sqrt(1 - u * u) * Math.cos(a), u, Math.sqrt(1 - u * u) * Math.sin(a)];
      const p = add(c, mul(dir, clumpRadius * (0.35 + R() * 0.6)));
      const size = 1.1 + R() * 0.6;
      // card plane: facing roughly outwards from the crown centre, rolled randomly
      const facing = norm(add(sub(p, centre), mul(dir, 0.6)));
      let s1 = norm(cross(facing, Math.abs(facing[1]) > 0.9 ? [1, 0, 0] : UP));
      let s2 = cross(facing, s1);
      const roll = R() * Math.PI;
      const t1 = add(mul(s1, Math.cos(roll)), mul(s2, Math.sin(roll)));
      const t2 = add(mul(s1, -Math.sin(roll)), mul(s2, Math.cos(roll)));
      s1 = mul(t1, size);
      s2 = mul(t2, size);
      // crown normals: outwards from an ellipsoid a little bigger than the crown, leaning up
      const nrm = (q) => norm(add([(q[0] - centre[0]) / crown[0], ((q[1] - centre[1]) / crown[1]) + 0.35, (q[2] - centre[2]) / crown[2]], [0, 0.2, 0]));
      const A = sub(sub(p, s1), s2), B = sub(add(p, s1), s2), C = add(add(p, s1), s2), D = add(sub(p, s1), s2);
      leaves.card(A, B, C, D, nrm(A), nrm(B), nrm(C), nrm(D));
    }
  }
  return { bark, leaves };
}

/** Low bush: clumps of leaf cards around the ground. */
export function bush({ seed = 3, radius = 1.3, clumps = 6, cards = 12 } = {}) {
  return broadleaf({ seed, trunkHeight: 0.2, crown: [radius, radius * 0.7, radius], crownY: radius * 0.65, trunk: 0.05, clumps, cards, clumpRadius: radius * 0.55 });
}

/** Boulder: a displaced, flattened sphere (smooth normals, spherical uvs). */
export function boulder({ seed = 4, size = 1.6 } = {}) {
  const g = new Geo();
  const W = 24, H = 14;
  const pos = [];
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= W; i++) {
      const th = (j / H) * Math.PI, ph = (i / W) * Math.PI * 2;
      const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      const n = fbm(d[0] * 1.6 + 5, d[2] * 1.6 + d[1] * 1.3, { seed, octaves: 4 });
      const r = size * (0.75 + n * 0.55);
      pos.push([d[0] * r * 1.15, Math.max(-0.25, d[1] * r * 0.7), d[2] * r]);
    }
  const at = (i, j) => pos[j * (W + 1) + (i % (W + 1))];
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= W; i++) {
      const p = at(i, j);
      const ni = norm(cross(sub(at(Math.min(W, i + 1), j), at(Math.max(0, i - 1), j)), sub(at(i, Math.min(H, j + 1)), at(i, Math.max(0, j - 1)))));
      const n = j === 0 ? [0, 1, 0] : j === H ? [0, -1, 0] : mul(ni, -1);
      g.vert(p, n, [(i / W) * 3, (j / H) * 1.5]);
    }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const a = j * (W + 1) + i, b = a + W + 1;
      g.indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return g;
}

export { lerp3 };
