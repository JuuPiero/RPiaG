// Painted (gouache-like) procedural textures of the Windy Hill sample: tileable ground layers made of brush
// strokes, stylized grass / flower cards, the foliage atlas, toon ramps, painted cumulus clouds and the sky
// panorama. Colors are sRGB values (written as is into the PNGs).
import { Img } from './textures.mjs';
import { fbm, rng, clamp, mix, smooth } from './noise.mjs';

const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** One soft elongated dab (an ellipse along `angle`), straight-alpha "over" blended; wraps for tileable textures. */
export function stroke(img, cx, cy, len, wid, angle, col, alpha = 1, wrap = true, hard = 3) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const ext = Math.max(len, wid) + 1;
  for (let y = Math.floor(cy - ext); y <= Math.ceil(cy + ext); y++)
    for (let x = Math.floor(cx - ext); x <= Math.ceil(cx + ext); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const u = (dx * c + dy * s) / len, v = (-dx * s + dy * c) / wid;
      const d = u * u + v * v;
      if (d >= 1) continue;
      img.blend(x, y, col[0], col[1], col[2], clamp((1 - d) * hard) * alpha, wrap);
    }
}

/** A tileable layer: a low-frequency base of two colors, then thousands of strokes picked from a palette. */
function paintedLayer({ seed, size = 512, base, strokes, angle = -0.35, spread = 0.5, len = [7, 16], wid = [2, 4.5], alpha = [0.35, 0.7], palette, extra }) {
  const R = rng(seed);
  const img = new Img(size, size);
  const P = 6;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * P, (y / size) * P, { seed, period: P, octaves: 4 });
      const c = mix3(base[0], base[1], smooth(0.3, 0.7, n));
      img.set(x, y, c[0], c[1], c[2], 1);
    }
  for (let k = 0; k < strokes; k++) {
    const x = R() * size, y = R() * size;
    // big patches of the palette: the color follows a low-frequency field, then a random pick near it
    const f = fbm((x / size) * 4, (y / size) * 4, { seed: seed + 7, period: 4, octaves: 2 });
    const i = Math.min(palette.length - 1, Math.max(0, Math.floor(f * palette.length + (R() - 0.5) * 1.6)));
    const col = palette[i];
    stroke(img, x, y, len[0] + R() * (len[1] - len[0]), wid[0] + R() * (wid[1] - wid[0]), angle + (R() - 0.5) * spread * 2, col, alpha[0] + R() * (alpha[1] - alpha[0]));
  }
  extra?.(img, R);
  return img;
}

export const meadowGrass = () =>
  paintedLayer({
    seed: 101,
    base: [[0.32, 0.55, 0.2], [0.41, 0.63, 0.24]],
    strokes: 5200,
    palette: [[0.23, 0.46, 0.17], [0.3, 0.54, 0.19], [0.38, 0.61, 0.22], [0.46, 0.67, 0.26], [0.55, 0.73, 0.3]],
  });

export const lushGrass = () =>
  paintedLayer({
    seed: 131,
    base: [[0.17, 0.38, 0.15], [0.24, 0.46, 0.17]],
    strokes: 5200,
    palette: [[0.12, 0.3, 0.15], [0.17, 0.37, 0.16], [0.23, 0.45, 0.18], [0.3, 0.52, 0.2]],
  });

export const pathGround = () =>
  paintedLayer({
    seed: 151,
    base: [[0.7, 0.58, 0.4], [0.78, 0.67, 0.47]],
    strokes: 2600,
    angle: 0,
    spread: 1.6,
    len: [5, 11],
    wid: [2.5, 5],
    palette: [[0.6, 0.48, 0.33], [0.7, 0.58, 0.4], [0.8, 0.7, 0.5], [0.86, 0.78, 0.6]],
    extra: (img, R) => {
      for (let k = 0; k < 260; k++) {
        const r = 1.2 + R() * 2.6, x = R() * img.w, y = R() * img.h;
        img.disc(x + 0.6, y + 0.8, r, 0.5, 0.42, 0.33, 0.5, true);
        img.disc(x, y, r, 0.86, 0.8, 0.68, 0.85, true);
      }
    },
  });

