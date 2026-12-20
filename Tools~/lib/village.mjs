// Procedural props of the world: timber-frame houses with thick thatched roofs, a stone well, lantern posts,
// the Sacred Lantern, barrels / crates / haystacks, a plank bridge, chests, signposts, ancient ruins (pillars,
// arches, steps, the brazier of the sanctum). Geometry only (TGeo parts); materials are chosen per part name.
import { TGeo } from './whmodels.mjs';
import { rng, fbm } from './noise.mjs';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

/** Rotate [x, z] by `a` radians around the origin (y up). */
const rotY = (p, a) => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)];

/**
 * A thatched timber-frame house. Footprint W (x) × D (z), door on +z (facing the camera). Origin = centre on the
 * ground. Parts: plaster, timber, thatch, stone, glass, wood, (sign).
 */
export function house({ W = 7, D = 5.5, H = 2.8, roof = 3.2, seed = 1, chimney = true, porch = false, sign = null, two = false } = {}) {
  const R = rng(seed);
  const plaster = new TGeo(), timber = new TGeo(), thatch = new TGeo(), stone = new TGeo(), glass = new TGeo(), wood = new TGeo(), signG = new TGeo();
  const F = 0.5;
  const Hw = two ? H * 1.75 : H;
  const top = F + Hw;
  // stone base
  stone.aabb([-W / 2 - 0.15, -0.8, -D / 2 - 0.15], [W + 0.3, F + 0.8, D + 0.3], 1.2);
  plaster.aabb([-W / 2, F, -D / 2], [W, Hw, D], 2);
  // timber frame: corner posts, sill / mid / top beams, diagonal braces on the front
  const tb = 0.16;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) timber.aabb([sx * W / 2 - tb / 2 - sx * 0.02, F, sz * D / 2 - tb / 2 - sz * 0.02], [tb, Hw, tb], 0.7);
  for (const y of two ? [F, F + Hw * 0.52, top - tb] : [F, top - tb]) {
    timber.aabb([-W / 2 - 0.03, y, D / 2 - 0.06], [W + 0.06, tb, 0.14], 0.7);
    timber.aabb([-W / 2 - 0.03, y, -D / 2 - 0.08], [W + 0.06, tb, 0.14], 0.7);
    timber.aabb([W / 2 - 0.06, y, -D / 2], [0.14, tb, D], 0.7);
    timber.aabb([-W / 2 - 0.08, y, -D / 2], [0.14, tb, D], 0.7);
  }
  // studs on the front between windows
  for (const x of [-W / 2 + W * 0.33, W / 2 - W * 0.33]) timber.aabb([x - 0.07, F, D / 2 - 0.04], [0.14, Hw, 0.12], 0.7);
  // gable triangles (plaster) at ±x
  for (const s of [1, -1]) {
    const x = (s * W) / 2;
    const a = [x, top, s > 0 ? D / 2 : -D / 2], b = [x, top, s > 0 ? -D / 2 : D / 2], c = [x, top + roof * 0.85, 0];
    plaster.tri(a, b, c, [s, 0, 0], [[0, 0], [D / 2, 0], [D / 4, roof / 2]]);
    timber.beam([x + s * 0.04, top, -D / 2], [x + s * 0.04, top + roof * 0.85, 0], 0.12, 0.12);
    timber.beam([x + s * 0.04, top, D / 2], [x + s * 0.04, top + roof * 0.85, 0], 0.12, 0.12);
  }
  // thatched roof: a thick, rounded hood over the ridge (along x), deep overhang, bulging eaves
  {
    const ov = 0.9, len = W / 2 + 0.75, ridgeY = top + roof, eaveY = top - 0.55, eaveZ = D / 2 + ov;
    const SEG = 14, ALONG = 10;
    const prof = [];
    for (let i = 0; i <= SEG; i++) {
      // profile from the front eave over the ridge to the back eave: a soft arch
      const t = i / SEG;
      const z = eaveZ * Math.cos(t * Math.PI);
      const bulge = Math.sin(t * Math.PI);
      const y = eaveY + (ridgeY - eaveY) * Math.pow(bulge, 0.75) + 0.12 * Math.sin(t * Math.PI * 2) * 0;
      prof.push([z, y]);
    }
    const th = 0.42;
    const base = thatch.positions.length / 3;
    for (let a = 0; a <= ALONG; a++) {
      const x = -len + (2 * len * a) / ALONG;
      const endRound = 1 - Math.pow(Math.abs(x) / len, 6) * 0.35;
      for (let i = 0; i <= SEG; i++) {
        const [z, y] = prof[i];
        const lump = (fbm(x * 0.7 + seed, i * 0.6, { seed: seed + 3, octaves: 2 }) - 0.5) * 0.18;
        const p = [x, y * 1 + lump + (endRound - 1) * 0.6, z * endRound];
        const t = i / SEG;
        const n = [x / len * 0.25, Math.sin(t * Math.PI) * 0.9 + 0.2, Math.cos(t * Math.PI)];
        thatch.u2 = [t, R()];
        thatch.vert(p, n, [x / 1.2, t * 5]);
      }
    }
    for (let a = 0; a < ALONG; a++)
      for (let i = 0; i < SEG; i++) {
        const p0 = base + a * (SEG + 1) + i, p1 = p0 + SEG + 1;
        thatch.indices.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1);
      }
    // thick eave edges (front + back) and the gable edges: a rounded rim
    for (const s of [1, -1]) thatch.beam([-len, eaveY - th * 0.3, s * eaveZ * 0.97], [len, eaveY - th * 0.3, s * eaveZ * 0.97], 0.5, th);
    for (const s of [1, -1]) {
      const x = s * len * 0.98;
      for (let i = 0; i < SEG; i++) {
        const [z0, y0] = prof[i], [z1, y1] = prof[i + 1];
        thatch.beam([x, y0 - 0.12, z0 * 0.66], [x, y1 - 0.12, z1 * 0.66], 0.45, 0.32);
      }
    }
    // ridge cap
    thatch.beam([-len * 0.95, ridgeY + 0.12, 0], [len * 0.95, ridgeY + 0.12, 0], 0.7, 0.3);
  }
  if (chimney) {
    stone.aabb([W / 2 - 1.6, top + roof * 0.35, -0.9], [0.8, roof * 0.95, 0.8]);
    stone.aabb([W / 2 - 1.7, top + roof * 1.28, -1.0], [1.0, 0.2, 1.0]);
  }
  // door + frame + step
  const dx = W > 6 ? -W * 0.18 : 0;
  wood.aabb([dx - 0.55, F, D / 2 - 0.02], [1.1, 2.1, 0.1]);
  timber.aabb([dx - 0.7, F, D / 2], [0.15, 2.25, 0.14]);
  timber.aabb([dx + 0.55, F, D / 2], [0.15, 2.25, 0.14]);
  timber.aabb([dx - 0.7, F + 2.15, D / 2], [1.4, 0.16, 0.14]);
  stone.aabb([dx - 0.9, 0, D / 2 + 0.12], [1.8, F - 0.1, 0.8]);
  // windows: glass (warm), frame, sill, flower box
  const win = (x, y, w = 0.9, h = 0.9) => {
    glass.aabb([x - w / 2, y, D / 2 - 0.02], [w, h, 0.06]);
    timber.aabb([x - w / 2 - 0.1, y - 0.1, D / 2], [w + 0.2, 0.1, 0.12]);
    timber.aabb([x - w / 2 - 0.1, y + h, D / 2], [w + 0.2, 0.1, 0.12]);
    timber.aabb([x - w / 2 - 0.1, y, D / 2], [0.1, h, 0.12]);
    timber.aabb([x + w / 2, y, D / 2], [0.1, h, 0.12]);
    timber.aabb([x - 0.03, y, D / 2 + 0.02], [0.06, h, 0.06]);
    wood.aabb([x - w / 2 - 0.05, y - 0.38, D / 2 + 0.02], [w + 0.1, 0.26, 0.3]);
  };
  const wy = F + 1.0;
  if (W > 6) win(W * 0.22, wy);
  if (W > 6.5) win(W * 0.36 + (W > 8 ? 0.7 : 0), wy);
  else win(dx + 1.7, wy);
  if (!(W > 6)) win(dx - 1.7, wy);
  if (two) for (const x of [-W * 0.25, 0, W * 0.25]) win(x, F + Hw * 0.62, 0.8, 0.8);
  // side windows
  for (const s of [1, -1]) {
    const x = (s * W) / 2;
    glass.aabb([x - (s > 0 ? 0.02 : 0.04), wy, -0.45], [0.06, 0.85, 0.9]);
  }
  if (porch) {
    // an awning on posts in front (shop / inn)
    const z = D / 2 + 1.6;
    for (const x of [-W / 2 + 0.4, W / 2 - 0.4]) wood.aabb([x - 0.09, 0, z - 0.09], [0.18, 2.6, 0.18], 0.6);
    timber.beam([-W / 2 + 0.2, 2.6, z], [W / 2 - 0.2, 2.6, z], 0.18, 0.18);
    thatch.box([0, 2.95, D / 2 + 0.85], [W / 2, 0, 0], [0, 0.38, 0.85], [0, 0.12, -0.04]);
  }
  if (sign) {
    // a hanging sign on a bracket at the front corner
    const x = W / 2 + 0.2, z = D / 2 + 0.5;
    timber.beam([W / 2 - 0.1, 2.7, D / 2], [x + 0.9, 2.7, z], 0.08, 0.08);
    signG.aabb([x + 0.15, 1.75, z - 0.04], [0.9, 0.7, 0.08]);
    wood.aabb([x + 0.12, 2.42, z - 0.02], [0.96, 0.06, 0.04]);
  }
  return { plaster, timber, thatch, stone, glass, wood, sign: signG };
}

