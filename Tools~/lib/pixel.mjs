// Procedural pixel art: a tiny RGBA canvas + parametric chibi characters (4 directions × walk, battle poses),
// monsters and portraits. Deterministic, no dependencies. Colours are [r, g, b] 0..255.
import { encodePNG } from './png.mjs';
import fs from 'node:fs';

export const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
export const shade = (c, k) => c.map((v) => Math.max(0, Math.min(255, Math.round(k >= 1 ? v + (255 - v) * (k - 1) : v * k))));
export const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

export class PX {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8Array(w * h * 4);
  }
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    const i = (y * this.w + x) * 4;
    return this.d[i + 3] ? [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]] : null;
  }
  px(x, y, c, a = 255) {
    x = Math.round(x);
    y = Math.round(y);
    if (!c || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    if (a < 255 && this.d[i + 3]) {
      const t = a / 255;
      for (let k = 0; k < 3; k++) this.d[i + k] = Math.round(this.d[i + k] * (1 - t) + c[k] * t);
      return;
    }
    this.d[i] = c[0];
    this.d[i + 1] = c[1];
    this.d[i + 2] = c[2];
    this.d[i + 3] = a;
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  /** Filled ellipse; `fn(x, y, nx, ny)` may return a colour per pixel (nx, ny = -1..1 inside). */
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        this.px(x, y, typeof c === 'function' ? c(x, y, nx, ny) : c);
      }
  }
  line(x0, y0, x1, y1, c, w = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
      if (w <= 1) this.px(x, y, c);
      else this.rect(Math.round(x - (w - 1) / 2), Math.round(y - (w - 1) / 2), w, w, c);
    }
  }
  poly(pts, c) {
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pts) (y0 = Math.min(y0, p[1])), (y1 = Math.max(y1, p[1]));
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const yy = y + 0.5;
        if ((a[1] <= yy && b[1] > yy) || (b[1] <= yy && a[1] > yy)) xs.push(a[0] + ((yy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.px(x, y, typeof c === 'function' ? c(x, y) : c);
    }
  }
  /** Dark selective outline around the opaque silhouette (colour = darkened neighbour). */
  outline(k = 0.32, tint = [20, 14, 24]) {
    const src = new Uint8Array(this.d);
    const at = (x, y) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : src[(y * this.w + x) * 4 + 3]);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (at(x, y)) continue;
        let n = null;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
          if (at(x + dx, y + dy)) {
            const i = ((y + dy) * this.w + x + dx) * 4;
            n = [src[i], src[i + 1], src[i + 2]];
            break;
          }
        if (n) this.px(x, y, mixc(shade(n, k), tint, 0.45));
      }
  }
  blit(src, dx, dy, flip = false) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const c = src.get(flip ? src.w - 1 - x : x, y);
        if (c) this.px(dx + x, dy + y, c, c[3]);
      }
  }
  scaled(s) {
    const o = new PX(this.w * s, this.h * s);
    for (let y = 0; y < o.h; y++)
      for (let x = 0; x < o.w; x++) {
        const c = this.get(Math.floor(x / s), Math.floor(y / s));
        if (c) o.px(x, y, c, c[3]);
      }
    return o;
  }
  png() {
    return encodePNG(this.w, this.h, this.d);
  }
  save(file) {
    fs.writeFileSync(file, this.png());
  }
}

// ---------------------------------------------------------------- characters
// Frame 32 × 40, feet on row 38. Sheet: 8 columns × 6 rows.
//   rows 0-3: down, up, left, right — columns 0-1 idle, 2-5 walk
//   row 4 (battle, facing left): 0-1 idle, 2-4 attack, 5-6 cast, 7 hurt
//   row 5: 0 KO, 1-2 victory, 3 guard, 4 item, 5 run (used for flee), 6 low-HP kneel, 7 spare
export const FW = 32, FH = 40, COLS = 8, ROWS = 6;