export const cliffGround = () =>
  paintedLayer({
    seed: 171,
    base: [[0.52, 0.5, 0.5], [0.62, 0.59, 0.55]],
    strokes: 3400,
    angle: Math.PI / 2,
    spread: 0.35,
    len: [8, 18],
    wid: [3, 6],
    palette: [[0.42, 0.42, 0.48], [0.5, 0.49, 0.5], [0.6, 0.57, 0.53], [0.7, 0.66, 0.58], [0.46, 0.52, 0.4]],
  });

/** Stylized grass clump card (transparent background): thick tapered blades, dark base → bright tips, a lit and a shaded half. */
export function grassCard(seed, { blades = 22, flowers = null, tall = 1 } = {}) {
  const W = 256, H = 256;
  const R = rng(seed);
  const img = new Img(W, H);
  for (let i = 0; i < W * H; i++) img.d[i * 4 + 3] = 0;
  for (let k = 0; k < blades; k++) {
    const x0 = 24 + R() * (W - 48);
    const len = (H - 12) * (0.45 + R() * 0.55) * tall;
    const w0 = 4 + R() * 5;
    const bend = (R() - 0.5) * 70 + (x0 - W / 2) * 0.25;
    const tone = R();
    const baseC = mix3([0.13, 0.33, 0.14], [0.2, 0.42, 0.16], tone);
    const tipC = mix3([0.48, 0.72, 0.28], [0.64, 0.8, 0.36], tone);
    for (let yy = 0; yy < len; yy++) {
      const t = yy / len;
      const cx = x0 + bend * t * t;
      const hw = w0 * Math.pow(1 - t, 0.75) + 0.3;
      const y = H - 1 - yy;
      const col = mix3(baseC, tipC, Math.pow(t, 0.8));
      for (let x = Math.floor(cx - hw - 1); x <= Math.ceil(cx + hw + 1); x++) {
        const d = x + 0.5 - cx;
        const cov = clamp(hw + 0.5 - Math.abs(d));
        if (cov <= 0) continue;
        // left half lit, right half a little darker (a painted fold along the blade)
        const sh = d < 0 ? 1.06 : 0.86;
        img.blend(x, y, col[0] * sh, col[1] * sh, col[2] * sh, cov);
      }
    }
    if (flowers && R() < 0.75) {
      const cx = x0 + bend, cy = H - 1 - len;
      const [pr, pg, pb] = flowers[Math.floor(R() * flowers.length)];
      const r = 5 + R() * 3;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2 + R();
        img.disc(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7, r * 0.62, pr, pg, pb, 1);
      }
      img.disc(cx, cy, r * 0.42, 0.98, 0.82, 0.25, 1);
    }
  }
  return img;
}

/**
 * Foliage atlas (512 x 256): left half = a fringe card (a lobed cluster of rounded leaf dabs, alpha-tested),
 * right half = the solid painted texture of the crown blobs (opaque).
 */
export function foliageAtlas(seed = 211) {
  const W = 512, H = 256;
  const R = rng(seed);
  const img = new Img(W, H);
  for (let i = 0; i < W * H; i++) img.d[i * 4 + 3] = 0;
  const leafCols = [[0.32, 0.56, 0.19], [0.4, 0.64, 0.22], [0.48, 0.7, 0.25], [0.27, 0.5, 0.18]];
  // fringe: dabs inside a lobed disc
  for (let k = 0; k < 900; k++) {
    const a = R() * Math.PI * 2;
    const lobes = 0.78 + 0.16 * Math.sin(a * 7 + 1.3) + 0.06 * Math.sin(a * 13);
    const rr = Math.sqrt(R()) * 118 * lobes;
    const x = 128 + Math.cos(a) * rr, y = 128 + Math.sin(a) * rr;
    const c = leafCols[Math.floor(R() * leafCols.length)];
    stroke(img, x, y, 7 + R() * 7, 4 + R() * 3, a + (R() - 0.5) * 1.2, c, 1, false, 6);
  }
  // solid half: opaque base + dabs, painted tileable on its own then copied in
  const half = new Img(256, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const n = fbm(x / 64, y / 64, { seed, period: 4, octaves: 3 });
      const c = mix3([0.3, 0.54, 0.18], [0.42, 0.66, 0.23], n);
      half.set(x, y, c[0], c[1], c[2], 1);
    }
  for (let k = 0; k < 1400; k++) stroke(half, R() * 256, R() * 256, 6 + R() * 7, 3.5 + R() * 3, R() * Math.PI, leafCols[Math.floor(R() * leafCols.length)], 0.8, true, 5);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = (y * W + x + 256) * 4, j = (y * 256 + x) * 4;
    img.d[i] = half.d[j]; img.d[i + 1] = half.d[j + 1]; img.d[i + 2] = half.d[j + 2]; img.d[i + 3] = 1;
  }
  return img;
}