/** Stone well with a small wooden roof. */
export function well() {
  const stone = new TGeo(), wood = new TGeo(), thatch = new TGeo(), water = new TGeo();
  const N = 14;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2, b = ((k + 1) / N) * Math.PI * 2;
    const r = 1.05;
    const p0 = [Math.cos(a) * r, 0, Math.sin(a) * r], p1 = [Math.cos(b) * r, 0, Math.sin(b) * r];
    stone.box([(p0[0] + p1[0]) / 2, 0.42, (p0[2] + p1[2]) / 2], [(p1[0] - p0[0]) / 2 * 1.08, 0, (p1[2] - p0[2]) / 2 * 1.08], [0, 0.45, 0], [Math.cos((a + b) / 2) * 0.17, 0, Math.sin((a + b) / 2) * 0.17], 0.6);
  }
  water.aabb([-0.85, 0.5, -0.85], [1.7, 0.02, 1.7]);
  for (const s of [-1, 1]) wood.aabb([s * 1.0 - 0.08, 0, -0.08], [0.16, 2.4, 0.16], 0.6);
  wood.beam([-1.05, 1.7, 0], [1.05, 1.7, 0], 0.1, 0.1);
  thatch.box([0, 2.55, 0.42], [1.35, 0, 0], [0, 0.35, 0.55], [0, 0.08, -0.05]);
  thatch.box([0, 2.55, -0.42], [1.35, 0, 0], [0, 0.35, -0.55], [0, 0.08, 0.05]);
  wood.aabb([0.05, 1.05, -0.15], [0.3, 0.32, 0.3]);
  return { stone, wood, thatch, water };
}