/**
 * spec: { skin, hair: [base, dark, light], hairStyle, eye, outfit: { main, dark, light, accent }, style,
 *   legs, boots, weapon, weaponColor, hat, cape, build: 'normal' | 'big' | 'small' | 'old' }
 */
export function drawCharacter(f, ox, oy, spec, pose) {
  const { dir = 'down', frame = 0, kind = 'walk' } = pose;
  const S = spec;
  const skinD = shade(S.skin, 0.8), skinL = shade(S.skin, 1.08);
  const [hair, hairD, hairL] = S.hair;
  const O = S.outfit;
  const small = S.build === 'small', big = S.build === 'big', old = S.build === 'old';
  const cx = ox + 16;
  // vertical bob / leg phase
  let bob = 0, legA = 0, legB = 0, armSw = 0;
  if (kind === 'walk' && frame >= 2) {
    const ph = frame - 2; // 0..3
    bob = ph % 2 === 0 ? 0 : -1;
    legA = [2, 0, -2, 0][ph];
    legB = -legA;
    armSw = [1, 0, -1, 0][ph];
  } else if (kind === 'walk') bob = frame === 1 ? -1 : 0;
  if (kind === 'idleB') bob = frame === 1 ? -1 : 0;
  const footY = oy + 38;
  const legH = small ? 5 : old ? 6 : 7;
  const hipY = footY - legH + bob * 0;
  const torsoH = small ? 7 : big ? 10 : 9;
  const torsoW = big ? 14 : small ? 9 : 11;
  const shY = hipY - torsoH + bob;
  const headR = small ? 7 : 7.5;
  const headCy = shY - headR + 2 + (old ? 1 : 0);
  const side = dir === 'left' || dir === 'right';
  const flip = dir === 'right';
  const P = (x, y, c) => f.px(flip ? 2 * cx - x - 1 : x, y, c);
  const R = (x, y, w, h, c) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(x + i, y + j, c);
  };
  const E = (ex, ey, rx, ry, c) => {
    for (let y = Math.floor(ey - ry); y <= Math.ceil(ey + ry); y++)
      for (let x = Math.floor(ex - rx); x <= Math.ceil(ex + rx); x++) {
        const nx = (x + 0.5 - ex) / rx, ny = (y + 0.5 - ey) / ry;
        if (nx * nx + ny * ny <= 1) P(x, y, typeof c === 'function' ? c(nx, ny) : c);
      }
  };

  // ---- cape (behind)
  if (S.cape && dir === 'down') {
    const cw = torsoW + 2;
    R(cx - cw / 2, shY + 1, cw, torsoH + 3, shade(S.cape, 0.75));
  }
  // ---- weapon slung on the back (seen behind the body except from behind)
  const hasW = S.weapon && S.weapon !== 'none' && S.weapon !== 'book';
  if (hasW && dir !== 'up') drawSlung(P, cx, shY, torsoH, S, dir);

  // ---- legs
  const legW = big ? 4 : 3;
  const lx = cx - (side ? 2 : torsoW / 2 - 1), rx = cx + (side ? -1 : torsoW / 2 - 1 - legW);
  const legCol = S.legs ?? O.dark;
  const boot = S.boots ?? [70, 50, 40];
  if (S.style === 'robe' || S.style === 'dress') {
    // a skirt / robe down to the ankles, feet peeking
    const sw = torsoW + (S.style === 'dress' ? 4 : 2);
    for (let j = 0; j < legH - 1; j++) {
      const w = Math.round(sw - 2 + (j / legH) * 3);
      R(cx - Math.floor(w / 2), hipY + j + bob, w, 1, j > legH - 3 ? O.dark : O.main);
    }
    if (!side) {
      R(cx - 4 + (legA > 0 ? 0 : 1), footY - 1, 3, 2, boot);
      R(cx + 1 + (legB > 0 ? 0 : -1), footY - 1, 3, 2, boot);
    } else R(cx - 2 + legA, footY - 1, 4, 2, boot);
  } else if (side) {
    // profile: back leg then front leg, swinging along x
    R(cx - 1 + legB, hipY, legW, legH - 2, shade(legCol, 0.8));
    R(cx - 1 + legB, footY - 2, legW + 1, 2, shade(boot, 0.8));
    R(cx - 2 + legA, hipY, legW, legH - 2, legCol);
    R(cx - 3 + legA, footY - 2, legW + 1, 2, boot);
  } else {
    const la = dir === 'up' ? -legA : legA;
    R(lx, hipY, legW, legH - 2 - Math.max(0, -la), legCol);
    R(lx, footY - 2 - Math.max(0, -la), legW, 2, boot);
    R(rx, hipY, legW, legH - 2 - Math.max(0, la), legCol);
    R(rx, footY - 2 - Math.max(0, la), legW, 2, boot);
  }

  // ---- torso
  const tx = cx - Math.floor((side ? torsoW - 2 : torsoW) / 2), tw = side ? torsoW - 2 : torsoW;
  for (let j = 0; j < torsoH; j++)
    for (let i = 0; i < tw; i++) {
      const edge = i === 0 || i === tw - 1;
      let c = O.main;
      if (edge) c = O.dark;
      else if (i === 1 && !side) c = O.light;
      if (side && i >= tw - 2) c = O.dark;
      P(tx + i, shY + j, c);
    }
  // belt / sash
  if (S.style !== 'robe') R(tx, hipY - 2 + bob, tw, 1, O.accent);
  // collar / chest detail
  if (dir === 'down') {
    if (S.style === 'armor') {
      R(cx - 3, shY + 2, 6, 3, O.light);
      R(cx - 1, shY + 2, 2, 5, O.accent);
    } else if (S.style === 'robe') {
      R(cx - 1, shY, 2, torsoH, O.accent);
    } else {
      P(cx - 1, shY, skinD);
      P(cx, shY, skinD);
      P(cx - 1, shY + 1, O.accent);
      P(cx, shY + 1, O.accent);
    }
  }
  if (old && dir !== 'up') R(tx + 1, shY, tw - 2, 1, shade(O.main, 0.9));

  // ---- arms
  const armCol = S.sleeves ?? O.main;
  if (side) {
    const ay = shY + 1 + armSw;
    R(cx - 1 + armSw, ay, 3, torsoH - 2, shade(armCol, 0.85));
    R(cx - 1 + armSw, ay + torsoH - 2, 3, 2, S.skin);
  } else {
    R(tx - 2, shY + 1 + (dir === 'up' ? -armSw : armSw), 2, torsoH - 3, shade(armCol, 0.9));
    R(tx - 2, shY + torsoH - 2 + (dir === 'up' ? -armSw : armSw), 2, 2, S.skin);
    R(tx + tw, shY + 1 - (dir === 'up' ? -armSw : armSw), 2, torsoH - 3, shade(armCol, 0.9));
    R(tx + tw, shY + torsoH - 2 - (dir === 'up' ? -armSw : armSw), 2, 2, S.skin);
  }
  // ---- cape front edge (side view)
  if (S.cape && side) {
    R(cx + 2, shY + 1, 3, torsoH + 2, S.cape);
    R(cx + 4, shY + 3, 1, torsoH + 1, shade(S.cape, 0.75));
  }
  if (S.cape && dir === 'up') R(cx - (torsoW + 2) / 2, shY + 1, torsoW + 2, torsoH + 3, S.cape);
  if (hasW && dir === 'up') drawSlung(P, cx, shY, torsoH, S, dir);

  // ---- head
  const hx = cx + (side ? -1 : 0), hy = headCy + bob;
  E(hx, hy, headR, headR - 0.5, (nx, ny) => (nx > 0.55 || ny > 0.6 ? skinD : nx < -0.4 && ny < -0.2 ? skinL : S.skin));
  drawHair(P, R, E, hx, hy, headR, S, dir, 'back');
  // face
  if (dir === 'down') {
    const ey = Math.round(hy + 1);
    const eye = S.eye ?? [40, 30, 60];
    for (const s of [-1, 1]) {
      const ex = Math.round(hx + s * 3 - (s > 0 ? 1 : 0));
      if (S.closedEyes) R(ex, ey + 1, 2, 1, eye);
      else {
        R(ex, ey, 2, 3, eye);
        P(ex + (s > 0 ? 0 : 1), ey, [250, 250, 255]);
      }
    }
    P(Math.round(hx - 5), ey + 3, mixc(S.skin, [240, 120, 120], 0.35));
    P(Math.round(hx + 4), ey + 3, mixc(S.skin, [240, 120, 120], 0.35));
    if (S.beard) R(Math.round(hx - 3), ey + 4, 6, 3, S.beard);
  } else if (side) {
    const ey = Math.round(hy + 1);
    const eye = S.eye ?? [40, 30, 60];
    const ex = Math.round(hx - 4);
    if (S.closedEyes) R(ex, ey + 1, 2, 1, eye);
    else {
      R(ex, ey, 2, 3, eye);
      P(ex, ey, [250, 250, 255]);
    }
    P(Math.round(hx - headR), Math.round(hy + 2), S.skin); // nose
    if (S.beard) R(Math.round(hx - 6), ey + 4, 5, 3, S.beard);
  }
  drawHair(P, R, E, hx, hy, headR, S, dir, 'front');
  drawHat(P, R, E, hx, hy, headR, S, dir);
  // ---- weapon in front
  if (S.weapon === 'book') {
    if (side) drawWeapon(P, cx - 2 + armSw, shY + torsoH - 2, S, 'side');
    else if (dir === 'down') drawWeapon(P, tx + tw, shY + torsoH - 2, S, 'front');
  }
  if (S.held) S.held(P, cx, shY, torsoH);
}