/** Bark: warm brown vertical strokes (tileable). */
export const barkPaint = () =>
  paintedLayer({
    seed: 191,
    size: 256,
    base: [[0.36, 0.26, 0.2], [0.44, 0.33, 0.24]],
    strokes: 1300,
    angle: Math.PI / 2,
    spread: 0.15,
    len: [10, 24],
    wid: [1.5, 3.5],
    palette: [[0.26, 0.19, 0.16], [0.36, 0.27, 0.2], [0.48, 0.37, 0.27], [0.56, 0.46, 0.34]],
  });

/** Grey paint noise (tileable) that the toon shader uses to vary flat colors like uneven gouache. */
export function paintNoise(seed = 231) {
  const S = 256, R = rng(seed);
  const img = new Img(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const n = fbm((x / S) * 4, (y / S) * 4, { seed, period: 4, octaves: 4 });
      img.set(x, y, n, n, n, 1);
    }
  for (let k = 0; k < 900; k++) {
    const v = 0.3 + R() * 0.45;
    stroke(img, R() * S, R() * S, 6 + R() * 12, 2 + R() * 3, R() * Math.PI, [v, v, v], 0.35);
  }
  return img;
}

/** A toon ramp (W x 1, linear values): `bands` = [[x, value]…] with soft steps of width `soft`. */
export function ramp(bands, soft = 0.02, W = 256) {
  const img = new Img(W, 1);
  for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / W;
    let v = bands[0][1];
    for (let k = 1; k < bands.length; k++) v = mix(v, bands[k][1], smooth(bands[k][0] - soft, bands[k][0] + soft, x));
    img.set(i, 0, v, v, v, 1);
  }
  return img;
}

// ---------------------------------------------------------------- clouds

/**
 * A painted cumulus in a W x H cell: overlapping puffs, each shaded as a sphere lit from `L` into three soft
 * tones (sunlit cream, soft white, lavender-blue shade), the frontmost puff wins; flat, darker base.
 */
