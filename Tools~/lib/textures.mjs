// Procedural textures of the forest scene (tileable ground layers + their normal maps, grass / flower
// detail cards, needle and leaf cards for the trees, bark), written as PNG with sharp.
import { writePNG } from './png.mjs';
import { fbm, ridged, vnoise, hash2, rng, clamp, mix, smooth } from './noise.mjs';

export class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Float32Array(w * h * 4);
  }
  set(x, y, r, g, b, a = 1) {
    const i = (y * this.w + x) * 4;
    this.d[i] = r;
    this.d[i + 1] = g;
    this.d[i + 2] = b;
    this.d[i + 3] = a;
  }
  /** Straight-alpha "over" blend of a color with coverage `cov` at a pixel (wraps when `wrap`). */
  blend(x, y, r, g, b, cov, wrap = false) {
    if (wrap) {
      x = ((x % this.w) + this.w) % this.w;
      y = ((y % this.h) + this.h) % this.h;
    } else if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.d;
    const a0 = d[i + 3], a = cov + a0 * (1 - cov);
    if (a <= 0) return;
    d[i] = (r * cov + d[i] * a0 * (1 - cov)) / a;
    d[i + 1] = (g * cov + d[i + 1] * a0 * (1 - cov)) / a;
    d[i + 2] = (b * cov + d[i + 2] * a0 * (1 - cov)) / a;
    d[i + 3] = a;
  }
  /** Anti-aliased disc (coverage from the distance to the edge). */
  disc(cx, cy, rad, r, g, b, alpha = 1, wrap = false) {
    const x0 = Math.floor(cx - rad - 1), x1 = Math.ceil(cx + rad + 1), y0 = Math.floor(cy - rad - 1), y1 = Math.ceil(cy + rad + 1);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const cov = clamp(rad + 0.5 - dd) * alpha;
        if (cov > 0) this.blend(x, y, r, g, b, cov, wrap);
      }
  }
  async png(file, { flipAlphaBleed = true } = {}) {
    const { w, h, d } = this;
    const out = Buffer.alloc(w * h * 4);
    // colour of transparent texels = nearby opaque colour (no dark fringes once mipmapped)
    if (flipAlphaBleed) bleed(this);
    const lin = (v) => Math.round(clamp(v) * 255);
    for (let i = 0; i < w * h * 4; i++) out[i] = lin(d[i]);
    writePNG(file, w, h, out);
  }
  /** Opaque, lossy: for big baked maps. */
  async jpg(file, quality = 90) {
    const { w, h, d } = this, out = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(clamp(d[i * 4 + c]) * 255);
    throw new Error('jpg not supported');
  }
}

/** Spreads opaque colours into transparent texels (a few dilation passes). */
function bleed(img) {
  const { w, h, d } = img;
  for (let pass = 0; pass < 6; pass++) {
    const src = d.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (src[i + 3] > 0.02) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (let k = -1; k <= 1; k++)
          for (let l = -1; l <= 1; l++) {
            const xx = x + l, yy = y + k;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const j = (yy * w + xx) * 4;
            if (src[j + 3] > 0.02) {
              r += src[j];
              g += src[j + 1];
              b += src[j + 2];
              n++;
            }
          }
        if (n) {
          d[i] = r / n;
          d[i + 1] = g / n;
          d[i + 2] = b / n;
          d[i + 3] = 0.015; // marks it filled for the next pass, still invisible
        }
      }
  }
  for (let i = 3; i < d.length; i += 4) if (d[i] < 0.02) d[i] = 0;
}