/** The Sacred Lantern: a tall stone lantern (tōrō-like, but square and stout) with a glowing core. */
export function sacredLantern() {
  const stone = new TGeo(), core = new TGeo(), wood = new TGeo();
  stone.aabb([-1.3, 0, -1.3], [2.6, 0.35, 2.6]);
  stone.aabb([-1.0, 0.35, -1.0], [2.0, 0.3, 2.0]);
  stone.aabb([-0.32, 0.65, -0.32], [0.64, 1.6, 0.64]);
  stone.aabb([-0.85, 2.25, -0.85], [1.7, 0.22, 1.7]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) stone.aabb([sx * 0.6 - 0.11, 2.47, sz * 0.6 - 0.11], [0.22, 1.05, 0.22]);
  core.aabb([-0.45, 2.5, -0.45], [0.9, 0.95, 0.9]);
  // the cap: a stepped pyramid
  stone.aabb([-1.0, 3.52, -1.0], [2.0, 0.2, 2.0]);
  stone.box([0, 3.95, 0], [0.75, 0, 0], [0, 0.25, 0], [0, 0, 0.75]);
  stone.box([0, 4.35, 0], [0.32, 0, 0], [0, 0.18, 0], [0, 0, 0.32]);
  wood.aabb([-1.5, 0.3, 1.25], [3.0, 0.12, 0.25]);
  return { stone, core, wood };
}

