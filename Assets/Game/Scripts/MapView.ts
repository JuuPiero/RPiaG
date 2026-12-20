// The parchment map of Cloudvale, drawn once from the walk / region grid and the terrain heights (1 px = 1 m,
// north up like the camera), shown as the HUD minimap and as the world map (Menu ▸ Map, the Map key) with markers:
// the party, the tracked quest's target, shrines, the inn and the shops. Fast travel between visited shrines
// happens from the world map (GameManager.openMap).
import { Terrain } from '@pia/core';
import { World } from './World';

export interface MapMarker {
  x: number;
  z: number;
  kind: 'player' | 'target' | 'shrine' | 'shrineOff' | 'inn' | 'shop' | 'smith';
  /** the player's facing (radians, 0 = north / up) */
  angle?: number;
  label?: string;
  selected?: boolean;
}

/** Parchment colours of the terrain layers, by layer name. */
const LAYER_RGB: Record<string, [number, number, number]> = {
  Meadow: [206, 204, 142],
  LushGrass: [176, 196, 124],
  Path: [232, 204, 150],
  Cliff: [146, 132, 114],
  Cobble: [204, 190, 166],
  Sand: [236, 220, 170],
  ForestFloor: [132, 150, 98],
  Snow: [236, 238, 240],
  SnowPath: [214, 206, 190],
  Ice: [186, 210, 226],
  FrostRock: [150, 150, 158],
  CryptRock: [104, 98, 96],
};

export class MapView {
  readonly base: HTMLCanvasElement;
  private mini: HTMLCanvasElement | null = null;
  private miniCtx: CanvasRenderingContext2D | null = null;

  constructor() {
    this.base = document.createElement('canvas');
    this.rebuild();
  }

  /** Redraws the parchment for the current area (World's grid). */
  rebuild() {
    this.base.width = World.width;
    this.base.height = World.height;
    this.draw();
  }