/** Tangent-space normal map (OpenGL: +Y up) of a tileable height field. */
export function normalMap(height, w, h, strength) {
  const img = new Img(w, h);
  const at = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      // image rows go down: +v (up) is -y
      const dy = (at(x, y - 1) - at(x, y + 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      img.set(x, y, (-dx / l) * 0.5 + 0.5, (-dy / l) * 0.5 + 0.5, 1 / l * 0.5 + 0.5, 1);
    }
  return img;
}

const S = 512;
const P = 8; // noise period (cells over the texture) for tiling

/** Lush grass ground: blade-like streaks and patches of lighter / yellower green. */
export function grassGround() {
  const img = new Img(S, S), hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * P, v = (y / S) * P;
      const big = fbm(u * 0.5, v * 0.5, { seed: 3, period: P / 2, octaves: 3 });
      const fine = fbm(u * 8, v * 8, { seed: 5, period: P * 8, octaves: 2 });
      const blades = vnoise(u * 40, v * 10, 9, P * 40) * 0.6 + vnoise(u * 12, v * 48, 11, P * 12) * 0.4;
      const t = clamp(blades * 0.7 + fine * 0.3);
      const dry = smooth(0.55, 0.8, big);
      const r = mix(0.12, 0.3, t) + dry * 0.1, g = mix(0.27, 0.52, t) + dry * 0.05, b = mix(0.05, 0.12, t);
      img.set(x, y, r, g, b);
      hgt[y * S + x] = t;
    }
  return { albedo: img, normal: normalMap(hgt, S, S, 2.2) };
}

/** Forest floor: dark soil with moss patches and leaf litter. */
export function forestFloor() {
  const img = new Img(S, S), hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * P, v = (y / S) * P;
      const moss = smooth(0.45, 0.62, fbm(u, v, { seed: 21, period: P, octaves: 4 }));
      const n = fbm(u * 6, v * 6, { seed: 23, period: P * 6, octaves: 3 });
      const soil = [mix(0.13, 0.22, n), mix(0.09, 0.15, n), mix(0.05, 0.08, n)];
      const mossC = [mix(0.1, 0.2, n), mix(0.22, 0.34, n), mix(0.05, 0.08, n)];
      img.set(x, y, mix(soil[0], mossC[0], moss), mix(soil[1], mossC[1], moss), mix(soil[2], mossC[2], moss));
      hgt[y * S + x] = n * 0.6 + moss * 0.3;
    }
  // leaf litter: small elongated leaves and twigs
  const R = rng(77);
  for (let k = 0; k < 2600; k++) {
    const cx = R() * S, cy = R() * S, len = 3 + R() * 5, ang = R() * Math.PI;
    const tone = R();
    const c = tone < 0.5 ? [0.36 + R() * 0.15, 0.2 + R() * 0.1, 0.06] : tone < 0.8 ? [0.25, 0.17 + R() * 0.08, 0.07] : [0.4, 0.33, 0.1];
    for (let t = -1; t <= 1; t += 0.2) {
      const px = cx + Math.cos(ang) * len * t, py = cy + Math.sin(ang) * len * t;
      const rad = (1 - t * t) * 1.6 + 0.3;
      img.disc(px, py, rad, c[0], c[1], c[2], 0.9, true);
      const ix = ((Math.round(px) % S) + S) % S, iy = ((Math.round(py) % S) + S) % S;
      hgt[iy * S + ix] += 0.15;
    }
  }
  return { albedo: img, normal: normalMap(hgt, S, S, 3) };
}

/** Packed dirt with pebbles (paths). */
export function dirtGround() {
  const img = new Img(S, S), hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * P, v = (y / S) * P;
      const n = fbm(u * 2, v * 2, { seed: 41, period: P * 2, octaves: 5 });
      const f = vnoise(u * 30, v * 30, 43, P * 30);
      img.set(x, y, mix(0.3, 0.44, n) + f * 0.04, mix(0.22, 0.32, n) + f * 0.03, mix(0.14, 0.2, n) + f * 0.02);
      hgt[y * S + x] = n * 0.5 + f * 0.1;
    }
  const R = rng(91);
  for (let k = 0; k < 900; k++) {
    const cx = R() * S, cy = R() * S, rad = 1 + R() * 3.5, g = 0.35 + R() * 0.25;
    img.disc(cx, cy, rad, g, g * 0.95, g * 0.88, 1, true);
    img.disc(cx - rad * 0.3, cy - rad * 0.3, rad * 0.5, g + 0.12, g + 0.1, g + 0.08, 0.6, true);
    for (let yy = -rad; yy <= rad; yy++)
      for (let xx = -rad; xx <= rad; xx++) {
        const dd = Math.hypot(xx, yy) / rad;
        if (dd > 1) continue;
        const ix = ((Math.round(cx + xx) % S) + S) % S, iy = ((Math.round(cy + yy) % S) + S) % S;
        hgt[iy * S + ix] += Math.sqrt(1 - dd * dd) * rad * 0.15;
      }
  }
  return { albedo: img, normal: normalMap(hgt, S, S, 2) };
}