/** A weapon carried diagonally on the back. */
function drawSlung(P, cx, shY, torsoH, S, dir) {
  const w = S.weapon, c = S.weaponColor ?? [200, 205, 215], wood = [126, 84, 50], dark = [90, 60, 36];
  const side = dir === 'left' || dir === 'right';
  const [x0, y0, x1, y1] = side ? [cx + 6, shY + torsoH + 1, cx + 1, shY - 9] : dir === 'up' ? [cx - 5, shY + torsoH, cx + 6, shY - 8] : [cx - 6, shY + torsoH, cx + 7, shY - 9];
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let k = 0; k <= n; k++) {
    const t = k / n, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
    let col = wood;
    if (w === 'sword') col = t < 0.28 ? (t < 0.22 ? dark : S.outfit.accent) : t > 0.95 ? shade(c, 1.2) : c;
    if (w === 'spear' && t > 0.85) col = c;
    if (w === 'hammer' && t > 0.8) { for (let i = -2; i <= 2; i++) P(x + i, y, c); continue; }
    if (w === 'staff' && t > 0.9) col = S.gem ?? [120, 220, 255];
    P(x, y, col);
    if (w === 'bow') P(x + (side ? -2 : 2), y + 1, [230, 225, 210]);
  }
}

function drawHair(P, R, E, hx, hy, r, S, dir, layer) {
  const [hair, hairD, hairL] = S.hair;
  const st = S.hairStyle;
  if (st === 'bald') return;
  const col = (nx, ny) => (ny < -0.55 && nx < 0.1 ? hairL : nx > 0.5 ? hairD : hair);
  if (layer === 'back') {
    if (st === 'long' || st === 'braid') {
      if (dir === 'up') R(hx - r, hy - 2, r * 2 + 1, r + 7, hair);
      else if (dir === 'down') {
        R(hx - r - 1, hy, 3, r + 5, hairD);
        R(hx + r - 1, hy, 3, r + 5, hairD);
      } else R(hx + 1, hy - 1, r, r + 6, hairD);
    }
    if (st === 'pony' && dir !== 'down') {
      if (dir === 'up') R(hx - 2, hy + 1, 4, r + 4, hairD);
      else R(hx + r - 2, hy - 2, 3, r + 3, hairD);
    }
    return;
  }
  // front: a cap over the top of the head
  if (dir === 'up') {
    E(hx, hy, r + 0.6, r, col);
    if (st === 'bun') E(hx, hy - r, 3, 2.5, hairD);
    if (st === 'braid') R(hx - 1, hy + r - 1, 2, 7, hairD);
    return;
  }
  // top dome
  for (let y = Math.floor(hy - r - 1); y <= Math.round(hy - 1); y++)
    for (let x = Math.floor(hx - r - 1); x <= Math.ceil(hx + r + 1); x++) {
      const nx = (x + 0.5 - hx) / (r + 0.7), ny = (y + 0.5 - hy) / (r + 0.2);
      if (nx * nx + ny * ny <= 1) P(x, y, col(nx, ny));
    }
  if (dir === 'down') {
    // fringe
    for (let x = Math.floor(hx - r); x <= Math.ceil(hx + r - 1); x++) {
      const k = ((x * 7) % 3) - 1;
      const len = st === 'spiky' ? 2 + (x % 2) : 1 + (k > 0 ? 1 : 0);
      for (let j = 0; j < len; j++) P(x, Math.round(hy - 1) + j, j === len - 1 ? hairD : hair);
    }
    // sides
    R(hx - r - 1, hy - 2, 2, st === 'short' || st === 'spiky' ? 4 : 7, hairD);
    R(hx + r - 1, hy - 2, 2, st === 'short' || st === 'spiky' ? 4 : 7, hairD);
    if (st === 'spiky') for (const s of [-5, -2, 1, 4]) P(hx + s, hy - r - 2, hair);
    if (st === 'bun') E(hx, hy - r - 1, 3, 2.5, hairD);
  } else {
    // profile: hair to the back of the head
    const b = dir === 'left' ? 1 : 1;
    R(hx - 1, hy - 1, r + 1, st === 'short' || st === 'spiky' ? 4 : 6, hair);
    R(hx + r - 2, hy - 1, 2, st === 'short' || st === 'spiky' ? 4 : 8, hairD);
    for (let x = Math.floor(hx - r); x < hx - 1; x++) P(x, Math.round(hy - 1), hair);
    if (st === 'spiky') for (const s of [-3, 0, 3]) P(hx + s, hy - r - 2, hair);
    if (st === 'bun') E(hx + 3, hy - r, 3, 2.5, hairD);
    if (st === 'braid') R(hx + r - 3, hy + 2, 2, 8, hairD);
    void b;
  }
}