/** Lantern post along the paths (save shrines use a stone version). */
export function lanternPost() {
  const wood = new TGeo(), core = new TGeo(), roof = new TGeo();
  wood.aabb([-0.09, 0, -0.09], [0.18, 2.3, 0.18], 0.6);
  wood.beam([0, 2.2, 0], [0.55, 2.2, 0], 0.08, 0.08);
  core.aabb([0.38, 1.6, -0.16], [0.32, 0.42, 0.32]);
  roof.box([0.54, 2.08, 0], [0.24, 0, 0], [0, 0.08, 0], [0, 0, 0.24]);
  wood.aabb([0.36, 1.55, -0.18], [0.36, 0.06, 0.36]);
  return { wood, core, roof };
}

export function shrine() {
  const stone = new TGeo(), core = new TGeo(), roof = new TGeo();
  stone.aabb([-0.7, 0, -0.7], [1.4, 0.25, 1.4]);
  stone.aabb([-0.22, 0.25, -0.22], [0.44, 0.9, 0.44]);
  stone.aabb([-0.5, 1.15, -0.5], [1.0, 0.14, 1.0]);
  core.aabb([-0.3, 1.29, -0.3], [0.6, 0.6, 0.6]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) stone.aabb([sx * 0.36 - 0.06, 1.29, sz * 0.36 - 0.06], [0.12, 0.6, 0.12]);
  roof.box([0, 2.05, 0], [0.62, 0, 0], [0, 0.18, 0], [0, 0, 0.62]);
  roof.box([0, 2.3, 0], [0.22, 0, 0], [0, 0.12, 0], [0, 0, 0.22]);
  return { stone, core, roof };
}

export function barrel(seed = 1) {
  const wood = new TGeo(), iron = new TGeo();
  wood.cylinder([0, 0, 0], [0, 0.45, 0], 0.36, 0.42, 12, 2, 2, 1);
  wood.cylinder([0, 0.45, 0], [0, 0.9, 0], 0.42, 0.36, 12, 2, 2, 1);
  wood.aabb([-0.34, 0.88, -0.34], [0.68, 0.03, 0.68]);
  for (const y of [0.15, 0.75]) iron.cylinder([0, y, 0], [0, y + 0.06, 0], 0.4, 0.4, 12, 1);
  void seed;
  return { wood, iron };
}

export function crate() {
  const wood = new TGeo(), dark = new TGeo();
  wood.aabb([-0.4, 0, -0.4], [0.8, 0.8, 0.8], 0.8);
  for (const y of [0.02, 0.7]) for (const s of [-1, 1]) dark.aabb([-0.42, y, s * 0.4 - (s > 0 ? 0 : 0.04)], [0.84, 0.08, 0.04]);
  return { wood, dark };
}

export function haystack(seed = 3) {
  const hay = new TGeo();
  const R = rng(seed);
  const N = 14, M = 8;
  const base = hay.positions.length / 3;
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const th = (j / M) * Math.PI * 0.5, ph = (i / N) * Math.PI * 2;
      const r = 1.2 * Math.cos(th) * (0.95 + R() * 0.08), y = 1.7 * Math.sin(th);
      hay.vert([Math.cos(ph) * r, y, Math.sin(ph) * r], [Math.cos(ph) * Math.cos(th), Math.sin(th) + 0.3, Math.sin(ph) * Math.cos(th)], [i / N * 3, j / M * 2]);
    }
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const a = base + j * (N + 1) + i, b = a + N + 1;
      hay.indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return { hay };
}