/** Grey rock with cracks and lichen. */
export function rockGround() {
  const img = new Img(S, S), hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * P, v = (y / S) * P;
      const r = ridged(u * 1.5, v * 1.5, { seed: 61, period: P * 1.5, octaves: 5 });
      const n = fbm(u * 3, v * 3, { seed: 63, period: P * 3, octaves: 4 });
      const lichen = smooth(0.6, 0.75, fbm(u * 2, v * 2, { seed: 65, period: P * 2 }));
      const g = mix(0.32, 0.55, n) * (0.55 + r * 0.45);
      img.set(x, y, mix(g, 0.42, lichen * 0.5), mix(g, 0.46, lichen * 0.5), mix(g * 1.02, 0.25, lichen * 0.5));
      hgt[y * S + x] = r * 0.7 + n * 0.3;
    }
  return { albedo: img, normal: normalMap(hgt, S, S, 5) };
}

/** Grass detail card: a tuft of curved blades, alpha cut out (bottom of the card = image bottom). */
export function grassCard(seed = 1, { flowers = 0, tall = 1 } = {}) {
  const W = 256, H = 256;
  const img = new Img(W, H);
  const R = rng(seed);
  const n = 38;
  for (let k = 0; k < n; k++) {
    const x0 = W * (0.1 + R() * 0.8);
    const height = H * (0.45 + R() * 0.52) * tall;
    const lean = (R() - 0.5) * W * 0.5;
    const width = 2.2 + R() * 3.2;
    const shade = R();
    for (let t = 0; t <= 1; t += 0.004) {
      const px = x0 + lean * t * t, py = H - 1 - height * t;
      const rad = width * (1 - t) + 0.4;
      const g = mix(0.16, 0.62, t) * (0.75 + shade * 0.35);
      img.disc(px, py, rad, g * 0.55, g, g * 0.22, 1);
    }
  }
  for (let k = 0; k < flowers; k++) {
    const x = W * (0.15 + R() * 0.7), y = H * (0.08 + R() * 0.35);
    const yellow = R() < 0.4;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      img.disc(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 3.4, yellow ? 1 : 0.97, yellow ? 0.85 : 0.96, yellow ? 0.25 : 0.95, 1);
    }
    img.disc(x, y, 2.6, 1, 0.75, 0.15, 1);
  }
  return img;
}

/** Fern frond card (bottom = image bottom): arching fronds of small leaflets. */
export function fernCard() {
  const W = 512, H = 256;
  const img = new Img(W, H);
  const R = rng(5);
  for (let f = 0; f < 7; f++) {
    const side = f / 6 - 0.5;
    const len = 0.75 + R() * 0.25;
    for (let t = 0; t <= 1; t += 0.003) {
      // arch: up then out and down
      const ang = Math.PI / 2 - side * 2.4 * t - side * 0.2;
      const px = W / 2 + side * W * 0.8 * t * len + Math.cos(ang) * 0;
      const py = H - 1 - H * 0.95 * len * Math.sin(Math.PI * 0.85 * t) * (1 - Math.abs(side) * 0.6);
      img.disc(px, py, 1.4 * (1 - t) + 0.6, 0.12, 0.26, 0.06, 1);
      if (Math.round(t * 333) % 9 === 0 && t > 0.05) {
        const ll = 26 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + 4;
        for (const s of [-1, 1])
          for (let q = 0; q <= 1; q += 0.04) {
            const lx = px + s * ll * q * 0.9, ly = py - ll * q * 0.35 + ll * q * q * 0.3;
            img.disc(lx, ly, 3.2 * (1 - q) + 0.8, mix(0.12, 0.3, q), mix(0.32, 0.55, q), mix(0.06, 0.1, q), 1);
          }
      }
    }
  }
  return img;
}