function drawHat(P, R, E, hx, hy, r, S, dir) {
  const h = S.hat;
  if (!h || h === 'none') return;
  const c = S.hatColor ?? S.outfit.main, cd = shade(c, 0.75);
  if (h === 'wizard') {
    R(hx - r - 2, hy - r + 1, 2 * r + 5, 2, cd);
    for (let k = 0; k < 9; k++) {
      const w = Math.max(1, Math.round((2 * r - 1) * (1 - k / 9)));
      R(hx - Math.floor(w / 2) + (dir === 'left' ? k * 0.4 : dir === 'right' ? -k * 0.4 : k > 6 ? 1 : 0), hy - r - k, w, 1, k === 2 ? S.outfit.accent : c);
    }
  } else if (h === 'bandana') {
    R(hx - r, hy - r + 1, 2 * r + 1, 2, c);
    if (dir !== 'down') R(hx + r - 1, hy - r + 2, 3, 3, cd);
  } else if (h === 'hood') {
    E(hx, hy - 1, r + 1.6, r + 1.2, (nx, ny) => (dir === 'down' && ny > -0.35 && Math.abs(nx) < 0.72 ? null : nx > 0.4 ? cd : c));
  } else if (h === 'straw') {
    R(hx - r - 3, hy - r + 2, 2 * r + 7, 2, [214, 176, 96]);
    E(hx, hy - r, r - 1, 3, [232, 196, 110]);
    R(hx - r + 1, hy - r + 1, 2 * r - 1, 1, [170, 60, 50]);
  } else if (h === 'helm') {
    E(hx, hy - 1, r + 1, r, (nx, ny) => (dir === 'down' && ny > -0.1 && Math.abs(nx) < 0.6 ? null : ny < -0.5 ? shade(c, 1.2) : c));
    if (dir === 'down') R(hx - 1, hy - r, 2, r, cd);
  } else if (h === 'crown') {
    R(hx - 4, hy - r - 1, 9, 2, [240, 200, 80]);
    for (const s of [-4, 0, 4]) P(hx + s, hy - r - 2, [240, 200, 80]);
  }
}