/** Plank bridge along z from z0 to z1 at x = 0, deck height h above its ends (arched). */
export function bridge(len = 18, width = 3.2, arch = 0.9) {
  const wood = new TGeo(), dark = new TGeo();
  const N = Math.round(len / 0.35);
  const yAt = (t) => arch * Math.sin(t * Math.PI);
  for (let k = 0; k < N; k++) {
    const t = (k + 0.5) / N, z = -len / 2 + t * len;
    const y = yAt(t);
    wood.beam([-width / 2 - (k % 3 === 0 ? 0.05 : 0), y, z], [width / 2 + (k % 4 === 1 ? 0.05 : 0), y, z], 0.3, 0.08);
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 12; k++) {
      const t0 = k / 12, t1 = (k + 1) / 12;
      const z0 = -len / 2 + t0 * len, z1 = -len / 2 + t1 * len;
      dark.beam([s * (width / 2 - 0.1), yAt(t0) - 0.12, z0], [s * (width / 2 - 0.1), yAt(t1) - 0.12, z1], 0.16, 0.2);
      dark.beam([s * width / 2, yAt(t0) + 0.95, z0], [s * width / 2, yAt(t1) + 0.95, z1], 0.1, 0.1);
    }
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, z = -len / 2 + t * len, y = yAt(t);
      dark.aabb([s * width / 2 - 0.07, y - 1.6, z - 0.07], [0.14, 2.65, 0.14], 0.5);
    }
  }
  return { wood, dark };
}

/** A treasure chest: base + lid (closed and open lid variants). Origin = centre bottom, front = +z. */
export function chest() {
  const wood = new TGeo(), metal = new TGeo(), lidClosed = new TGeo(), lidOpen = new TGeo();
  wood.aabb([-0.45, 0, -0.3], [0.9, 0.45, 0.6]);
  for (const x of [-0.42, 0.34]) metal.aabb([x, 0, -0.32], [0.08, 0.47, 0.64]);
  metal.aabb([-0.07, 0.28, 0.3], [0.14, 0.16, 0.04]);
  const lid = (g, open) => {
    const N = 6;
    const p = (a, r = 1) => {
        const zz = Math.cos(a) * 0.3 * r, yy = Math.sin(a) * 0.2 * r;
        if (!open) return [zz, 0.45 + yy];
        // hinge at the back top edge (z = -0.3, y = 0.45), rotated ~105°
        const rz = zz + 0.3, ry = yy;
        const ang = -1.85;
        return [-0.3 + rz * Math.cos(ang) - ry * Math.sin(ang), 0.45 + rz * Math.sin(ang) * -1 + ry * Math.cos(ang)];
    };
    for (let k = 0; k < N; k++) {
      const a0 = (k / N) * Math.PI, a1 = ((k + 1) / N) * Math.PI;
      const [z0, y0] = p(a0), [z1, y1] = p(a1);
      g.beam([-0.45, y0, z0], [0.45, y0, z0], 0.01, 0.01);
      g.card([-0.46, y0, z0], [-0.46, y1, z1], [0.46, y1, z1], [0.46, y0, z0], [0, y0 - 0.45, z0], [0, y1 - 0.45, z1], [0, y1 - 0.45, z1], [0, y0 - 0.45, z0], undefined, true);
    }
    for (const x of [-0.46, 0.46]) {
      const pts = [];
      for (let k = 0; k <= N; k++) pts.push(p((k / N) * Math.PI));
      const c = p(0, 0);
      for (let k = 0; k < N; k++) g.tri([x, c[1], c[0]], [x, pts[k][1], pts[k][0]], [x, pts[k + 1][1], pts[k + 1][0]], [x > 0 ? 1 : -1, 0, 0]);
    }
  };
  lid(lidClosed, false);
  lid(lidOpen, true);
  return { wood, metal, lidClosed, lidOpen };
}

export function signpost() {
  const wood = new TGeo(), board = new TGeo();
  wood.aabb([-0.07, 0, -0.07], [0.14, 2.0, 0.14], 0.6);
  board.box([0.35, 1.65, 0.1], [0.55, 0, 0], [0, 0.16, 0], [0, 0, 0.04]);
  board.box([-0.3, 1.3, 0.1], [0.5, 0, 0], [0, 0.15, 0], [0, 0, 0.04]);
  return { wood, board };
}

/** A weathered boulder (squashed noisy sphere). */
export function boulder(seed = 4, size = 1.4) {
  const rock = new TGeo();
  const W = 10, H = 7;
  const base = rock.positions.length / 3;
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= W; i++) {
      const th = (j / H) * Math.PI, ph = (i / W) * Math.PI * 2;
      const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      const k = 0.75 + fbm(d[0] * 1.3 + seed, d[2] * 1.3 + d[1], { seed, octaves: 3 }) * 0.5;
      rock.vert([d[0] * size * k, d[1] * size * 0.62 * k + size * 0.25, d[2] * size * k * 0.9], d, [i / W * 2, j / H]);
    }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const a = base + j * (W + 1) + i, b = a + W + 1;
      rock.indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return { rock };
}