  /**
   * The parchment: the terrain's own layers (grass, paths, cobbles, sand, forest floor, cliffs) in map colours,
   * hill shading from the north-west, the river, buildings / walls darker, trees as dots, old-paper grain.
   */
  private draw() {
    const w = World.width, h = World.height, ctx = this.base.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const terrain = Terrain.activeTerrain;
    const td = terrain?.terrainData ?? null;
    // heights every 2 m (the terrain is smooth; a full-resolution pass would cost 130k samples)
    const hw = Math.ceil(w / 2) + 1, hh = Math.ceil(h / 2) + 1;
    const H = new Float32Array(hw * hh);
    for (let j = 0; j < hh; j++) for (let i = 0; i < hw; i++) H[j * hw + i] = World.groundY(World.ox + i * 2, World.oz + j * 2);
    const height = (i: number, j: number) => {
      const fi = Math.max(0, Math.min(hw - 1.001, i / 2)), fj = Math.max(0, Math.min(hh - 1.001, j / 2));
      const i0 = Math.floor(fi), j0 = Math.floor(fj), ti = fi - i0, tj = fj - j0;
      const a = H[j0 * hw + i0], b = H[j0 * hw + i0 + 1], c = H[(j0 + 1) * hw + i0], d = H[(j0 + 1) * hw + i0 + 1];
      return (a * (1 - ti) + b * ti) * (1 - tj) + (c * (1 - ti) + d * ti) * tj;
    };
    // terrain → map pixel mapping (the terrain may not cover the grid exactly)
    const tp = terrain?.getPosition(), size = td?.size;
    const ares = td?.alphamapResolution ?? 0, layers = td?.alphamapLayers ?? 0;
    const layerRgb = (td?.terrainLayers ?? []).map((l) => LAYER_RGB[l?.name ?? ''] ?? [200, 188, 150]);
    const WATER_LEVEL = World.waterLevel;
    let rowA: number[][] | null = null, rowJ = -1;
    for (let j = 0; j < h; j++) {
      const wz = World.oz + j + 0.5;
      if (td && tp && size && ares) {
        const aj = Math.floor(((wz - tp.z) / size.z) * ares);
        if (aj !== rowJ) {
          rowJ = aj;
          rowA = aj >= 0 && aj < ares ? td.getAlphamaps(0, aj, ares, 1)[0] : null;
        }
      }
      for (let i = 0; i < w; i++) {
        const cell = World.grid[j * w + i];
        const walk = cell & 1, region = cell >> 1;
        const y = height(i, j);
        let r = 200, g = 188, b = 150;
        if (rowA && tp && size) {
          const ai = Math.floor(((World.ox + i + 0.5 - tp.x) / size.x) * ares);
          const wts = rowA[Math.max(0, Math.min(ares - 1, ai))];
          r = g = b = 0;
          let sum = 0;
          for (let l = 0; l < layers && l < layerRgb.length; l++) {
            const k = wts[l];
            r += layerRgb[l][0] * k;
            g += layerRgb[l][1] * k;
            b += layerRgb[l][2] * k;
            sum += k;
          }
          if (sum > 0) (r /= sum), (g /= sum), (b /= sum);
          else (r = 200), (g = 188), (b = 150);
        }
        // light from the north-west, steep slopes darker
        const gx = height(i + 1, j) - height(i - 1, j), gz = height(i, j + 1) - height(i, j - 1);
        const shade = Math.max(-0.4, Math.min(0.3, -(gx + gz) * 0.16));
        const steep = Math.min(0.35, Math.hypot(gx, gz) * 0.05);
        if (y < WATER_LEVEL && !walk) {
          const depth = Math.min(1, (WATER_LEVEL - y) / 2.5);
          r = 150 - 60 * depth;
          g = 186 - 50 * depth;
          b = 196 - 20 * depth;
        } else if (!walk) {
          // buildings, walls, fences, cliffs, thick woods: darker ink
          const k = region === 4 ? 0.62 : 0.74;
          r *= k;
          g *= k;
          b *= k * 0.95;
        }
        const l = (1 + shade) * (1 - steep);
        // parchment grain
        const n = (((i * 73856093) ^ (j * 19349663)) >>> 0) % 13;
        const o = (j * w + i) * 4;
        img.data[o] = Math.min(255, r * l + n - 6);
        img.data[o + 1] = Math.min(255, g * l + n - 6);
        img.data[o + 2] = Math.min(255, b * l + n - 8);
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // trees: dark green dots with a light top-left
    if (td && tp && size) {
      const n = td.treeInstanceCount;
      for (let k = 0; k < n; k++) {
        const t = td.getTreeInstance(k);
        const x = tp.x + t.position.x * size.x - World.ox, z = tp.z + t.position.z * size.z - World.oz;
        const rr = 1.1 + t.widthScale * 0.7;
        ctx.fillStyle = 'rgba(40, 62, 30, 0.85)';
        ctx.beginPath();
        ctx.arc(x, z, rr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(120, 150, 80, 0.7)';
        ctx.beginPath();
        ctx.arc(x - rr * 0.3, z - rr * 0.3, rr * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // a vignette of old paper
    const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.75);
    grad.addColorStop(0, 'rgba(60, 40, 10, 0)');
    grad.addColorStop(1, 'rgba(60, 40, 10, 0.4)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  /** Map pixel of a world position. */
  static px(x: number, z: number): [number, number] {
    return [x - World.ox, z - World.oz];
  }

  // ---------------------------------------------------------------- minimap
  /** The round HUD minimap (inside `parent`). */
  attachMinimap(parent: HTMLElement) {
    const box = document.createElement('div');
    box.id = 'minimap';
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    box.appendChild(c);
    const n = document.createElement('div');
    n.className = 'mm-north';
    n.textContent = 'N';
    box.appendChild(n);
    parent.appendChild(box);
    this.mini = c;
    this.miniCtx = c.getContext('2d');
  }

  /** Redraws the minimap: `radius` metres around (x, z). */
  updateMinimap(x: number, z: number, markers: MapMarker[], radius = 42) {
    const ctx = this.miniCtx;
    if (!ctx || !this.mini) return;
    const s = this.mini.width, scale = s / (radius * 2);
    const [px, pz] = MapView.px(x, z);
    ctx.save();
    ctx.clearRect(0, 0, s, s);
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#2a2418';
    ctx.fillRect(0, 0, s, s);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.base, px - radius, pz - radius, radius * 2, radius * 2, 0, 0, s, s);
    for (const m of markers) {
      let mx = s / 2 + (m.x - x) * scale, mz = s / 2 + (m.z - z) * scale;
      const dx = mx - s / 2, dz = mz - s / 2, d = Math.hypot(dx, dz), edge = s / 2 - 9;
      // off-map targets stick to the rim
      if (d > edge) {
        if (m.kind !== 'target') continue;
        mx = s / 2 + (dx / d) * edge;
        mz = s / 2 + (dz / d) * edge;
      }
      drawMarker(ctx, m, mx, mz, 1);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- world map
  /** Draws the whole map with markers into a canvas of `size` px (the world map screen). */
  render(target: HTMLCanvasElement, markers: MapMarker[], regionNames: Record<number, string>) {
    const size = target.width, k = size / World.width;
    const ctx = target.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.base, 0, 0, size, size);
    // region names at the middle of their walkable cells
    ctx.font = 'italic 15px Georgia, serif';
    ctx.textAlign = 'center';
    for (const [id, name] of Object.entries(regionNames)) {
      const c = regionCentre(Number(id));
      if (!c) continue;
      ctx.fillStyle = 'rgba(255, 244, 214, 0.7)';
      ctx.fillText(name, c[0] * k + 1, c[1] * k + 1);
      ctx.fillStyle = '#3a2810';
      ctx.fillText(name, c[0] * k, c[1] * k);
    }
    for (const m of markers) {
      const [mx, mz] = MapView.px(m.x, m.z);
      drawMarker(ctx, m, mx * k, mz * k, 1.35);
    }
  }
}

const centres = new Map<number, [number, number] | null>();
function regionCentre(region: number): [number, number] | null {
  if (centres.has(region)) return centres.get(region)!;
  let sx = 0, sz = 0, n = 0;
  const w = World.width;
  for (let j = 0; j < World.height; j += 2)
    for (let i = 0; i < w; i += 2) {
      const c = World.grid[j * w + i];
      if (c & 1 && c >> 1 === region) (sx += i), (sz += j), n++;
    }
  const r: [number, number] | null = n ? [sx / n, sz / n] : null;
  centres.set(region, r);
  return r;
}

function drawMarker(ctx: CanvasRenderingContext2D, m: MapMarker, x: number, y: number, k: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineWidth = 1.5;
  switch (m.kind) {
    case 'player':
      ctx.rotate(m.angle ?? 0);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fillStyle = '#fff6d8';
      ctx.strokeStyle = '#3a1c08';
      ctx.fill();
      ctx.stroke();
      break;
    case 'target': {
      const t = (performance.now() / 600) % 1;
      ctx.beginPath();
      ctx.arc(0, 0, 6 + t * 8, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 210, 90, ${1 - t})`;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 7);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fillStyle = '#ffc94a';
      ctx.strokeStyle = '#5a3000';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'shrine':
    case 'shrineOff':
      ctx.beginPath();
      ctx.arc(0, 0, m.selected ? 8 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = m.kind === 'shrine' ? (m.selected ? '#fff3b0' : '#f5c060') : 'rgba(120, 110, 90, 0.8)';
      ctx.strokeStyle = m.selected ? '#ffffff' : '#4a2a08';
      ctx.lineWidth = m.selected ? 2.5 : 1.5;
      ctx.fill();
      ctx.stroke();
      if (m.kind === 'shrine') {
        ctx.fillStyle = '#7a3a00';
        ctx.fillRect(-1, -3, 2, 6);
      }
      break;
    default: {
      // inn / shops: a small sign
      ctx.fillStyle = m.kind === 'inn' ? '#c8693a' : m.kind === 'smith' ? '#6a7a8a' : '#4a8a5a';
      ctx.strokeStyle = '#2a1808';
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.kind === 'inn' ? 'I' : m.kind === 'smith' ? 'W' : 'S', 0, 0.5);
    }
  }
  ctx.restore();
  if (m.label && k > 1.2) {
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 244, 214, 0.85)';
    ctx.fillText(m.label, x + 1, y - 13);
    ctx.fillStyle = '#2a1808';
    ctx.fillText(m.label, x, y - 14);
  }
}