export function cumulus(img, ox, oy, W, H, { seed, flat = false, L = [-0.4, 0.82, 0.42] }) {
  const R = rng(seed);
  const base = H * (flat ? 0.7 : 0.9);
  const cx = W / 2, hw = W * (flat ? 0.46 : 0.3);
  const top = H * (flat ? 0.34 : 0.86);
  const puffs = [];
  const N = flat ? 36 : 30;
  for (let k = 0; k < N; k++) {
    const x = cx + (R() * 2 - 1) * hw;
    const q = 1 - Math.pow(Math.abs(x - cx) / hw, 2);
    const hp = top * Math.pow(Math.max(0, q), 0.7) * (0.6 + R() * 0.4);
    const r = (flat ? 22 : 62) + R() * (flat ? 34 : 90) * (0.4 + 0.6 * q);
    // anywhere between the top of the column and the base: the body is filled
    const y = base - r * 0.5 - R() * Math.max(0, hp - r * 0.5);
    puffs.push({ x, y, r, z: q * 50 + R() * 30 + (base - y) * 0.15 });
  }
  // little wisps along the base
  for (let k = 0; k < 14; k++) {
    const x = cx + (R() * 2 - 1) * hw * 1.05;
    const r = 12 + R() * 20;
    puffs.push({ x, y: base - r * 0.5, r, z: -10 });
  }
  // fit the cloud into its cell (puffs reaching past the edges were cut straight)
  {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity;
    for (const p of puffs) {
      x0 = Math.min(x0, p.x - p.r);
      x1 = Math.max(x1, p.x + p.r);
      y0 = Math.min(y0, p.y - p.r);
    }
    const s = Math.min(1, (W - 16) / (x1 - x0), (base - 8) / (base - y0));
    const mx = (x0 + x1) / 2;
    for (const p of puffs) {
      p.x = W / 2 + (p.x - mx) * s;
      p.y = base - (base - p.y) * s;
      p.r *= s;
    }
  }
  const l = Math.hypot(...L);
  const Lx = L[0] / l, Ly = L[1] / l, Lz = L[2] / l;
  const lit = [1.0, 0.99, 0.95], mid = [0.89, 0.91, 0.97], shade = [0.64, 0.7, 0.87], deep = [0.55, 0.61, 0.8];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let best = null, bf = -Infinity, cov = 0;
      for (const p of puffs) {
        const dx = x + 0.5 - p.x, dy = y + 0.5 - p.y;
        if (Math.abs(dx) > p.r + 1 || Math.abs(dy) > p.r + 1) continue;
        const d = Math.hypot(dx, dy);
        const c = clamp(p.r + 0.5 - d);
        if (c <= 0) continue;
        cov = Math.max(cov, c);
        const f = p.z + Math.sqrt(Math.max(0, p.r * p.r - d * d));
        if (f > bf) [bf, best] = [f, p];
      }
      if (!best) continue;
      // flat bottom
      const bottom = clamp((base + 1.5 - (y + 0.5)) / 3);
      cov *= bottom;
      if (cov <= 0) continue;
      const nx = (x + 0.5 - best.x) / best.r, ny = -(y + 0.5 - best.y) / best.r;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const jitter = (fbm((ox + x) / 22, (oy + y) / 22, { seed: seed + 3, octaves: 3 }) - 0.5) * 0.22;
      const nl = nx * Lx + ny * Ly + nz * Lz + jitter;
      // the underside is in shade
      const under = smooth(base - top * 0.18, base, y);
      let c = mix3(shade, mid, smooth(0.14, 0.22, nl));
      c = mix3(c, lit, smooth(0.46, 0.52, nl));
      // a soft gradient inside each band
      c = c.map((v) => v * (0.96 + 0.06 * clamp(nl)));
      c = mix3(c, deep, under * 0.75);
      img.blend(ox + x, oy + y, c[0], c[1], c[2], cov);
    }
}

/** Cloud atlas: 2 x 4 cells of 1024 x 512 (cells 0-4 towering cumulus, 5-7 flat banks). */
export function cloudAtlas() {
  const img = new Img(2048, 2048);
  for (let i = 0; i < img.w * img.h; i++) img.d[i * 4 + 3] = 0;
  for (let k = 0; k < 8; k++) {
    const ox = (k % 2) * 1024, oy = Math.floor(k / 2) * 512;
    cumulus(img, ox, oy, 1024, 512, { seed: 301 + k * 17, flat: k >= 5 });
  }
  return img;
}

// ---------------------------------------------------------------- sky panorama

/**
 * Equirectangular sky (Skybox/Panoramic layout: u = 0.5 − atan2(−z, x) / 2π, row 0 = zenith): saturated blue
 * zenith → pale hazy horizon, a soft glow around the sun, layered blue mountain ranges along the horizon.
 * `sun` = direction the light comes from.
 */