/** Ruins: a broken column (height h). */
export function pillar(h = 4, seed = 1, broken = true) {
  const stone = new TGeo(), moss = new TGeo();
  const R = rng(seed);
  stone.aabb([-0.75, 0, -0.75], [1.5, 0.35, 1.5]);
  stone.cylinder([0, 0.35, 0], [0, h, 0], 0.5, 0.45, 10, 3, 2, 2);
  if (!broken) stone.aabb([-0.7, h, -0.7], [1.4, 0.35, 1.4]);
  else {
    // a jagged top
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      stone.box([Math.cos(a) * 0.28, h + R() * 0.3, Math.sin(a) * 0.28], [0.16, 0, 0], [0, 0.18 + R() * 0.15, 0], [0, 0, 0.16]);
    }
  }
  moss.aabb([-0.78, 0.3, -0.78], [1.56, 0.08, 1.56]);
  return { stone, moss };
}

/** A ruined arch (two legs + a beam) spanning `span` metres along x. */
export function arch(span = 5, h = 4.5) {
  const stone = new TGeo();
  for (const s of [-1, 1]) {
    stone.aabb([s * span / 2 - 0.6, 0, -0.6], [1.2, h, 1.2], 1.2);
    stone.aabb([s * span / 2 - 0.75, 0, -0.75], [1.5, 0.4, 1.5]);
  }
  const N = 9;
  for (let k = 0; k < N; k++) {
    const t0 = k / N, t1 = (k + 1) / N;
    const x0 = -span / 2 + t0 * span, x1 = -span / 2 + t1 * span;
    const y0 = h + Math.sin(t0 * Math.PI) * 1.1, y1 = h + Math.sin(t1 * Math.PI) * 1.1;
    stone.beam([x0, y0, 0], [x1, y1, 0], 1.1, 0.8);
  }
  return { stone };
}

/** Wide steps (along -z going up), `n` steps of `rise` × `run`, width w. Origin at the bottom front edge centre. */
export function steps(n = 6, rise = 0.35, run = 0.8, w = 6) {
  const stone = new TGeo();
  for (let k = 0; k < n; k++) stone.aabb([-w / 2, 0, -(k + 1) * run], [w, (k + 1) * rise, run], 1.1);
  return { stone };
}

/** The sanctum brazier: a ring of stone + a great bowl (the boss arena centre). */
export function brazier() {
  const stone = new TGeo(), core = new TGeo();
  stone.cylinder([0, 0, 0], [0, 0.4, 0], 2.2, 2.2, 16, 1, 3, 1);
  stone.cylinder([0, 0.4, 0], [0, 1.6, 0], 0.55, 0.45, 10, 2);
  stone.cylinder([0, 1.6, 0], [0, 2.3, 0], 0.5, 1.35, 14, 2);
  core.cylinder([0, 2.25, 0], [0, 2.32, 0], 1.25, 1.2, 14, 1);
  return { stone, core };
}

/** Flat quad (y up) for blob shadows: x, z in -0.5..0.5. */
export function groundQuad() {
  const g = new TGeo();
  g.card([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], false);
  return g;
}

/** Billboard quad: x -0.5..0.5, y 0..1, facing +z, uv 0..1. */
export function spriteQuad() {
  const g = new TGeo();
  g.card([-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], false);
  return g;
}

export { rotY, add, mul };

/** A flat disc (cap) of `n` sides at height y (both windings). */
function disc(g, cx, y, cz, r, n = 14) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2;
    const p0 = [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r], p1 = [cx + Math.cos(b) * r, y, cz + Math.sin(b) * r];
    g.tri([cx, y, cz], p1, p0, [0, 1, 0]);
    g.tri([cx, y, cz], p0, p1, [0, 1, 0]);
  }
}