function drawWeapon(P, x, y, S, view) {
  const w = S.weapon, c = S.weaponColor ?? [200, 205, 215], wood = [126, 84, 50];
  if (w === 'sword') {
    if (view === 'back') {
      for (let k = 0; k < 12; k++) P(x - k * 0.5, y + 8 - k, k < 3 ? wood : c);
    } else {
      P(x, y, [90, 70, 40]);
      for (let k = 1; k < 3; k++) P(x, y + k, wood);
      for (let k = -1; k <= 1; k++) P(x + k, y - 1, S.outfit.accent);
      for (let k = 2; k < 11; k++) P(x, y - k, k === 10 ? shade(c, 1.2) : c);
    }
  } else if (w === 'staff') {
    for (let k = 0; k < 18; k++) P(x, y + 4 - k, wood);
    for (const [dx, dy] of [[0, -14], [-1, -15], [1, -15], [0, -16], [0, -15]]) P(x + dx, y + dy, S.gem ?? [120, 220, 255]);
  } else if (w === 'bow') {
    for (let k = -7; k <= 7; k++) P(x + Math.round(2.4 * Math.cos((k / 7) * 1.3)) - 1, y - 2 + k, wood);
    for (let k = -7; k <= 7; k++) P(x - 1, y - 2 + k, [230, 230, 220]);
  } else if (w === 'book') {
    P(x, y, S.outfit.accent);
    P(x + 1, y, S.outfit.accent);
    P(x, y + 1, [240, 230, 210]);
    P(x + 1, y + 1, S.outfit.accent);
  } else if (w === 'spear') {
    for (let k = 0; k < 20; k++) P(x, y + 4 - k, wood);
    for (const [dx, dy] of [[0, -16], [0, -17], [0, -18], [-1, -16], [1, -16]]) P(x + dx, y + dy, c);
  } else if (w === 'hammer') {
    for (let k = 0; k < 10; k++) P(x, y + 3 - k, wood);
    for (let i = -2; i <= 2; i++) for (let j = -9; j <= -7; j++) P(x + i, y + j, c);
  }
}