export function skyPanorama(W, H, sun) {
  const img = new Img(W, H);
  const zen = [0.22, 0.46, 0.86], upper = [0.38, 0.62, 0.93], hor = [0.76, 0.87, 0.95], below = [0.66, 0.78, 0.86];
  const sl = Math.hypot(...sun);
  const s = sun.map((v) => v / sl);
  // mountain ranges: [base elevation, amplitude (degrees), noise scale, color, seed]
  const ranges = [
    [-0.4, 3.6, 5, [0.6, 0.72, 0.86], 401],
    [-0.6, 2.4, 9, [0.5, 0.64, 0.8], 411],
  ];
  for (let y = 0; y < H; y++) {
    const el = Math.PI / 2 - ((y + 0.5) / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = (0.5 - (x + 0.5) / W) * Math.PI * 2;
      const ce = Math.cos(el);
      const d = [Math.cos(lon) * ce, Math.sin(el), -Math.sin(lon) * ce];
      let c;
      if (el >= 0) {
        const e = el / (Math.PI / 2);
        c = mix3(mix3(hor, upper, smooth(0, 0.22, e)), zen, smooth(0.15, 0.85, e));
      } else c = mix3(hor, below, clamp(-el / 0.2));
      // warm glow around the sun
      const cs = d[0] * s[0] + d[1] * s[1] + d[2] * s[2];
      const g = Math.pow(Math.max(0, cs), 24) * 0.5 + Math.pow(Math.max(0, cs), 4) * 0.08;
      c = [c[0] + g * 1.0, c[1] + g * 0.95, c[2] + g * 0.8];
      // mountains (azimuth noise along a ring: periodic in lon)
      const deg = (el * 180) / Math.PI;
      for (const [b, amp, sc, col, seed] of ranges) {
        const a = (lon / (Math.PI * 2) + 0.5) * sc;
        const hgt = b + amp * Math.pow(fbm(a, seed * 0.01, { seed, period: sc, octaves: 5 }), 1.4) * 1.6;
        const m = clamp((hgt - deg) * (W / 360) * 1.2);
        if (m > 0) {
          // lighter toward the peaks (haze), a lit flank facing the sun
          const tone = clamp((deg - b) / (amp * 1.2));
          const mc = mix3(col, hor, 0.15 + tone * 0.25);
          c = mix3(c, mc, m);
        }
      }
      img.set(x, y, Math.min(1, c[0]), Math.min(1, c[1]), Math.min(1, c[2]), 1);
    }
  }
  return img;
}

/** Reeds card (256 x 256): tall thin blades, some bent over, a few brown cattail heads. */
export function reedCard(seed = 43) {
  const W = 256, H = 256;
  const R = rng(seed);
  const img = new Img(W, H);
  for (let i = 0; i < W * H; i++) img.d[i * 4 + 3] = 0;
  for (let k = 0; k < 26; k++) {
    const x0 = 40 + R() * (W - 80);
    const len = (H - 10) * (0.55 + R() * 0.45);
    const w0 = 2.2 + R() * 2.2;
    const bend = (R() - 0.5) * 40 + (x0 - W / 2) * 0.3;
    const tone = R();
    const baseC = mix3([0.14, 0.3, 0.16], [0.2, 0.38, 0.18], tone);
    const tipC = mix3([0.44, 0.62, 0.3], [0.58, 0.7, 0.34], tone);
    const cattail = R() < 0.3;
    for (let yy = 0; yy < len; yy++) {
      const t = yy / len;
      const cx = x0 + bend * t * t;
      const hw = (cattail ? 1.3 : w0 * Math.pow(1 - t, 0.6)) + 0.3;
      const col = mix3(baseC, tipC, Math.pow(t, 0.7));
      for (let x = Math.floor(cx - hw - 1); x <= Math.ceil(cx + hw + 1); x++) {
        const d = x + 0.5 - cx;
        const cov = clamp(hw + 0.5 - Math.abs(d));
        if (cov > 0) img.blend(x, H - 1 - yy, col[0] * (d < 0 ? 1.06 : 0.84), col[1] * (d < 0 ? 1.06 : 0.84), col[2] * (d < 0 ? 1.06 : 0.84), cov);
      }
    }
    if (cattail) {
      // a brown head a little below the tip: a rounded capsule, lit on the left
      const t = 0.84, cx = x0 + bend * t * t, cy = H - 1 - len * t;
      for (let s = -14; s <= 14; s++) {
        const y = cy + s, r = 4.2 * Math.sqrt(1 - (s / 15) ** 2);
        for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
          const d = x + 0.5 - cx, cov = clamp(r + 0.5 - Math.abs(d));
          if (cov > 0) img.blend(x, y, d < -1 ? 0.58 : 0.42, d < -1 ? 0.36 : 0.25, d < -1 ? 0.2 : 0.14, cov);
        }
      }
    }
  }
  return img;
}

/** Water noise (256 x 256, tiles, linear): r = soft large-scale noise, g = finer noise (two layers make the streak lines). */
export function waterNoise(seed = 251) {
  const S = 256;
  const img = new Img(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * 4, v = (y / S) * 4;
      const a = fbm(u, v, { seed, period: 4, octaves: 3 });
      const b = fbm(u * 2, v * 2, { seed: seed + 7, period: 8, octaves: 3 });
      img.set(x, y, a, b, 0.5, 1);
    }
  return img;
}