/** A castle curtain wall along x (centre at the origin): crenellated top (some merlons fallen), a plinth, moss. */
export function castleWall(len = 10, h = 5, thick = 1.6, seed = 1) {
  const stone = new TGeo(), moss = new TGeo(), dark = new TGeo();
  const R = rng(seed);
  stone.aabb([-len / 2, -6, -thick / 2], [len, h + 6, thick], 1.6);
  stone.aabb([-len / 2 - 0.12, -1.5, -thick / 2 - 0.3], [len + 0.24, 1.9, thick + 0.6], 1.6);
  const n = Math.max(2, Math.floor(len / 1.25));
  for (let k = 0; k < n; k++) {
    if (R() < 0.2) continue;
    const x = -len / 2 + ((k + 0.5) * len) / n;
    const mh = R() < 0.15 ? 0.4 : 0.75;
    stone.aabb([x - 0.34, h, -thick / 2], [0.68, mh, thick], 1.2);
  }
  moss.aabb([-len / 2, h - 0.04, -thick / 2 - 0.02], [len, 0.1, thick + 0.04]);
  for (let k = 1; k < n; k += 3) {
    const x = -len / 2 + (k * len) / n;
    dark.aabb([x - 0.09, h * 0.45, thick / 2 + 0.005], [0.18, 1.0, 0.03]);
  }
  return { stone, moss, dark };
}

/** A round tower with a crenellated crown, glowing window slits and (seed 1) a conical roof. */
export function tower(r = 2.4, h = 9, seed = 1) {
  const stone = new TGeo(), glass = new TGeo(), moss = new TGeo(), roof = new TGeo();
  stone.cylinder([0, -6, 0], [0, h, 0], r * 1.04, r * 0.94, 16, 6, 6, 2);
  stone.cylinder([0, h - 0.1, 0], [0, h + 0.7, 0], r * 1.12, r * 1.12, 16, 1, 6, 1);
  disc(stone, 0, h + 0.7, 0, r * 1.12, 16);
  const n = 12;
  for (let k = 0; k < n; k++) {
    if (seed > 1 && k % 5 === 2) continue;
    const a = (k / n) * Math.PI * 2;
    const c = [Math.cos(a) * r * 1.02, h + 1.1, Math.sin(a) * r * 1.02];
    stone.box(c, [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [0, 0.42, 0], [-Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36], 1);
  }
  moss.cylinder([0, -0.2, 0], [0, 0.5, 0], r * 1.06, r * 1.05, 16, 1, 6, 1);
  for (const [y, a] of [[h * 0.42, Math.PI / 2], [h * 0.72, Math.PI / 2 + 0.6], [h * 0.72, Math.PI / 2 - 0.7]]) {
    const c = [Math.cos(a) * r * 0.97, y, Math.sin(a) * r * 0.97];
    glass.box(c, [-Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18], [0, 0.5, 0], [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08]);
  }
  if (seed === 1) {
    roof.cylinder([0, h + 0.65, 0], [0, h + 0.65 + r * 1.6, 0], r * 1.18, 0.02, 16, 3, 6, 2);
    disc(roof, 0, h + 0.66, 0, r * 1.18, 16);
  }
  return { stone, glass, moss, roof };
}

/** A gatehouse: two square towers and an arched passage (passage centre at the origin, along z). */
export function gatehouse(span = 5, h = 7) {
  const stone = new TGeo(), dark = new TGeo(), wood = new TGeo();
  for (const s of [-1, 1]) {
    const cx = s * (span / 2 + 1.5);
    stone.aabb([cx - 1.5, -1.5, -2], [3, h + 1.5, 4], 1.6);
    for (let k = 0; k < 3; k++) stone.aabb([cx - 1.45 + k * 1.1, h, -2], [0.7, 0.8, 4], 1.2);
    dark.aabb([cx - 0.1, h * 0.55, 2.005], [0.2, 1.1, 0.03]);
  }
  stone.aabb([-span / 2, h - 2.4, -2], [span, 2.4, 4], 1.6);
  for (let k = 0; k < 4; k++) stone.aabb([-span / 2 + 0.3 + k * 1.3, h, -2], [0.7, 0.7, 4], 1.2);
  const N = 8;
  for (let k = 0; k < N; k++) {
    const t0 = k / N, t1 = (k + 1) / N;
    const x0 = -span / 2 + t0 * span, x1 = -span / 2 + t1 * span;
    const y0 = h - 1.5 - Math.sin(t0 * Math.PI) * 0.9, y1 = h - 1.5 - Math.sin(t1 * Math.PI) * 0.9;
    stone.beam([x0, y0 - 0.45, 0], [x1, y1 - 0.45, 0], 4, 0.5);
  }
  for (let k = 0; k < 6; k++) wood.aabb([-span / 2 + 0.4 + k * ((span - 0.8) / 5) - 0.05, h - 2.9, 1.7], [0.1, 1.2, 0.1]);
  return { stone, dark, wood };
}

/** A heraldic banner on a pole: pole + crossbar (wood), finial (metal), swallow-tailed cloth (uv 0..1, facing +z). */
export function banner(h = 4.6, w = 1.15, clothH = 2.4) {
  const wood = new TGeo(), cloth = new TGeo(), metal = new TGeo();
  wood.cylinder([0, 0, 0], [0, h, 0], 0.075, 0.06, 6, 1, 1, 2);
  wood.beam([-w / 2 - 0.12, h - 0.12, 0.09], [w / 2 + 0.12, h - 0.12, 0.09], 0.06, 0.06);
  metal.box([0, h + 0.12, 0], [0.09, 0, 0], [0, 0.14, 0], [0, 0, 0.09]);
  const NX = 4, NY = 10, top = h - 0.18;
  const vtx = [];
  for (let j = 0; j <= NY; j++) {
    const row = [];
    for (let i = 0; i <= NX; i++) {
      const u = i / NX, v = j / NY;
      const tail = j === NY ? (1 - Math.abs(u - 0.5) * 2) * 0.22 : 0; // swallow tail: the bottom centre is cut up
      const y = top - v * clothH + tail * clothH;
      row.push(cloth.vert([-w / 2 + u * w, y, 0.13], [0, 0, 1], [u, 1 - v + tail]));
    }
    vtx.push(row);
  }
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const a = vtx[j][i], b = vtx[j][i + 1], c = vtx[j + 1][i], d = vtx[j + 1][i + 1];
      cloth.indices.push(a, c, b, b, c, d);
    }
  return { wood, cloth, metal };
}