/** Battle poses (row 4 / 5): side view facing left, with body lean and weapon motion. */
function drawBattle(f, ox, oy, spec, kind, k) {
  if (kind === 'ko') {
    // lying on the ground: draw the walking-left frame into a temp and rotate 90°
    const t = new PX(FW, FH);
    drawCharacter(t, 0, 0, { ...spec, closedEyes: true }, { dir: 'left', frame: 0, kind: 'walk' });
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) {
        const c = t.get(x, y);
        if (!c) continue;
        // rotate around (16, 38): x' = 16 + (38 - y) * 0.75 ; y' = 38 - (x - 16) * 0.35 ... (squash: lying seen from above-ish)
        const nx = ox + 4 + Math.round((38 - y) * 0.75), ny = oy + 30 + Math.round((x - 4) * 0.3);
        f.px(nx, ny, c);
        f.px(nx, ny + 1, c);
      }
    return;
  }
  const pose = { dir: 'left', frame: 0, kind: 'walk' };
  const s = { ...spec };
  if (kind === 'idle') pose.kind = 'idleB', (pose.frame = k);
  if (kind === 'hurt') (s.closedEyes = true), (pose.frame = 0);
  if (kind === 'victory') pose.frame = k ? 1 : 0;
  if (kind === 'kneel') (s.closedEyes = k > 0), (s.build = s.build === 'big' ? 'big' : 'small');
  const t = new PX(FW, FH);
  drawCharacter(t, 0, 0, { ...s, weapon: s.weapon === 'book' && kind !== 'attack' && kind !== 'cast' ? 'book' : 'none' }, pose);
  // lean: shear the upper body
  const lean = kind === 'attack' ? [-1, -3, 1][k] : kind === 'hurt' ? 2 : kind === 'cast' ? 1 : 0;
  const dx = kind === 'attack' ? [0, -3, -4][k] : kind === 'hurt' ? 2 : 0;
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      const c = t.get(x, y);
      if (!c) continue;
      const sh = Math.round(lean * Math.max(0, (30 - y) / 22));
      f.px(ox + x + sh + dx, oy + y, c);
    }
  const P = (x, y, c) => f.px(ox + x + dx, oy + y, c);
  const wc = spec.weaponColor ?? [200, 205, 215], wood = [126, 84, 50];
  const hand = [12 + (kind === 'attack' ? [-1, -3, -2][k] : 0), 25];
  if (kind === 'attack') {
    const w = spec.weapon;
    if (w === 'sword' || w === 'spear' || w === 'hammer' || w === 'staff') {
      // swing: up behind (0), overhead (1), forward-down (2) + a slash arc on frame 2
      const ang = [-2.2, -1.3, -0.15][k];
      const len = w === 'spear' ? 16 : w === 'staff' ? 15 : w === 'hammer' ? 11 : 11;
      for (let i = 0; i < len; i++) {
        const x = hand[0] + Math.cos(Math.PI + ang) * i * -1, y = hand[1] - 2 + Math.sin(ang) * i;
        P(Math.round(hand[0] - Math.cos(ang) * i), Math.round(hand[1] - 2 + Math.sin(ang) * i), i < 3 ? wood : w === 'staff' ? wood : wc);
        void x, y;
      }
      if (w === 'hammer') {
        const hx = Math.round(hand[0] - Math.cos(ang) * len), hy = Math.round(hand[1] - 2 + Math.sin(ang) * len);
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) P(hx + i, hy + j, wc);
      }
      if (k === 2)
        for (let a = 0; a < 14; a++) {
          const t2 = -2.4 + (a / 13) * 2.3;
          P(Math.round(hand[0] - Math.cos(t2) * 14), Math.round(hand[1] - 4 + Math.sin(t2) * 13), [255, 255, 230]);
        }
    } else if (w === 'bow') {
      for (let i = -7; i <= 7; i++) P(hand[0] - 3 - Math.round(2.4 * Math.cos((i / 7) * 1.3)), hand[1] - 6 + i, wood);
      if (k < 2) for (let i = 0; i < 9; i++) P(hand[0] - 3 + i - k * 2, hand[1] - 6, [230, 220, 200]);
      if (k === 2) for (let i = 0; i < 10; i++) P(hand[0] - 14 - i, hand[1] - 6, [230, 220, 200]);
    } else if (w === 'book') {
      P(hand[0] - 2, hand[1] - 3, spec.outfit.accent);
      P(hand[0] - 1, hand[1] - 3, spec.outfit.accent);
      if (k === 2) for (let a = 0; a < 6; a++) P(hand[0] - 5 - a, hand[1] - 4 - (a % 2), [255, 240, 160]);
    }
  } else if (kind === 'cast') {
    // arms up holding the focus, sparkles
    const gem = spec.gem ?? [255, 230, 140];
    for (let i = 0; i < 12; i++) P(hand[0] - 2, hand[1] - 2 - i, spec.weapon === 'staff' ? wood : spec.skin);
    for (const [ax, ay] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) P(hand[0] - 2 + ax, hand[1] - 15 + ay, gem);
    const R2 = k ? 6 : 4;
    for (let a = 0; a < 8; a++) P(Math.round(hand[0] - 2 + Math.cos(a * 0.785 + k) * R2), Math.round(hand[1] - 15 + Math.sin(a * 0.785 + k) * R2), shade(gem, 1.2));
  } else if (kind === 'victory') {
    const w = spec.weapon;
    for (let i = 0; i < 10; i++) P(hand[0] + 1, hand[1] - 8 - i - k, i < 2 ? spec.skin : w === 'bow' || w === 'staff' || w === 'spear' ? wood : wc);
  }
  if ((kind === 'idle' || kind === 'hurt' || kind === 'kneel' || kind === 'guard' || kind === 'item') && spec.weapon && spec.weapon !== 'book') {
    // weapon held in the front hand, raised forward
    const w = spec.weapon;
    const hx = 14, hy = kind === 'kneel' ? 30 : 27;
    const len = w === 'spear' ? 17 : w === 'staff' ? 15 : w === 'bow' ? 0 : w === 'hammer' ? 10 : 11;
    for (let i = 0; i < len; i++) {
      const x = Math.round(hx - i * 0.45), y = hy - i;
      let col = w === 'sword' ? (i < 2 ? wood : i === 2 ? spec.outfit.accent : wc) : wood;
      if (w === 'staff' && i > len - 3) col = spec.gem ?? [120, 220, 255];
      if (w === 'spear' && i > len - 4) col = wc;
      P(x, y, col);
    }
    if (w === 'hammer') for (let i = -2; i <= 2; i++) for (let j = 0; j < 3; j++) P(Math.round(hx - 4.5) + i, hy - 10 - j, wc);
    if (w === 'bow') for (let i = -7; i <= 7; i++) (P(hx - 3 - Math.round(2.4 * Math.cos((i / 7) * 1.3)), hy - 6 + i, wood), P(hx - 2, hy - 6 + i, [230, 225, 210]));
  }
  if (kind === 'guard') {
    for (let j = 0; j < 9; j++) P(hand[0] - 4, hand[1] - 10 + j, [180, 180, 200]);
  } else if (kind === 'item') {
    P(hand[0] - 3, hand[1] - 5, [230, 80, 90]);
    P(hand[0] - 3, hand[1] - 6, [255, 160, 170]);
    P(hand[0] - 3, hand[1] - 7, [200, 200, 220]);
  }
}

