// Procedural pixel monsters (side view, facing right = towards the party on the right). Sheet = 4 × 2 frames:
// row 0: idle 0, idle 1, attack 0, attack 1 — row 1: hurt, special, (2-3 spare = idle copies).
import { PX, shade, mixc } from './pixel.mjs';

const frames = ['idle0', 'idle1', 'atk0', 'atk1', 'hurt', 'cast', 'idle0', 'idle1'];

function eye(f, x, y, c = [250, 240, 200], pupil = [30, 10, 20], big = false) {
  f.rect(x, y, big ? 3 : 2, big ? 3 : 2, c);
  f.px(x + (big ? 2 : 1), y + (big ? 1 : 1), pupil);
}

const DRAW = {
  slime(f, ox, oy, S, fr, p) {
    const sq = fr === 'idle1' ? 1 : fr === 'atk0' ? 2 : fr === 'atk1' ? -3 : fr === 'hurt' ? 2 : 0;
    const dx = fr === 'atk1' ? 5 : fr === 'hurt' ? -3 : 0;
    const cx = ox + S / 2 + dx, base = oy + S - 4;
    const rx = S * 0.36 + sq * 0.6, ry = S * 0.27 - sq * 0.7;
    f.ellipse(cx, base - ry, rx, ry, (x, y, nx, ny) => (ny > 0.55 ? shade(p.main, 0.7) : nx < -0.3 && ny < -0.2 ? shade(p.main, 1.25) : p.main));
    // top drip
    f.ellipse(cx + 1, base - 2 * ry + 1, rx * 0.35, ry * 0.4, p.main);
    f.rect(Math.round(cx - rx * 0.5), Math.round(base - ry * 1.55), 3, 2, [255, 255, 255]);
    if (fr !== 'hurt') {
      eye(f, Math.round(cx + rx * 0.25), Math.round(base - ry * 1.05), [255, 255, 255], [20, 20, 40]);
      eye(f, Math.round(cx + rx * 0.6), Math.round(base - ry * 1.05), [255, 255, 255], [20, 20, 40]);
    } else {
      f.rect(Math.round(cx + rx * 0.2), Math.round(base - ry), 3, 1, [20, 20, 40]);
      f.rect(Math.round(cx + rx * 0.55), Math.round(base - ry), 3, 1, [20, 20, 40]);
    }
    if (fr === 'cast') for (let a = 0; a < 8; a++) f.px(cx + Math.cos(a) * rx * 1.2, base - ry + Math.sin(a) * ry * 1.3, p.accent);
  },
  shroom(f, ox, oy, S, fr, p) {
    const hop = fr === 'idle1' ? -1 : fr === 'atk0' ? -3 : 0;
    const dx = fr === 'atk1' ? 5 : fr === 'hurt' ? -3 : 0;
    const cx = ox + S / 2 + dx, base = oy + S - 3;
    // stem + feet
    f.rect(Math.round(cx - 5), base - 4, 4, 4, shade(p.stem, 0.8));
    f.rect(Math.round(cx + 1), base - 4, 4, 4, shade(p.stem, 0.8));
    f.ellipse(cx, base - 10 + hop, S * 0.2, S * 0.2, (x, y, nx) => (nx > 0.4 ? shade(p.stem, 0.85) : p.stem));
    // face
    if (fr !== 'hurt') {
      f.rect(Math.round(cx + 1), base - 12 + hop, 2, 3, [40, 20, 20]);
      f.rect(Math.round(cx + 5), base - 12 + hop, 2, 3, [40, 20, 20]);
      f.rect(Math.round(cx + 2), base - 7 + hop, 4, 1, [90, 40, 40]);
    } else {
      f.rect(Math.round(cx + 1), base - 11, 3, 1, [40, 20, 20]);
      f.rect(Math.round(cx + 5), base - 11, 3, 1, [40, 20, 20]);
    }
    // cap
    const capY = base - S * 0.55 + hop;
    f.ellipse(cx, capY, S * 0.42, S * 0.24, (x, y, nx, ny) => (ny > 0.45 ? shade(p.main, 0.65) : nx < -0.2 && ny < -0.3 ? shade(p.main, 1.2) : p.main));
    for (const [sx, sy, r] of [[-0.2, -0.1, 2.2], [0.2, 0.15, 1.8], [0.05, -0.45, 1.6], [-0.42, 0.25, 1.4], [0.42, -0.15, 1.5]])
      f.ellipse(cx + sx * S * 0.8, capY + sy * S * 0.35, r, r * 0.8, p.spots);
    if (fr === 'cast') for (let k = 0; k < 10; k++) f.px(cx - S * 0.4 + ((k * 37) % Math.round(S * 0.8)), capY - 6 - ((k * 13) % 8), p.accent);
  },
  wolf(f, ox, oy, S, fr, p) {
    const dx = fr === 'atk1' ? 6 : fr === 'atk0' ? -2 : fr === 'hurt' ? -4 : 0;
    const crouch = fr === 'atk0' ? 2 : 0;
    const x0 = ox + 6 + dx, base = oy + S - 3;
    const legPh = fr === 'idle1' ? 1 : 0;
    // legs
    for (const [lx, ph] of [[x0 + 4, 0], [x0 + 9, 1], [x0 + 22, 0], [x0 + 27, 1]]) f.rect(lx, base - 9 + crouch, 3, 9 - crouch - ((ph + legPh) % 2), ph ? shade(p.main, 0.7) : shade(p.main, 0.85));
    // body
    f.ellipse(x0 + 16, base - 13 + crouch, 15, 6.5, (x, y, nx, ny) => (ny < -0.4 ? shade(p.main, 1.15) : ny > 0.45 ? p.belly : p.main));
    // tail
    f.line(x0 + 2, base - 15 + crouch, x0 - 4, base - 20 + crouch - legPh, p.main, 3);
    // head
    const hx = x0 + 31, hy = base - 18 + crouch;
    f.ellipse(hx, hy, 6, 5, p.main);
    f.poly([[hx + 3, hy - 2], [hx + 11, hy + 1], [hx + 10, hy + 4], [hx + 3, hy + 4]], shade(p.main, 0.95));
    f.poly([[hx - 4, hy - 4], [hx - 2, hy - 10], [hx + 1, hy - 4]], shade(p.main, 0.8));
    f.poly([[hx, hy - 4], [hx + 2, hy - 10], [hx + 4, hy - 4]], p.main);
    f.px(hx + 10, hy + 1, [20, 20, 20]);
    if (fr !== 'hurt') {
      f.rect(hx + 3, hy - 1, 2, 2, p.eye);
    } else f.rect(hx + 2, hy, 3, 1, [20, 20, 20]);
    if (fr === 'atk1') for (let k = 0; k < 4; k++) f.px(hx + 6 + k, hy + 4, [250, 250, 240]);
    // spikes / thorns along the back
    for (let k = 0; k < 5; k++) f.poly([[x0 + 8 + k * 4, base - 19 + crouch], [x0 + 10 + k * 4, base - 24 + crouch], [x0 + 12 + k * 4, base - 19 + crouch]], p.accent);
  },
  bat(f, ox, oy, S, fr, p) {
    const flap = fr === 'idle1' || fr === 'atk1' ? 1 : 0;
    const dx = fr === 'atk1' ? 6 : fr === 'hurt' ? -4 : 0;
    const cx = ox + S / 2 + dx, cy = oy + S / 2 - 4 + (flap ? 2 : 0);
    const wing = flap ? [[0, 0], [-14, 6], [-10, 9], [-6, 7], [-3, 10]] : [[0, 0], [-15, -9], [-11, -2], [-7, -4], [-3, 2]];
    for (const s of [-1, 1]) f.poly(wing.map(([x, y]) => [cx + x * s, cy + y]), s < 0 ? shade(p.main, 0.75) : p.wing);
    f.ellipse(cx, cy + 2, 5, 6, p.main);
    f.poly([[cx - 4, cy - 3], [cx - 3, cy - 8], [cx - 1, cy - 3]], p.main);
    f.poly([[cx + 1, cy - 3], [cx + 3, cy - 8], [cx + 4, cy - 3]], p.main);
    if (fr !== 'hurt') {
      f.px(cx + 1, cy + 1, p.eye);
      f.px(cx + 3, cy + 1, p.eye);
    }
    f.px(cx + 2, cy + 5, [250, 250, 250]);
    if (fr === 'cast') for (let a = 0; a < 6; a++) f.px(cx + 7 + a * 2, cy + Math.sin(a) * 3, p.accent);
  },
  golem(f, ox, oy, S, fr, p) {
    const dx = fr === 'atk1' ? 6 : fr === 'hurt' ? -4 : 0;
    const up = fr === 'atk0' ? -4 : 0;
    const cx = ox + S / 2 + dx, base = oy + S - 2;
    f.rect(cx - 10, base - 12, 7, 12, shade(p.main, 0.75));
    f.rect(cx + 3, base - 12, 7, 12, shade(p.main, 0.85));
    f.rect(cx - 13, base - 32, 26, 21, p.main);
    f.rect(cx - 13, base - 32, 26, 3, shade(p.main, 1.2));
    f.rect(cx - 13, base - 14, 26, 3, shade(p.main, 0.7));
    // moss + rune
    for (let k = 0; k < 9; k++) f.px(cx - 12 + ((k * 7) % 24), base - 32 + ((k * 5) % 3), p.moss);
    f.rect(cx - 2, base - 25, 4, 6, p.rune);
    // head
    f.rect(cx - 6, base - 40, 12, 9, shade(p.main, 1.05));
    if (fr !== 'hurt') f.rect(cx + 1, base - 37, 4, 2, p.rune);
    // arms
    f.rect(cx - 19, base - 30 + up, 6, 16, shade(p.main, 0.8));
    f.rect(cx + 13, base - 30 + up * 2, 7, 17, shade(p.main, 0.95));
    if (fr === 'atk1') f.rect(cx + 14, base - 16, 10, 7, shade(p.main, 0.95));
    if (fr === 'cast') for (let a = 0; a < 10; a++) f.px(cx + Math.cos(a * 0.63) * 18, base - 22 + Math.sin(a * 0.63) * 18, p.rune);
  },
  wisp(f, ox, oy, S, fr, p) {
    const dx = fr === 'atk1' ? 6 : fr === 'hurt' ? -4 : 0;
    const wob = fr === 'idle1' ? 1 : 0;
    const cx = ox + S / 2 + dx, cy = oy + S / 2;
    for (let k = 0; k < 7; k++) f.ellipse(cx - k * 1.8 - wob, cy + 4 - k * 2.6, 9 - k * 1.2, 7 - k * 0.6, k < 2 ? p.main : k < 4 ? p.mid : p.tip);
    f.ellipse(cx, cy + 5, 7, 7, (x, y, nx, ny) => (nx * nx + ny * ny < 0.25 ? p.core : p.main));
    if (fr !== 'hurt') {
      f.rect(cx + 1, cy + 3, 2, 3, [40, 10, 30]);
      f.rect(cx + 5, cy + 3, 2, 3, [40, 10, 30]);
    }
    if (fr === 'cast' || fr === 'atk1') for (let a = 0; a < 8; a++) f.px(cx + 9 + a, cy + 4 + Math.sin(a) * 2, p.tip);
  },
  /** a horned beetle with a hard shell */
  beetle(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const dx = (fr === 'atk1' ? 6 : fr === 'hurt' ? -4 : 0) * k, lift = fr === 'atk0' ? -2 * k : 0;
    const cx = ox + S / 2 + dx - 3 * k, base = oy + S - 3 * k;
    const leg = fr === 'idle1' ? 1 : 0;
    for (const [lx, ph] of [[-8, 0], [-2, 1], [5, 0]]) f.line(cx + lx * k, base - 6 * k, cx + (lx - 2 + (ph ^ leg) * 2) * k, base, shade(p.main, 0.5), Math.max(1, k));
    f.ellipse(cx - 1 * k, base - 10 * k + lift, 13 * k, 8 * k, (x, y, nx, ny) => (ny < -0.45 ? shade(p.shell, 1.3) : nx < -0.5 ? shade(p.shell, 0.7) : p.shell));
    f.line(cx - 1 * k, base - 18 * k + lift, cx - 3 * k, base - 3 * k + lift, shade(p.shell, 0.55), Math.max(1, k * 0.8));
    const hx = cx + 12 * k, hy = base - 9 * k + lift;
    f.ellipse(hx, hy, 5 * k, 4.5 * k, p.main);
    f.poly([[hx + 1 * k, hy - 3 * k], [hx + 9 * k, hy - 12 * k + lift], [hx + 5 * k, hy - 2 * k]], p.horn);
    if (fr !== 'hurt') f.rect(Math.round(hx + 2 * k), Math.round(hy - 1 * k), Math.max(1, Math.round(2 * k)), Math.max(1, Math.round(2 * k)), p.eye);
    if (fr === 'cast') for (let a = 0; a < 8; a++) f.px(cx + Math.cos(a * 0.8) * 16 * k, base - 10 * k + Math.sin(a * 0.8) * 12 * k, p.accent);
  },
  /** a bird of prey; the Galecrest Roc is the same drawn at 72 px */
  hawk(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const flap = fr === 'idle1' || fr === 'atk0' ? 1 : 0;
    const dx = (fr === 'atk1' ? 7 : fr === 'hurt' ? -4 : 0) * k, dive = fr === 'atk1' ? 4 * k : 0;
    const cx = ox + S / 2 + dx - 2 * k, cy = oy + S / 2 + dive;
    const wingUp = [[0, 0], [-6, -13], [-14, -16], [-11, -9], [-16, -8], [-6, 2]];
    const wingDn = [[0, 0], [-8, 8], [-17, 10], [-12, 4], [-16, 2], [-5, 3]];
    f.poly((flap ? wingDn : wingUp).map(([x, y]) => [cx + x * k, cy + y * k]), shade(p.wing, 0.7));
    f.poly([[cx - 10 * k, cy + 2 * k], [cx - 18 * k, cy + 6 * k], [cx - 17 * k, cy + 1 * k]], shade(p.main, 0.8));
    f.ellipse(cx, cy + 1 * k, 10 * k, 5.5 * k, (x, y, nx, ny) => (ny > 0.3 ? p.belly : p.main));
    f.poly((flap ? wingDn : wingUp).map(([x, y]) => [cx + 2 * k + x * k * 0.9, cy - 1 * k + y * k * 0.9]), p.wing);
    for (let s = 0; s < 3; s++) f.line(cx + (-6 - s * 3) * k, cy + (flap ? 5 + s : -8 - s) * k, cx + (-9 - s * 3) * k, cy + (flap ? 8 + s : -12 - s) * k, shade(p.wing, 1.25), 1);
    const hx = cx + 10 * k, hy = cy - 3 * k;
    f.ellipse(hx, hy, 4.5 * k, 4 * k, p.head);
    f.poly([[hx + 3 * k, hy - 1 * k], [hx + 8 * k, hy + 1 * k], [hx + 4 * k, hy + 3 * k]], p.beak);
    if (fr !== 'hurt') f.rect(Math.round(hx + 1 * k), Math.round(hy - 2 * k), Math.max(1, Math.round(1.6 * k)), Math.max(1, Math.round(1.6 * k)), p.eye);
    f.line(cx + 2 * k, cy + 5 * k, cx + (fr === 'atk1' ? 7 : 3) * k, cy + 10 * k, p.beak, Math.max(1, k * 0.8));
    if (fr === 'cast') for (let a = 0; a < 12; a++) f.px(cx + Math.cos(a * 0.52) * 19 * k, cy + Math.sin(a * 0.52) * 12 * k, p.accent);
  },
  crab(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const dx = (fr === 'atk1' ? 4 : fr === 'hurt' ? -4 : 0) * k, snap = fr === 'atk1' ? 1 : 0, bob = fr === 'idle1' ? k : 0;
    const cx = ox + S / 2 + dx - 3 * k, base = oy + S - 3 * k;
    for (let l = 0; l < 3; l++) for (const s of [-1, 1]) f.line(cx + s * (5 + l * 3) * k, base - 6 * k, cx + s * (9 + l * 3) * k, base, shade(p.main, 0.6), Math.max(1, k));
    f.ellipse(cx, base - 9 * k - bob, 12 * k, 7 * k, (x, y, nx, ny) => (ny < -0.4 ? shade(p.main, 1.25) : ny > 0.5 ? shade(p.main, 0.7) : p.main));
    for (let s = 0; s < 4; s++) f.px(cx + (-6 + s * 4) * k, base - 13 * k - bob, shade(p.main, 1.4));
    // claws (front one snaps forward)
    for (const [ax, big] of [[-11, 0], [12, 1]]) {
      const x = cx + (ax + (big && snap ? 5 : 0)) * k, y = base - (14 + (big ? 3 : 0)) * k - bob;
      f.line(cx + (ax > 0 ? 8 : -8) * k, base - 10 * k - bob, x, y + 3 * k, shade(p.main, 0.85), Math.max(1, 2 * k));
      f.ellipse(x, y, (big ? 5 : 3.5) * k, (big ? 4 : 3) * k, p.claw);
      f.poly([[x + 1 * k, y - (big ? 1 : 0.5) * k], [x + (big ? 7 : 5) * k, y - (snap && big ? 5 : 2) * k], [x + 2 * k, y + 1 * k]], shade(p.claw, 1.2));
    }
    for (const s of [-2, 3]) {
      f.line(cx + s * k, base - 15 * k - bob, cx + s * k, base - 19 * k - bob, shade(p.main, 0.8), 1);
      if (fr !== 'hurt') f.rect(Math.round(cx + s * k - k * 0.5), Math.round(base - 21 * k - bob), Math.max(1, Math.round(2 * k)), Math.max(1, Math.round(2 * k)), [20, 20, 30]);
    }
    if (fr === 'cast') for (let a = 0; a < 6; a++) f.ellipse(cx + (a - 3) * 4 * k, base - 24 * k - (a % 2) * 3 * k, 1.2 * k, 1.2 * k, p.accent);
  },
  toad(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const hop = fr === 'atk0' ? -4 * k : fr === 'idle1' ? -k : 0;
    const dx = (fr === 'atk1' ? 6 : fr === 'hurt' ? -4 : 0) * k, puff = fr === 'cast' ? 1.25 : 1;
    const cx = ox + S / 2 + dx, base = oy + S - 3 * k;
    f.ellipse(cx - 8 * k, base - 4 * k, 6 * k, 4 * k, shade(p.main, 0.75));
    f.ellipse(cx, base - 10 * k + hop, 13 * k, 9 * k * puff, (x, y, nx, ny) => (ny > 0.35 ? p.belly : nx < -0.4 && ny < -0.2 ? shade(p.main, 1.2) : p.main));
    for (let s = 0; s < 6; s++) f.px(cx + (-9 + ((s * 7) % 16)) * k, base - (13 + (s % 3) * 2) * k + hop, p.spots);
    for (const ex of [4, 10]) {
      f.ellipse(cx + ex * k, base - 18 * k + hop, 3 * k, 3 * k, shade(p.main, 1.1));
      if (fr !== 'hurt') f.rect(Math.round(cx + (ex + 0.5) * k), Math.round(base - 19 * k + hop), Math.max(1, Math.round(1.5 * k)), Math.max(1, Math.round(2 * k)), [20, 20, 20]);
    }
    f.line(cx + 3 * k, base - 11 * k + hop, cx + 12 * k, base - 12 * k + hop, shade(p.main, 0.5), 1);
    f.ellipse(cx + 9 * k, base - 3 * k, 5 * k, 3 * k, shade(p.main, 0.9));
    if (fr === 'atk1') f.line(cx + 12 * k, base - 12 * k, cx + 22 * k, base - 14 * k, p.tongue, Math.max(1, 1.5 * k));
    if (fr === 'cast') for (let a = 0; a < 7; a++) f.px(cx + 14 * k + a * 2 * k, base - 20 * k - Math.sin(a) * 3 * k, p.accent);
  },
  snake(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const dx = (fr === 'atk1' ? 7 : fr === 'hurt' ? -4 : 0) * k, rise = fr === 'atk0' ? 4 * k : fr === 'idle1' ? k : 0;
    const x0 = ox + 4 * k + dx, base = oy + S - 4 * k;
    let px = x0, py = base;
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      const x = x0 + t * 22 * k, y = base - Math.sin(t * Math.PI * 1.5) * 3 * k - (t > 0.75 ? (t - 0.75) * 50 * k + rise : 0);
      f.ellipse(x, y, (3.2 - t * 0.6) * k, (3 - t * 0.5) * k, i % 3 === 0 ? p.band : p.main);
      px = x;
      py = y;
    }
    const hx = px + 3 * k, hy = py - 2 * k;
    f.ellipse(hx, hy, 4.5 * k, 3.2 * k, p.main);
    if (fr !== 'hurt') f.rect(Math.round(hx + 1 * k), Math.round(hy - 1.5 * k), Math.max(1, Math.round(1.5 * k)), Math.max(1, Math.round(1.5 * k)), p.eye);
    if (fr === 'atk1' || fr === 'idle1') f.line(hx + 4 * k, hy + 1 * k, hx + 8 * k, hy + (fr === 'atk1' ? 3 : 1) * k, p.tongue, 1);
    if (fr === 'atk1') for (const s of [0, 2]) f.line(hx + (2 + s) * k, hy + 2 * k, hx + (2 + s) * k, hy + 4 * k, [250, 250, 240], 1);
    if (fr === 'cast') for (let a = 0; a < 8; a++) f.px(hx + Math.cos(a * 0.8) * 8 * k, hy + Math.sin(a * 0.8) * 6 * k, p.accent);
  },
  /** a walking thicket with a glowing heart */
  bramble(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const dx = (fr === 'atk1' ? 6 : fr === 'hurt' ? -4 : 0) * k, sway = fr === 'idle1' ? k : 0;
    const cx = ox + S / 2 + dx, base = oy + S - 2 * k;
    f.line(cx - 4 * k, base - 8 * k, cx - 7 * k, base, p.wood, Math.max(1, 2 * k));
    f.line(cx + 4 * k, base - 8 * k, cx + 6 * k, base, p.wood, Math.max(1, 2 * k));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      f.ellipse(cx + Math.cos(a) * 8 * k + sway * (i % 2), base - 17 * k + Math.sin(a) * 7 * k, 5.5 * k, 5 * k, i % 3 === 0 ? shade(p.main, 0.75) : i % 3 === 1 ? p.main : shade(p.main, 1.15));
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.3;
      const r = 13 * k;
      f.line(cx + Math.cos(a) * 9 * k, base - 17 * k + Math.sin(a) * 8 * k, cx + Math.cos(a) * r + sway, base - 17 * k + Math.sin(a) * r * 0.85, p.wood, 1);
      f.px(cx + Math.cos(a) * r + sway, base - 17 * k + Math.sin(a) * r * 0.85, p.thorn);
    }
    for (const [bx, by] of [[-6, -22], [5, -12], [7, -24], [-8, -12]]) f.ellipse(cx + bx * k, base + by * k, 1.4 * k, 1.4 * k, p.berry);
    f.ellipse(cx + 2 * k, base - 17 * k, 3 * k, 3 * k, fr === 'cast' ? [255, 255, 210] : p.heart);
    if (fr !== 'hurt') {
      f.rect(Math.round(cx + 3 * k), Math.round(base - 20 * k), Math.max(1, Math.round(1.5 * k)), Math.max(1, Math.round(2 * k)), [30, 20, 10]);
      f.rect(Math.round(cx + 7 * k), Math.round(base - 20 * k), Math.max(1, Math.round(1.5 * k)), Math.max(1, Math.round(2 * k)), [30, 20, 10]);
    }
    if (fr === 'atk1') f.line(cx + 10 * k, base - 18 * k, cx + 21 * k, base - 22 * k, p.wood, Math.max(1, 1.5 * k));
    if (fr === 'cast') for (let a = 0; a < 10; a++) f.px(cx + Math.cos(a * 0.63) * 17 * k, base - 17 * k + Math.sin(a * 0.63) * 15 * k, p.heart);
  },
  /** a small fire imp with bat wings and a pitchfork tail */
  imp(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const dx = (fr === 'atk1' ? 6 : fr === 'hurt' ? -4 : 0) * k, hov = fr === 'idle1' ? -k : 0;
    const cx = ox + S / 2 + dx, base = oy + S - 5 * k + hov;
    const wing = fr === 'idle1' ? [[0, 0], [-10, -12], [-8, -6], [-12, -5], [-4, 2]] : [[0, 0], [-11, -6], [-8, -2], [-12, 1], [-4, 3]];
    f.poly(wing.map(([x, y]) => [cx - 2 * k + x * k, base - 16 * k + y * k]), p.wing);
    f.line(cx - 4 * k, base - 6 * k, cx - 12 * k, base - 2 * k, shade(p.main, 0.8), 1);
    f.poly([[cx - 12 * k, base - 4 * k], [cx - 15 * k, base - 2 * k], [cx - 12 * k, base]], p.horn);
    f.line(cx - 3 * k, base - 5 * k, cx - 4 * k, base, shade(p.main, 0.7), Math.max(1, 1.5 * k));
    f.line(cx + 2 * k, base - 5 * k, cx + 3 * k, base, shade(p.main, 0.7), Math.max(1, 1.5 * k));
    f.ellipse(cx, base - 10 * k, 6 * k, 6 * k, (x, y, nx, ny) => (ny > 0.3 ? p.belly : p.main));
    f.ellipse(cx + 2 * k, base - 19 * k, 6 * k, 5.5 * k, p.main);
    f.poly([[cx - 2 * k, base - 22 * k], [cx - 3 * k, base - 29 * k], [cx + 1 * k, base - 23 * k]], p.horn);
    f.poly([[cx + 4 * k, base - 23 * k], [cx + 7 * k, base - 29 * k], [cx + 7 * k, base - 22 * k]], p.horn);
    if (fr !== 'hurt') {
      f.rect(Math.round(cx + 3 * k), Math.round(base - 21 * k), Math.max(1, Math.round(2 * k)), Math.max(1, Math.round(2 * k)), p.eye);
      f.rect(Math.round(cx + 7 * k), Math.round(base - 21 * k), Math.max(1, Math.round(2 * k)), Math.max(1, Math.round(2 * k)), p.eye);
    }
    f.line(cx + 3 * k, base - 16 * k, cx + 8 * k, base - 17 * k, [40, 10, 10], 1);
    // a little fireball in the hand
    const fx = cx + (fr === 'atk1' ? 13 : 9) * k, fy = base - (fr === 'atk0' ? 18 : 11) * k;
    f.ellipse(fx, fy, 3 * k, 3 * k, p.fire);
    f.ellipse(fx, fy, 1.5 * k, 1.5 * k, [255, 250, 210]);
    if (fr === 'cast') for (let a = 0; a < 9; a++) f.px(fx + Math.cos(a * 0.7) * 7 * k, fy + Math.sin(a * 0.7) * 7 * k, p.fire);
  },
  /** an ash-grey soldier of the old garrison: helm, cloak, notched sword */
  soldier(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const dx = (fr === 'atk1' ? 7 : fr === 'hurt' ? -4 : 0) * k, bob = fr === 'idle1' ? k : 0;
    const cx = ox + S / 2 + dx - 2 * k, base = oy + S - 2 * k;
    f.poly([[cx - 9 * k, base - 3 * k], [cx - 7 * k, base - 26 * k + bob], [cx + 1 * k, base - 26 * k + bob], [cx - 1 * k, base - 2 * k]], p.cloak);
    f.rect(Math.round(cx - 4 * k), Math.round(base - 10 * k), Math.max(1, Math.round(3 * k)), Math.round(10 * k), shade(p.armor, 0.6));
    f.rect(Math.round(cx + 1 * k), Math.round(base - 10 * k), Math.max(1, Math.round(3 * k)), Math.round(10 * k), shade(p.armor, 0.75));
    f.rect(Math.round(cx - 6 * k), Math.round(base - 25 * k + bob), Math.round(12 * k), Math.round(16 * k), p.armor);
    f.rect(Math.round(cx - 6 * k), Math.round(base - 25 * k + bob), Math.round(12 * k), Math.max(1, Math.round(2 * k)), shade(p.armor, 1.3));
    f.rect(Math.round(cx - 6 * k), Math.round(base - 13 * k + bob), Math.round(12 * k), Math.max(1, Math.round(2 * k)), p.trim);
    f.ellipse(cx + 1 * k, base - 30 * k + bob, 5.5 * k, 5.5 * k, shade(p.armor, 1.1));
    f.rect(Math.round(cx - 1 * k), Math.round(base - 31 * k + bob), Math.round(7 * k), Math.max(1, Math.round(1.5 * k)), [20, 14, 16]);
    if (fr !== 'hurt') f.rect(Math.round(cx + 3 * k), Math.round(base - 31 * k + bob), Math.max(1, Math.round(1.5 * k)), Math.max(1, Math.round(1.5 * k)), p.eye);
    f.poly([[cx - 1 * k, base - 35 * k + bob], [cx + 1 * k, base - 41 * k + bob], [cx + 3 * k, base - 35 * k + bob]], p.plume);
    // sword arm
    const up = fr === 'atk0';
    const hx = cx + 8 * k, hy = base - (up ? 30 : 18) * k + bob;
    f.line(cx + 5 * k, base - 22 * k + bob, hx, hy, shade(p.armor, 0.9), Math.max(1, 2 * k));
    const tx = up ? hx - 2 * k : fr === 'atk1' ? hx + 16 * k : hx + 8 * k, ty = up ? hy - 16 * k : fr === 'atk1' ? hy + 2 * k : hy - 12 * k;
    f.line(hx, hy, tx, ty, p.blade, Math.max(1, 1.6 * k));
    f.line(hx - 2 * k, hy + 1 * k, hx + 2 * k, hy - 1 * k, p.trim, 1);
    if (fr === 'cast') for (let a = 0; a < 10; a++) f.px(cx + Math.cos(a * 0.63) * 15 * k, base - 20 * k + Math.sin(a * 0.63) * 17 * k, p.ember);
  },
  /** Old Silvergill: a huge whiskered river eel rising from the water (S = 72) */
  eel(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const dx = (fr === 'atk1' ? 6 : fr === 'hurt' ? -4 : 0) * k, rise = fr === 'atk0' ? 3 * k : fr === 'idle1' ? k : 0;
    const base = oy + S - 4 * k;
    // water ring
    f.ellipse(ox + S / 2, base, 17 * k, 3 * k, p.water);
    f.ellipse(ox + S / 2, base, 12 * k, 1.8 * k, shade(p.water, 1.3));
    let lx = 0, ly = 0;
    const body = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28;
      const x = ox + S / 2 - 8 * k + dx * t + Math.sin(t * 3.2) * 6 * k * (1 - t);
      const y = base - 2 * k - t * 25 * k - rise * t;
      body.push([x, y, (5.2 - t * 1.5) * k]);
    }
    // a ragged fin along the back (drawn first: the body covers its root)
    for (let i = 3; i < 26; i += 3) {
      const [x, y, r] = body[i];
      f.poly([[x - r + 1, y - 2 * k], [x - r - 3.5 * k, y - (i % 2 ? 3 : 1) * k], [x - r + 1, y + 2 * k]], p.fin);
    }
    for (const [x, y, r] of body) f.ellipse(x, y, r, 4 * k, (xx, yy, nx) => (nx > 0.35 ? p.belly : nx < -0.5 ? shade(p.main, 0.7) : p.main));
    for (let i = 2; i < 28; i += 4) f.px(body[i][0] - 2 * k, body[i][1], shade(p.main, 1.4));
    [lx, ly] = body[28];
    const hx = lx + 4 * k, hy = ly - 1 * k;
    f.ellipse(hx, hy, 7 * k, 5 * k, p.main);
    f.poly([[hx + 4 * k, hy - 1 * k], [hx + (fr === 'atk1' ? 13 : 11) * k, hy + 1 * k], [hx + 4 * k, hy + 3 * k]], shade(p.main, 0.85));
    if (fr === 'atk1') for (let t = 0; t < 4; t++) f.px(hx + (6 + t * 2) * k, hy + 1 * k, [240, 240, 230]);
    // whiskers
    f.line(hx + 6 * k, hy + 2 * k, hx + 14 * k, hy + 9 * k + rise, p.whisker, 1);
    f.line(hx + 5 * k, hy + 3 * k, hx + 9 * k, hy + 12 * k, p.whisker, 1);
    if (fr !== 'hurt') {
      f.ellipse(hx + 2 * k, hy - 2 * k, 1.6 * k, 1.6 * k, p.eye);
      f.px(hx + 2.5 * k, hy - 2 * k, [10, 20, 30]);
    }
    if (fr === 'cast') for (let a = 0; a < 16; a++) f.ellipse(ox + S / 2 + Math.cos(a * 0.4) * 18 * k, base - 4 * k - Math.abs(Math.sin(a * 0.4)) * 10 * k, 0.9 * k, 0.9 * k, shade(p.water, 1.4));
  },
  /** The Weaver Queen: a great spider with a pale silk crown (S = 72) */
  spider(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const dx = (fr === 'atk1' ? 6 : fr === 'hurt' ? -4 : 0) * k, rear = fr === 'atk0' ? 3 * k : 0, step = fr === 'idle1' ? 1 : 0;
    const cx = ox + S / 2 + dx, base = oy + S - 3 * k;
    // silk threads above
    for (const tx of [-14, -4]) f.line(ox + S / 2 + tx * k, oy, ox + S / 2 + tx * k, base - 22 * k, shade(p.silk, 0.8), 1);
    // legs: 4 a side, spread like a fan, knees high (far side darker, drawn first)
    for (const near of [0, 1]) {
      for (let i = 0; i < 4; i++) {
        const back = i < 2;
        const sx = cx + (-1 + i * 2) * k + (near ? 1 : -1) * k, sy = base - 13 * k - (i > 2 ? rear : 0);
        const spread = back ? -(9 + (1 - i) * 6) : 6 + (i - 2) * 7;
        const kx = sx + spread * k * 0.65 + ((i + step) % 2) * k, ky = sy - (11 - Math.abs(i - 1.5)) * k;
        const fx = sx + spread * k + (near ? 1 : -1) * k, fy = base - (near ? 0 : 1.5) * k;
        const c = near ? p.leg : shade(p.leg, 0.6);
        f.line(sx, sy, kx, ky, c, Math.max(1, k));
        f.line(kx, ky, fx, fy, c, Math.max(1, 0.8 * k));
      }
    }
    // abdomen with an hourglass, then head + crown
    f.ellipse(cx - 9 * k, base - 15 * k, 11 * k, 9 * k, (x, y, nx, ny) => (ny < -0.4 ? shade(p.main, 1.25) : ny > 0.5 ? shade(p.main, 0.7) : p.main));
    f.poly([[cx - 11 * k, base - 20 * k], [cx - 7 * k, base - 20 * k], [cx - 9 * k, base - 15 * k]], p.mark);
    f.poly([[cx - 11 * k, base - 10 * k], [cx - 7 * k, base - 10 * k], [cx - 9 * k, base - 15 * k]], p.mark);
    const hx = cx + 6 * k, hy = base - 15 * k - rear;
    f.ellipse(hx, hy, 6.5 * k, 5.5 * k, shade(p.main, 1.1));
    for (let c = 0; c < 5; c++) f.poly([[hx + (-4 + c * 2) * k, hy - 4 * k], [hx + (-3 + c * 2) * k, hy - (8 + (c % 2) * 2) * k], [hx + (-2 + c * 2) * k, hy - 4 * k]], p.silk);
    if (fr !== 'hurt') for (const [ex, ey] of [[2, -1], [4.5, -1.5], [3, 1], [5.5, 0.5]]) f.px(hx + ex * k, hy + ey * k, p.eye);
    f.line(hx + 5 * k, hy + 3 * k, hx + (fr === 'atk1' ? 10 : 7) * k, hy + 6 * k, p.fang, Math.max(1, k));
    if (fr === 'cast') for (let a = 0; a < 14; a++) f.px(hx + 6 * k + a * 1.6 * k, hy + 2 * k + Math.sin(a * 0.9) * 3 * k, p.silk);
  },
  /** Sir Hollowhelm: an empty suit of armour that still keeps its watch (S = 72) */
  knight(f, ox, oy, S, fr, p) {
    const k = S / 40;
    const dx = (fr === 'atk1' ? 7 : fr === 'hurt' ? -4 : 0) * k, bob = fr === 'idle1' ? 0.6 * k : 0;
    const cx = ox + S / 2 + dx - 3 * k, base = oy + S - 2 * k;
    // tattered cape
    f.poly([[cx - 10 * k, base - 2 * k], [cx - 8 * k, base - 28 * k + bob], [cx + 2 * k, base - 28 * k + bob], [cx + 1 * k, base - 4 * k], [cx - 3 * k, base - 1 * k], [cx - 6 * k, base - 4 * k]], p.cape);
    // legs
    f.rect(Math.round(cx - 5 * k), Math.round(base - 11 * k), Math.round(4 * k), Math.round(11 * k), shade(p.armor, 0.7));
    f.rect(Math.round(cx + 1 * k), Math.round(base - 11 * k), Math.round(4 * k), Math.round(11 * k), shade(p.armor, 0.85));
    // body
    f.ellipse(cx, base - 19 * k + bob, 8 * k, 9 * k, (x, y, nx, ny) => (ny < -0.4 ? shade(p.armor, 1.3) : nx > 0.5 ? shade(p.armor, 0.75) : p.armor));
    f.rect(Math.round(cx - 7 * k), Math.round(base - 13 * k + bob), Math.round(14 * k), Math.max(1, Math.round(2 * k)), p.trim);
    for (const s of [-1, 1]) f.ellipse(cx + s * 8 * k, base - 25 * k + bob, 4.5 * k, 3 * k, shade(p.armor, 1.15));
    // helm: empty, a glow inside
    f.ellipse(cx + 1 * k, base - 32 * k + bob, 5.5 * k, 6 * k, shade(p.armor, 1.05));
    f.rect(Math.round(cx), Math.round(base - 33 * k + bob), Math.round(6 * k), Math.max(1, Math.round(1.6 * k)), [10, 8, 14]);
    if (fr !== 'hurt') f.rect(Math.round(cx + 2.5 * k), Math.round(base - 33 * k + bob), Math.max(1, Math.round(2 * k)), Math.max(1, Math.round(1.6 * k)), p.glow);
    f.poly([[cx - 2 * k, base - 37 * k + bob], [cx - 6 * k, base - 44 * k + bob], [cx + 1 * k, base - 38 * k + bob]], p.plume);
    // shield (sun / moon face) on the near arm
    f.ellipse(cx + 8 * k, base - 17 * k + bob, 5 * k, 7 * k, (x, y, nx, ny) => (nx * nx + ny * ny > 0.62 ? p.trim : p.shield));
    f.ellipse(cx + 8.5 * k, base - 17 * k + bob, 2.2 * k, 2.2 * k, p.sun);
    f.ellipse(cx + 9.3 * k, base - 17.6 * k + bob, 1.7 * k, 1.7 * k, p.shield);
    // greatsword raised behind / swung forward
    const up = fr === 'atk0' || fr === 'cast';
    const hx = cx - 6 * k, hy = base - 22 * k + bob;
    const tx = fr === 'atk1' ? cx + 22 * k : up ? cx - 4 * k : cx - 14 * k, ty = fr === 'atk1' ? base - 12 * k : up ? base - 48 * k : base - 42 * k;
    f.line(hx, hy, tx, ty, p.blade, Math.max(1, 2 * k));
    f.line(hx - 2 * k, hy - 1 * k, hx + 2 * k, hy + 1 * k, p.trim, Math.max(1, k));
    if (fr === 'cast') for (let a = 0; a < 16; a++) f.px(cx + Math.cos(a * 0.4) * 17 * k, base - 22 * k + Math.sin(a * 0.4) * 19 * k, p.glow);
  },
  /** The boss: an armoured warden of ash holding a cracked lantern (S = 96). */
  warden(f, ox, oy, S, fr, p) {
    const dx = fr === 'atk1' ? 8 : fr === 'hurt' ? -5 : 0;
    const bob = fr === 'idle1' ? 1 : 0;
    const cx = ox + S / 2 + dx - 6, base = oy + S - 3;
    // tattered robe
    f.poly([[cx - 22, base], [cx - 14, base - 46 + bob], [cx + 14, base - 46 + bob], [cx + 24, base], [cx + 16, base - 4], [cx + 8, base], [cx, base - 5], [cx - 8, base], [cx - 15, base - 4]], (x, y) => (y > base - 10 ? shade(p.robe, 0.7) : p.robe));
    // armour chest
    f.ellipse(cx, base - 50 + bob, 18, 14, (x, y, nx, ny) => (ny < -0.4 ? shade(p.armor, 1.25) : nx > 0.5 ? shade(p.armor, 0.75) : p.armor));
    f.rect(cx - 2, base - 60 + bob, 4, 18, p.ember);
    // pauldrons
    for (const s of [-1, 1]) f.ellipse(cx + s * 19, base - 58 + bob, 9, 6, (x, y, nx, ny) => (ny < -0.2 ? shade(p.armor, 1.2) : p.armor));
    // helm with horns
    f.ellipse(cx + 2, base - 70 + bob, 10, 10, shade(p.armor, 0.9));
    f.poly([[cx - 6, base - 76 + bob], [cx - 16, base - 92 + bob], [cx - 3, base - 79 + bob]], p.horn);
    f.poly([[cx + 8, base - 77 + bob], [cx + 18, base - 92 + bob], [cx + 11, base - 75 + bob]], p.horn);
    f.rect(cx - 1, base - 72 + bob, 12, 3, [20, 10, 10]);
    if (fr !== 'hurt') {
      f.rect(cx + 3, base - 72 + bob, 2, 2, p.ember);
      f.rect(cx + 8, base - 72 + bob, 2, 2, p.ember);
    }
    // arm + lantern (front) / blade
    const ax = cx + 20, ay = base - 52 + bob + (fr === 'atk0' ? -10 : 0);
    f.line(cx + 14, base - 56 + bob, ax, ay + 10, p.armor, 5);
    const lx = ax + (fr === 'atk1' ? 10 : 4), ly = ay + (fr === 'atk1' ? 6 : 14);
    f.line(ax, ay + 10, lx, ly - 6, [60, 50, 50], 1);
    f.rect(lx - 5, ly - 6, 10, 12, [70, 60, 60]);
    f.rect(lx - 3, ly - 4, 6, 8, fr === 'cast' ? [255, 250, 200] : p.ember);
    // back arm with a great blade
    f.line(cx - 14, base - 56 + bob, cx - 26, base - 40 + bob, shade(p.armor, 0.8), 5);
    f.line(cx - 28, base - 40 + bob, cx - 30, base - 8 + bob, p.blade, 4);
    if (fr === 'cast') for (let a = 0; a < 18; a++) f.px(lx + Math.cos(a * 0.35) * 16, ly + Math.sin(a * 0.35) * 16, p.ember);
    // ash motes
    for (let k = 0; k < 14; k++) f.px(cx - 30 + ((k * 41 + (fr === 'idle1' ? 3 : 0)) % 70), base - 20 - ((k * 29) % 70), shade(p.robe, 1.6));
  },
};

/** A 4 × 2 sheet of a monster kind at frame size S. */
export function monsterSheet(kind, S, palette) {
  const f = new PX(S * 4, S * 2);
  frames.forEach((fr, i) => {
    const t = new PX(S, S);
    DRAW[kind](t, 0, 0, S, fr, palette);
    if (fr === 'hurt') for (let k = 0; k < t.d.length; k += 4) if (t.d[k + 3]) (t.d[k] = Math.min(255, t.d[k] + 70)), (t.d[k + 1] = Math.min(255, t.d[k + 1] + 40));
    t.outline();
    f.blit(t, (i % 4) * S, Math.floor(i / 4) * S);
  });
  return f;
}

export { mixc };