/** A standing torch: wooden pole, iron basket, a flame core (the fire itself is particles). */
export function torch(h = 2.2) {
  const wood = new TGeo(), iron = new TGeo(), core = new TGeo();
  wood.cylinder([0, 0, 0], [0, h, 0], 0.08, 0.06, 6, 1, 1, 2);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    iron.beam([Math.cos(a) * 0.08, h - 0.05, Math.sin(a) * 0.08], [Math.cos(a) * 0.2, h + 0.32, Math.sin(a) * 0.2], 0.035, 0.035);
  }
  iron.cylinder([0, h + 0.28, 0], [0, h + 0.32, 0], 0.21, 0.21, 8, 1);
  core.cylinder([0, h + 0.02, 0], [0, h + 0.26, 0], 0.08, 0.15, 8, 1);
  disc(core, 0, h + 0.26, 0, 0.15, 8);
  return { wood, iron, core };
}

/** A campfire (Campfire Talk at the shrines): a ring of stones, four logs leaning into a cone, an ember core (the flames are particles). */
export function campfire() {
  const wood = new TGeo(), stone = new TGeo(), core = new TGeo();
  const r = rng(77);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + r() * 0.2;
    const s = 0.16 + r() * 0.08;
    stone.aabb([Math.cos(a) * 0.62 - s / 2, 0, Math.sin(a) * 0.62 - s / 2], [s, s * (0.7 + r() * 0.4), s]);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    wood.cylinder([Math.cos(a) * 0.48, 0.03, Math.sin(a) * 0.48], [Math.cos(a) * 0.05, 0.5, Math.sin(a) * 0.05], 0.065, 0.05, 6, 1, 1, 2);
  }
  for (let k = 0; k < 2; k++) {
    const a = k * 1.7 + 0.9;
    wood.cylinder([Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42], [-Math.cos(a) * 0.42, 0.06, -Math.sin(a) * 0.42], 0.06, 0.06, 6, 1, 1, 2);
  }
  core.cylinder([0, 0.01, 0], [0, 0.12, 0], 0.32, 0.22, 10, 1);
  disc(core, 0, 0.12, 0, 0.22, 10);
  return { wood, stone, core };
}