/** The full 8 × 6 sheet of a character spec. */
export function characterSheet(spec) {
  const f = new PX(FW * COLS, FH * ROWS);
  const dirs = ['down', 'up', 'left', 'right'];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 6; c++) {
      const t = new PX(FW, FH);
      drawCharacter(t, 0, 0, spec, { dir: dirs[r], frame: c, kind: 'walk' });
      t.outline();
      f.blit(t, c * FW, r * FH);
    }
  const battle = [
    ['idle', 0], ['idle', 1], ['attack', 0], ['attack', 1], ['attack', 2], ['cast', 0], ['cast', 1], ['hurt', 0],
    ['ko', 0], ['victory', 0], ['victory', 1], ['guard', 0], ['item', 0], ['idle', 0], ['kneel', 0], ['idle', 1],
  ];
  battle.forEach(([kind, k], i) => {
    const t = new PX(FW, FH);
    drawBattle(t, 0, 0, spec, kind, k);
    t.outline();
    f.blit(t, (i % 8) * FW, (4 + Math.floor(i / 8)) * FH);
  });
  return f;
}

/** Bust portrait (head + shoulders) at 3× detail, 48 × 48 → scaled ×2 for the UI. */
export function portrait(spec, bg = [52, 40, 60]) {
  const t = new PX(FW, FH);
  drawCharacter(t, 0, 0, { ...spec, weapon: 'none' }, { dir: 'down', frame: 0, kind: 'walk' });
  t.outline();
  // crop the top 24 rows (head + shoulders), centred
  const crop = new PX(24, 24);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    const c = t.get(x + 4, y + 1);
    if (c) crop.px(x, y, c);
  }
  const big = crop.scaled(4);
  const out = new PX(96, 96);
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) out.px(x, y, mixc(bg, shade(bg, 1.25), y / 96));
  out.blit(big, 0, 4);
  return out;
}