/** Conifer branch card: a twig along +x with dense needles (texture u = along the branch). */
export function needleCard() {
  const W = 512, H = 256;
  const img = new Img(W, H);
  const R = rng(13);
  const mainY = H / 2;
  // sub-branches
  for (let b = 0; b < 16; b++) {
    const x0 = W * (0.05 + (b / 16) * 0.85);
    const dir = b % 2 ? 1 : -1;
    const len = H * (0.42 * (1 - b / 20) + 0.08) * (0.8 + R() * 0.4);
    const ang = (dir * (0.55 + R() * 0.3));
    for (let t = 0; t <= 1; t += 0.01) {
      const px = x0 + Math.cos(ang) * 0 + t * len * 0.55, py = mainY + dir * t * len;
      for (let k = 0; k < 6; k++) {
        const na = ang + (R() - 0.5) * 2.4;
        const nl = 10 + R() * 8;
        for (let q = 0; q <= 1; q += 0.12) img.disc(px + Math.cos(na) * nl * q, py + Math.sin(na) * nl * q * dir, 1.9, 0.05 + R() * 0.06, 0.2 + R() * 0.14, 0.08 + R() * 0.05, 0.95);
      }
    }
  }
  for (let t = 0; t <= 1; t += 0.002) img.disc(W * 0.02 + t * W * 0.95, mainY, 3 * (1 - t) + 1, 0.22, 0.15, 0.08, 1);
  for (let t = 0; t <= 1; t += 0.003) {
    const px = W * 0.02 + t * W * 0.95;
    for (let k = 0; k < 3; k++) {
      const na = (R() - 0.5) * Math.PI * 2, nl = 12 + R() * 10;
      for (let q = 0; q <= 1; q += 0.12) img.disc(px + Math.cos(na) * nl * q, mainY + Math.sin(na) * nl * q, 1.3, 0.06 + R() * 0.06, 0.22 + R() * 0.15, 0.09, 0.95);
    }
  }
  return img;
}

/** Broadleaf cluster card: many overlapping leaves around the centre. */
export function leafCard(seed = 7, hue = 0) {
  const W = 512, H = 512;
  const img = new Img(W, H);
  const R = rng(seed);
  for (let k = 0; k < 230; k++) {
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * W * 0.41;
    const cx = W / 2 + Math.cos(a) * rr, cy = H / 2 + Math.sin(a) * rr;
    const ang = a + (R() - 0.5) * 1.2;
    const len = 26 + R() * 22, wid = len * 0.42;
    const tone = R();
    const base = [mix(0.12, 0.3, tone) + hue * 0.12, mix(0.3, 0.55, tone) + hue * 0.04, mix(0.06, 0.12, tone)];
    for (let t = -1; t <= 1; t += 0.04) {
      const w = wid * Math.pow(1 - t * t, 0.7);
      const px = cx + Math.cos(ang) * len * t * 0.5, py = cy + Math.sin(ang) * len * t * 0.5;
      // lighter along the midrib
      img.disc(px, py, w * 0.5, base[0], base[1], base[2], 1);
      img.disc(px, py, Math.max(0.6, w * 0.08), base[0] + 0.12, base[1] + 0.14, base[2] + 0.05, 0.8);
    }
  }
  return img;
}

/** Bark: vertical furrows (u around, v up). */
export function barkTexture(dark = 0) {
  const W = 256, H = 512, hgt = new Float32Array(W * H);
  const img = new Img(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = (x / W) * 8, v = (y / H) * 4;
      const fur = ridged(u * 1.2, v * 0.25, { seed: 101, period: 8 * 1.2, octaves: 4 });
      const n = fbm(u * 2, v * 2, { seed: 103, period: 16, octaves: 3 });
      const g = mix(0.16, 0.34, fur * 0.7 + n * 0.3) * (1 - dark * 0.3);
      img.set(x, y, g * 1.05, g * 0.82, g * 0.6);
      hgt[y * W + x] = fur;
    }
  return { albedo: img, normal: normalMap(hgt, W, H, 4) };
}

/** Rock albedo for boulder models (same look as the rock layer, smaller). */
export { rockGround as rockTexture };
void hash2;
