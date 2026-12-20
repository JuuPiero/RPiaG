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
