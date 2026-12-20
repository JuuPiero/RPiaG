// The areas of "A New Chapter" (v1.5, ROADMAP phase 4), built into the same scene as Cloudvale, far from it:
//   Saltmere Harbour (regions 7 town, 8 Gullwing Coast, 9 Brinewatch Isle) — a fishing town, the sea, piers, a ferry
//     to the isle and its lighthouse;
//   Frostpeak Pass (10 road, 11 Mirrorfrost Lake, 12 Wyrmcrown Summit) — a snow pass, a frozen lake, a lodge;
//   the Emberhold Undercroft (13, and 14 = the Deep Sanctum of the post-game) — a sunken maze of light puzzles.
// Each area = a root object "Area <name>" (GameManager shows only the party's area) holding its own Terrain + Terrain
// Data, props, NPCs, chests, spawns, shrines, triggers and travel points, plus a walk / region grid file
// (Data/Walk <name>.json). Places.json lists the areas (bounds, water level, piers) and the travel destinations.
// Coordinates below are area-local metres (0..size); `origin` is where local (0, 0) lies in the world.
import { fbm, ridged, rng, clamp, smooth } from './noise.mjs';
import { Img } from './textures.mjs';
import * as P from './whpaint.mjs';
import * as WM from './whmodels.mjs';

const mixv = (a, b, t) => a + (b - a) * t;
const catmull = (pts, step = 1) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      out.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};

/** Paths as polylines with half widths; `dist(x, z)` = distance to the nearest minus its half width. */
class Paths {
  constructor(list) {
    this.segs = [];
    for (const [pts, w] of list) {
      const d = catmull(pts, 2);
      for (let i = 0; i < d.length - 1; i++) this.segs.push([d[i], d[i + 1], w]);
    }
    this.BK = 12;
    this.buckets = new Map();
    this.segs.forEach(([a, b], i) => {
      for (const p of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]])
        for (let u = -1; u <= 1; u++)
          for (let v = -1; v <= 1; v++) {
            const k = `${Math.floor(p[0] / this.BK) + u},${Math.floor(p[1] / this.BK) + v}`;
            if (!this.buckets.has(k)) this.buckets.set(k, new Set());
            this.buckets.get(k).add(i);
          }
    });
  }
  dist(x, z) {
    const list = this.buckets.get(`${Math.floor(x / this.BK)},${Math.floor(z / this.BK)}`);
    if (!list) return 99;
    let best = 99;
    for (const i of list) {
      const [[ax, az], [bx, bz], w] = this.segs[i];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / l2);
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - w);
    }
    return best;
  }
}

const gauss = (x, z, c, s) => Math.exp(-((x - c[0]) ** 2 + (z - c[1]) ** 2) / (2 * s * s));

/** One area: its height field, objects, trees, grass, walk grid. */
class Area {
  constructor(ctx, def) {
    this.ctx = ctx;
    this.def = def;
    this.S = def.size;
    this.maxH = def.maxH;
    this.res = (ctx.quick ? def.size / 2 : def.size) + 1;
    this.ares = ctx.quick ? def.size / 2 : def.size;
    this.dres = ctx.quick ? def.size / 2 : def.size;
    this.ox = def.origin[0];
    this.oz = def.origin[1];
    this.circles = [];
    this.boxes = [];
    this.segs = [];
    this.treeFree = [];
    this.decks = [];
    this.trees = [];
    this.travel = {};
    this.places = {};
    this.R = rng(def.seed ?? 5);
    const RES = this.res;
    this.heights = new Float32Array(RES * RES);
    for (let j = 0; j < RES; j++)
      for (let i = 0; i < RES; i++) this.heights[j * RES + i] = clamp(def.height((i / (RES - 1)) * this.S, (j / (RES - 1)) * this.S) / this.maxH);
    this.root = ctx.obj(`Area ${def.name}`, [ctx.tr()]);
    this.G = {};
    for (const n of ['Buildings', 'Props', 'Characters', 'Chests', 'Shrines', 'Spawns', 'Triggers', 'Travel']) this.G[n] = this.group(n);
  }

  hAt(x, z) {
    const S = this.S, RES = this.res, H = this.heights;
    const fx = clamp(x / S) * (RES - 1), fz = clamp(z / S) * (RES - 1);
    const i = Math.min(RES - 2, Math.floor(fx)), j = Math.min(RES - 2, Math.floor(fz));
    const tx = fx - i, tz = fz - j;
    const a = H[j * RES + i], b = H[j * RES + i + 1], c = H[(j + 1) * RES + i], d = H[(j + 1) * RES + i + 1];
    return (tx + tz <= 1 ? a + (b - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (b - d) * (1 - tz)) * this.maxH;
  }
  slopeDeg(x, z) {
    const dx = (this.hAt(x + 0.7, z) - this.hAt(x - 0.7, z)) / 1.4, dz = (this.hAt(x, z + 0.7) - this.hAt(x, z - 0.7)) / 1.4;
    return (Math.atan(Math.hypot(dx, dz)) * 180) / Math.PI;
  }
  /** world position of a local point on the ground */
  W(x, z, up = 0) {
    return [x + this.ox, this.hAt(x, z) + up, z + this.oz];
  }
  wx(x) {
    return x + this.ox;
  }
  wz(z) {
    return z + this.oz;
  }
  group(name, parent = this.root) {
    return this.ctx.obj(name, [this.ctx.tr()], { parent: parent.id });
  }
  /** A model instance (one child per part), like make-world's place(). */
  place(g, name, modelName, x, z, yawDeg = 0, scale = 1, opts = {}) {
    const { ctx } = this;
    const m = ctx.models[modelName];
    if (!m) throw new Error(`no model ${modelName}`);
    const y = opts.y ?? this.hAt(x, z) + (opts.up ?? 0);
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    const o = ctx.obj(name, [ctx.tr([x + this.ox, y, z + this.oz], [0, yawDeg, 0], s), ...(opts.comps ?? [])], { parent: g.id, active: opts.active ?? true });
    for (const part of m.parts) {
      if (opts.skip?.includes(part)) continue;
      const mm = opts.mats?.[part] ?? ctx.partMat[part] ?? ctx.mats.wood;
      ctx.child(o, part, [ctx.tr(), ...ctx.meshComps(`${m.guid}#mesh:${part}`, mm, !['water', 'glass', 'core'].includes(part))]);
    }
    if (opts.block) {
      const [kind, ...v] = opts.block;
      if (kind === 'c') this.circles.push([x, z, v[0] * s[0]]);
      else this.boxes.push([x, z, v[0] * s[0], v[1] * s[2], (yawDeg * Math.PI) / 180]);
    }
    return o;
  }
  /** A mesh built in area-local world space (piers, walls): one object, a child per part. */
  mesh(g, name, parts, matsOf, cast = true) {
    const { ctx } = this;
    const guid = ctx.glb(`World/Models/${this.def.name} ${name}.glb`, name, parts);
    const o = ctx.obj(name, [ctx.tr()], { parent: g.id });
    for (const [part, geo] of Object.entries(parts)) if (geo.indices.length) ctx.child(o, part, [ctx.tr(), ...ctx.meshComps(`${guid}#mesh:${part}`, matsOf[part] ?? ctx.mats.wood, cast)]);
    return o;
  }
  actor(g, name, sheet, x, z, comps = [], opts = {}) {
    const { ctx } = this;
    const o = ctx.obj(name, [ctx.tr(this.W(x, z, opts.up ?? 0)), ...ctx.actorComps(sheet, opts.layout ?? 'character', opts), ...comps], { parent: g.id });
    ctx.child(o, 'Sprite', [ctx.tr([0, 0, 0], [0, 0, 0], [1.6, 2, 1]), { type: 'MeshFilter', enabled: true, data: { mesh: ctx.quadMesh } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [ctx.sheetMats[sheet]], castShadows: false, receiveShadows: true } }]);
    ctx.child(o, 'Shadow', [ctx.tr([0, 0.04, 0], [0, 0, 0], [0.9, 1, 0.55]), { type: 'MeshFilter', enabled: true, data: { mesh: ctx.groundMesh } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [ctx.mats.blob], castShadows: false, receiveShadows: false } }]);
    return o;
  }
  npc(npcId, sheet, x, z, facing = 'down', wander = 0, opts = {}) {
    return this.actor(this.G.Characters, npcId, sheet, x, z, [{ type: 'Npc', enabled: true, data: { npcId, wander } }], { facing, ...opts });
  }
  chest(chestId, x, z, yaw = 0) {
    const o = this.place(this.G.Chests, `Chest ${chestId}`, 'Chest', x, z, yaw, 1, { block: ['c', 0.6], comps: [{ type: 'Chest', enabled: true, data: { chestId } }] });
    for (const c of this.ctx.objects) if (c.parent === o.id && c.name === 'lidOpen') c.active = false;
    return o;
  }
  spawn(spawnId, region, x, z) {
    return this.ctx.obj(`Spawn ${spawnId}`, [this.ctx.tr(this.W(x, z)), { type: 'EnemySpawn', enabled: true, data: { spawnId, region } }], { parent: this.G.Spawns.id });
  }
  trigger(eventId, x, z, radius) {
    return this.ctx.obj(`Trigger ${eventId}`, [this.ctx.tr(this.W(x, z)), { type: 'EventTrigger', enabled: true, data: { eventId, radius } }], { parent: this.G.Triggers.id });
  }
  lair(enemyId, x, z) {
    this.treeFree.push([x, z, 9]);
    return this.ctx.obj(`Lair ${enemyId}`, [this.ctx.tr(this.W(x, z)), { type: 'BossLair', enabled: true, data: { enemyId } }], { parent: this.G.Spawns.id });
  }
  shrine(shrineId, label, x, z) {
    this.treeFree.push([x, z, 4]);
    return this.place(this.G.Shrines, label, 'Shrine', x, z, 0, 1, { block: ['c', 0.8], comps: [{ type: 'SavePoint', enabled: true, data: { shrineId, label } }] });
  }
  /** a fishing spot: the marker at the water's edge (FishingSpot kind = Data.FISH where) */
  fishing(kind, x, z, name = 'Fishing Spot') {
    return this.ctx.obj(name, [this.ctx.tr(this.W(x, z)), { type: 'FishingSpot', enabled: true, data: { kind } }], { parent: this.G.Props.id });
  }
  /** a readable plaque / note (Lore: the ink knot it runs) */
  lore(knot, x, z, yaw = 0, label = 'Read') {
    return this.place(this.G.Props, `Plaque ${knot}`, 'Signpost', x, z, yaw, 0.8, { block: ['c', 0.35], comps: [{ type: 'Lore', enabled: true, data: { knot, label } }] });
  }
  /** A way to another area / place: interacting asks to travel to `to` (a destination of Places.json "travel"). */
  travelPoint(to, label, x, z, opts = {}) {
    const comps = [{ type: 'TravelPoint', enabled: true, data: { to, label, requires: opts.requires ?? '', lock: opts.lock ?? '' } }];
    const o = this.ctx.obj(`Travel ${label}`, [this.ctx.tr(this.W(x, z, opts.up ?? 0)), ...comps], { parent: this.G.Travel.id });
    if (opts.sign !== false) {
      const s = this.place(this.G.Travel, `${label} Sign`, 'Signpost', x + (opts.signDx ?? 1.6), z + (opts.signDz ?? -0.4), opts.signYaw ?? 0, 1, { block: ['c', 0.3], y: opts.signY });
      void s;
    }
    return o;
  }
  /** a destination for travel points / fast travel (world coordinates in Places.json) */
  dest(id, x, z, facing = 'down', y = undefined) {
    this.travel[id] = { pos: [x + this.ox, z + this.oz], facing, area: this.def.id, ...(y !== undefined ? { y } : {}) };
  }
  /** a named place (quest targets "place:<name>", map labels) */
  placeName(name, x, z) {
    this.places[name] = [x + this.ox, z + this.oz];
  }
  /** a pier deck (walkable over water; World.groundY reads it) — local rect + deck height */
  deck(x0, z0, x1, z1, y) {
    this.decks.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y]);
  }
  /** A barrier (Gate: hidden once `flag` is set; night = open only at night) — a portcullis of iron bars. */
  gate(name, flag, x, z, yawDeg, width, opts = {}) {
    const { ctx } = this;
    const g = new WM.TGeo(), frame = new WM.TGeo();
    const n = Math.max(3, Math.round(width / 0.5));
    for (let k = 0; k <= n; k++) g.aabb([-width / 2 + (k / n) * width - 0.05, 0, -0.05], [0.1, opts.h ?? 3.4, 0.1]);
    for (const y of [0.7, 1.7, 2.7]) g.aabb([-width / 2, y, -0.06], [width, 0.08, 0.12]);
    frame.aabb([-width / 2 - 0.4, 0, -0.35], [0.4, (opts.h ?? 3.4) + 0.6, 0.7]);
    frame.aabb([width / 2, 0, -0.35], [0.4, (opts.h ?? 3.4) + 0.6, 0.7]);
    frame.aabb([-width / 2 - 0.4, opts.h ?? 3.4, -0.35], [width + 0.8, 0.6, 0.7]);
    const guid = ctx.glb(`World/Models/${this.def.name} ${name}.glb`, name, { Bars: g });
    const fguid = ctx.glb(`World/Models/${this.def.name} ${name} Frame.glb`, `${name} Frame`, { Frame: frame });
    const pos = [x + this.ox, opts.y ?? this.hAt(x, z), z + this.oz];
    const f = ctx.obj(`${name} Frame`, [ctx.tr(pos, [0, yawDeg, 0])], { parent: this.G.Props.id });
    ctx.child(f, 'Frame', [ctx.tr(), ...ctx.meshComps(`${fguid}#mesh:Frame`, ctx.mats.castle)]);
    const o = ctx.obj(name, [ctx.tr(pos, [0, yawDeg, 0]), { type: 'Gate', enabled: true, data: { flag, radius: width / 2 + 0.6, night: !!opts.night } }], { parent: this.G.Props.id });
    ctx.child(o, 'Bars', [ctx.tr(), ...ctx.meshComps(`${guid}#mesh:Bars`, opts.mat ?? ctx.mats.iron)]);
    // the frame posts block the walk grid; the opening is the Gate's runtime blocker
    const a = (yawDeg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    for (const side of [-1, 1]) this.circles.push([x + c * side * (width / 2 + 0.2), z - s * side * (width / 2 + 0.2), 0.45]);
    return o;
  }
  /** shown only while `flag` is set (FlagObject; show = false: hidden while set) */
  flagObject(parent, name, flag, comps = [], show = true) {
    return this.ctx.obj(name, [this.ctx.tr(), ...comps, { type: 'FlagObject', enabled: true, data: { flag, show } }], { parent: parent.id });
  }
  clearOfBlocks(x, z, r) {
    return !this.circles.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + r) && !this.boxes.some(([bx, bz, hw, hd]) => Math.abs(x - bx) < hw + r && Math.abs(z - bz) < hd + r);
  }
  clearOfProps(x, z, r) {
    return !this.treeFree.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + r) && this.clearOfBlocks(x, z, r);
  }
  addTree(x, z, proto, h, w = h) {
    const R = this.R;
    const v = Math.round((0.9 + R() * 0.1) * 255);
    this.trees.push([x / this.S, this.hAt(x, z) / this.maxH, z / this.S, w, h, R() * Math.PI * 2, v * 65536 + v * 256 + v, proto]);
    this.circles.push([x, z, this.ctx.TREE_R[proto] * w]);
  }

  /** Splat, trees, grass, Terrain Data, the Terrain object, the walk grid; returns the area's Places entry. */
  finish() {
    const { ctx, def } = this;
    const S = this.S, ARES = this.ares, DRES = this.dres, RES = this.res;
    const L = def.layers.length;
    const alpha = new Uint8Array(ARES * ARES * L);
    for (let j = 0; j < ARES; j++)
      for (let i = 0; i < ARES; i++) {
        const x = (i / (ARES - 1)) * S, z = (j / (ARES - 1)) * S;
        const w = def.splat(x, z, this);
        const s = w.reduce((a, b) => a + b, 0) || 1;
        let acc = 0;
        for (let l = 0; l < L; l++) {
          const v = l === L - 1 ? 255 - acc : Math.round((w[l] / s) * 255);
          alpha[(j * ARES + i) * L + l] = Math.max(0, v);
          acc += Math.max(0, v);
        }
      }
    def.forest?.(this);
    const D = def.detailPrototypes.length;
    const details = new Uint8Array(DRES * DRES * D);
    if (D)
      for (let j = 0; j < DRES; j++)
        for (let i = 0; i < DRES; i++) {
          const x = ((i + 0.5) / DRES) * S, z = ((j + 0.5) / DRES) * S;
          const v = def.details(x, z, this);
          for (let l = 0; l < D; l++) details[l * DRES * DRES + j * DRES + i] = Math.max(0, Math.min(255, Math.round(v[l] ?? 0)));
        }
    for (const [bx, bz, hw, hd] of this.boxes)
      for (let z = bz - hd - 1; z <= bz + hd + 1; z += 0.5)
        for (let x = bx - hw - 1; x <= bx + hw + 1; x += 0.5) {
          const i = Math.floor((x / S) * DRES), j = Math.floor((z / S) * DRES);
          if (i >= 0 && j >= 0 && i < DRES && j < DRES) for (let l = 0; l < D; l++) details[l * DRES * DRES + j * DRES + i] = 0;
        }
    const b64 = (buf) => Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength).toString('base64');
    const u16 = new Uint16Array(RES * RES);
    for (let k = 0; k < u16.length; k++) u16[k] = Math.round(this.heights[k] * 65535);
    const treeData = new Float32Array(this.trees.length * 8);
    this.trees.forEach((t, i) => treeData.set(t, i * 8));
    const dataGuid = ctx.putJson(`World/Terrain/${def.name} Terrain.asset.json`, {
      version: 1,
      type: 'TerrainData',
      data: {
        size: [S, this.maxH, S],
        heightmapResolution: RES,
        alphamapResolution: ARES,
        detailResolution: DRES,
        detailResolutionPerPatch: 16,
        terrainLayers: def.layers,
        treePrototypes: ctx.TREE_PROTOS.map((prefab) => ({ prefab, bendFactor: 0 })),
        detailPrototypes: def.detailPrototypes,
        wavingGrassSpeed: 0.6,
        wavingGrassStrength: 0.6,
        wavingGrassAmount: 0.5,
        wavingGrassTint: [0.9, 0.9, 0.7, 1],
        heightmapData: `${RES}:${b64(u16)}`,
        alphamapData: `${ARES}:${L}:${b64(alpha)}`,
        treeData: `${this.trees.length}:${b64(treeData)}`,
        detailData: `${DRES}:${D}:${b64(details)}`,
      },
    });
    ctx.obj(`${def.name} Terrain`, [
      ctx.tr([this.ox, 0, this.oz]),
      { type: 'Terrain', enabled: true, data: { terrainData: dataGuid, drawHeightmap: true, heightmapPixelError: 4, castShadows: true, receiveShadows: true, drawTreesAndFoliage: true, detailObjectDistance: ctx.quick ? 40 : 55, detailObjectDensity: 1, treeDistance: 400, treeBillboardDistance: 90, treeMaximumFullLODCount: 220, treeCastShadows: true, detailWind: 1 } },
    ], { parent: this.root.id });
    // walk grid: 1 m cells, bit 0 walkable, region in the bits above
    const GW = S, GH = S;
    const grid = new Uint8Array(GW * GH);
    const segDist = (x, z, a, b) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2);
      return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    };
    for (let j = 0; j < GH; j++)
      for (let i = 0; i < GW; i++) {
        const x = i + 0.5, z = j + 0.5;
        const onDeck = this.decks.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
        let ok = onDeck || def.walk(x, z, this);
        if (ok && !onDeck) {
          for (const [cx, cz, r] of this.circles) if (Math.abs(x - cx) < r + 0.3 && Math.abs(z - cz) < r + 0.3 && Math.hypot(x - cx, z - cz) < r + 0.25) { ok = false; break; }
          if (ok)
            for (const [bx, bz, hw, hd, yaw] of this.boxes) {
              const dx = x - bx, dz = z - bz;
              const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
              if (Math.abs(lx) < hw && Math.abs(lz) < hd) { ok = false; break; }
            }
          if (ok) for (const [a, b] of this.segs) if (segDist(x, z, a, b) < 0.45) { ok = false; break; }
        }
        grid[j * GW + i] = (ok ? 1 : 0) | (def.regionAt(x, z, this) << 1);
      }
    // reachability from the entry (warnings only: some places are reached by ferry / gates)
    {
      const seen = new Uint8Array(GW * GH);
      const starts = def.reachFrom ?? [def.entry];
      const q = [];
      for (const [sx, sz] of starts) {
        const k = Math.floor(sz) * GW + Math.floor(sx);
        if (grid[k] & 1) (seen[k] = 1), q.push(k);
        else console.warn(`[${def.id}] start not walkable`, sx, sz);
      }
      while (q.length) {
        const k = q.pop(), x = k % GW, z = (k / GW) | 0;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= GW || nz >= GH) continue;
          const n = nz * GW + nx;
          if (!seen[n] && grid[n] & 1) (seen[n] = 1), q.push(n);
        }
      }
      for (const o of ctx.objects) {
        if (!this.isMine(o)) continue;
        const c = o.components.find((c) => ['Npc', 'Chest', 'SavePoint', 'EnemySpawn', 'EventTrigger', 'TravelPoint', 'BossLair', 'Lore'].includes(c.type));
        if (!c) continue;
        const p = o.components[0].data.position;
        const x = p[0] - this.ox, z = p[2] - this.oz + (c.type === 'Chest' || c.type === 'SavePoint' || c.type === 'Lore' ? 1.5 : 0);
        let ok = false;
        for (let dz = -3; dz <= 3 && !ok; dz++) for (let dx = -3; dx <= 3 && !ok; dx++) ok = !!seen[(Math.round(z) + dz) * GW + Math.round(x) + dx];
        if (!ok) console.warn(`[${def.id}] UNREACHABLE`, o.name, x.toFixed(1), z.toFixed(1));
      }
    }
    const rle = [];
    for (let k = 0; k < grid.length; ) {
      let n = 1;
      while (k + n < grid.length && grid[k + n] === grid[k] && n < 255) n++;
      rle.push(grid[k], n);
      k += n;
    }
    const walkGuid = ctx.putJson(`Data/Walk ${def.name}.json`, { width: GW, height: GH, origin: [this.ox, this.oz], cell: 1, rle: Buffer.from(rle).toString('base64') });
    ctx.log(`area ${def.id}`, `${this.trees.length} trees, ${rle.length / 2} runs`);
    return {
      entry: {
        id: def.id,
        name: def.name,
        bounds: [this.ox, this.oz, S, S],
        water: def.water ?? -1e9,
        decks: this.decks.map(([x0, z0, x1, z1, y]) => [x0 + this.ox, z0 + this.oz, x1 + this.ox, z1 + this.oz, y]),
        mood: def.mood ?? null,
        snow: def.snow ?? 0,
        regions: def.regions,
      },
      walkGuid,
      travel: this.travel,
      places: this.places,
    };
  }
  /** an object belongs to this area when its root ancestor is the area root */
  isMine(o) {
    const byId = (this._byId ??= new Map());
    if (byId.size !== this.ctx.objects.length) {
      byId.clear();
      for (const x of this.ctx.objects) byId.set(x.id, x);
    }
    let c = o;
    while (c.parent) c = byId.get(c.parent);
    return c === this.root;
  }
}

// ---------------------------------------------------------------- shared art
async function areaArt(ctx) {
  const { putPng, putJson, mat } = ctx;
  const R = rng(611);
  // snow: soft white with blue hollows and glints (tileable through wrap)
  const snow = () => {
    const img = new Img(512, 512);
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const n = fbm(x / 32, y / 32, { seed: 71, period: 16 }) * 0.6 + fbm(x / 8, y / 8, { seed: 73, period: 64 }) * 0.4;
        const v = 0.86 + (n - 0.5) * 0.16;
        img.set(x, y, v * 0.95, v * 0.97, v * 1.02, 1);
      }
    for (let k = 0; k < 600; k++) img.disc(R() * 512, R() * 512, 0.8 + R() * 1.2, 1, 1, 1, 0.8, true);
    for (let k = 0; k < 140; k++) img.disc(R() * 512, R() * 512, 6 + R() * 10, 0.7, 0.78, 0.9, 0.18, true);
    return img;
  };
  const snowPath = () => {
    const img = P.pathGround();
    for (let y = 0; y < img.h; y++)
      for (let x = 0; x < img.w; x++) {
        const o = (y * img.w + x) * 4;
        const n = fbm(x / 16, y / 16, { seed: 75, period: img.w / 16 });
        const t = 0.5 + (n - 0.5) * 0.8;
        img.d[o] = mixv(img.d[o] * 0.9, 0.8, t);
        img.d[o + 1] = mixv(img.d[o + 1] * 0.9, 0.83, t);
        img.d[o + 2] = mixv(img.d[o + 2] * 0.95, 0.9, t);
      }
    return img;
  };
  const ice = () => {
    const img = new Img(512, 512);
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const n = fbm(x / 64, y / 64, { seed: 77, period: 8 });
        img.set(x, y, 0.5 + n * 0.2, 0.7 + n * 0.16, 0.86 + n * 0.1, 1);
      }
    // cracks: thin bright and dark strokes
    for (let k = 0; k < 40; k++) {
      let x = R() * 512, y = R() * 512, a = R() * Math.PI * 2;
      for (let s = 0; s < 60; s++) {
        img.disc(x, y, 0.7, 0.95, 0.98, 1, 0.7, true);
        img.disc(x + 1, y + 1, 0.6, 0.32, 0.46, 0.6, 0.35, true);
        a += (R() - 0.5) * 0.6;
        x += Math.cos(a) * 2;
        y += Math.sin(a) * 2;
      }
    }
    for (let k = 0; k < 300; k++) img.disc(R() * 512, R() * 512, 1 + R() * 2, 0.95, 0.98, 1, 0.35, true);
    return img;
  };
  const frostRock = () => {
    const img = P.cliffGround();
    for (let i = 0; i < img.w * img.h; i++) {
      img.d[i * 4] = img.d[i * 4] * 0.85 + 0.06;
      img.d[i * 4 + 1] = img.d[i * 4 + 1] * 0.9 + 0.08;
      img.d[i * 4 + 2] = img.d[i * 4 + 2] * 0.95 + 0.14;
    }
    return img;
  };
  const crypt = () => {
    const img = P.cliffGround();
    for (let i = 0; i < img.w * img.h; i++) {
      img.d[i * 4] *= 0.62;
      img.d[i * 4 + 1] *= 0.6;
      img.d[i * 4 + 2] *= 0.66;
    }
    return img;
  };
  const layer = async (name, make, tile, extra = {}) => {
    const d = await putPng(`World/Textures/${name}.png`, make(), { wrapMode: 'Repeat' });
    return putJson(`World/Terrain/${name}.asset.json`, { version: 1, type: 'TerrainLayer', data: { diffuseTexture: d, normalScale: 1, tileSize: tile, tileOffset: [0, 0], diffuseRemapMax: [1, 1, 1, 1], metallic: 0, smoothness: 0, ...extra } });
  };
  const L = {
    snow: await layer('Snow', snow, [8, 8]),
    snowPath: await layer('SnowPath', snowPath, [4.5, 4.5]),
    ice: await layer('Ice', ice, [12, 12], { smoothness: 0.55 }),
    frostRock: await layer('FrostRock', frostRock, [9, 9]),
    cryptWall: await layer('CryptRock', crypt, [7, 7]),
  };
  const sea = mat('Sea Water', ctx.waterShader, {
    _NoiseTex: ctx.waterNoiseGuid, _Ramp: ctx.rampGuid,
    _ShallowColor: [0.32, 0.72, 0.7, 1], _DeepColor: [0.05, 0.22, 0.4, 1], _DepthRange: 4.5,
    _SkyColor: [0.66, 0.8, 0.94, 1], _Reflect: 0.45, _FoamDepth: 0.3, _NoiseScale: 0.05, _Flow: 0.18,
  });
  const glowBeam = mat('Mirror Beam', ctx.glowShader, { _Color: [4.0, 3.0, 1.4, 1], _Pulse: 0.2 });
  const glowMoon = mat('Moon Glow', ctx.glowShader, { _Color: [0.9, 1.4, 3.2, 1], _Pulse: 0.3 });
  const glowSea = mat('Lighthouse Glow', ctx.glowShader, { _Color: [5, 3.6, 1.4, 1], _Pulse: 0.15 });
  const mirrorGlass = ctx.painted('Mirror Glass', [0.78, 0.88, 0.98, 1], { _PaintAmount: 0.02, _Rim: 0.9, _EmissionColor: [0.18, 0.22, 0.3, 1] });
  const hull = ctx.painted('Boat Hull', [0.44, 0.3, 0.2, 1], { _PaintAmount: 0.2, _PaintScale: 1.4 });
  const sail = ctx.painted('Sail', [0.94, 0.9, 0.8, 1], { _PaintAmount: 0.12 });
  const hullPaint = ctx.painted('Boat Paint', [0.2, 0.4, 0.62, 1], { _PaintAmount: 0.12 });
  return { L, sea, glowBeam, glowMoon, glowSea, mirrorGlass, hull, sail, hullPaint };
}

/** extra models of the new areas (boats, a mirror on a stand, a lantern stone, an ice hole) */
function areaModels(ctx) {
  const { model } = ctx;
  {
    // a rowing / sailing boat, bow towards +x
    const hull = new WM.TGeo(), paint = new WM.TGeo(), wood = new WM.TGeo(), cloth = new WM.TGeo();
    const L = 5.2;
    for (let k = 0; k < 8; k++) {
      const t0 = k / 8, t1 = (k + 1) / 8;
      const w = (t) => 0.95 * Math.sin(Math.min(1, (1 - t) * 1.6 + 0.12) * Math.PI * 0.5) * (t > 0.8 ? 1 - (t - 0.8) * 3.5 : 1);
      const x0 = -L / 2 + t0 * L, x1 = -L / 2 + t1 * L;
      const wm = (w(t0) + w(t1)) / 2;
      hull.aabb([x0, -0.35, -wm], [x1 - x0, 0.5, 2 * wm]);
      paint.aabb([x0, 0.15, -wm - 0.02], [x1 - x0, 0.14, 2 * wm + 0.04]);
    }
    for (const x of [-1.2, 0.2, 1.4]) wood.aabb([x, 0.05, -0.8], [0.25, 0.06, 1.6]);
    wood.cylinder([0.4, 0, 0], [0.4, 4.2, 0], 0.07, 0.05, 6, 1, 1, 2);
    wood.beam([0.4, 1.2, 0], [-1.6, 1.2, 0], 0.06, 0.06);
    // a furled-ish sail: a quad of thin boxes leaning from the mast to the boom
    for (let k = 0; k < 6; k++) {
      const y0 = 1.3 + k * 0.45;
      const back = 1.9 * (1 - k / 6.5);
      cloth.aabb([0.42 - back, y0, -0.03], [back, 0.45, 0.06]);
    }
    model('Boat', { hull, paint, wood, cloth });
  }
  {
    // a mirror on a turning stand: a ring frame + glass; the glass faces +z at yaw 0
    const iron = new WM.TGeo(), glass = new WM.TGeo(), stone = new WM.TGeo();
    stone.cylinder([0, 0, 0], [0, 0.45, 0], 0.7, 0.6, 10, 1);
    iron.cylinder([0, 0.45, 0], [0, 1.0, 0], 0.08, 0.08, 6, 1);
    iron.aabb([-0.8, 1.0, -0.1], [0.12, 1.5, 0.2]);
    iron.aabb([0.68, 1.0, -0.1], [0.12, 1.5, 0.2]);
    iron.aabb([-0.8, 2.45, -0.1], [1.6, 0.12, 0.2]);
    iron.aabb([-0.8, 0.95, -0.1], [1.6, 0.12, 0.2]);
    glass.aabb([-0.68, 1.07, -0.04], [1.36, 1.38, 0.08]);
    model('Mirror', { iron, glass, stone });
  }
  {
    // the lantern stone that casts the beam, and the receiver it must reach
    const stone = new WM.TGeo(), core = new WM.TGeo();
    stone.aabb([-0.7, 0, -0.7], [1.4, 0.5, 1.4]);
    stone.cylinder([0, 0.5, 0], [0, 1.4, 0], 0.5, 0.35, 8, 1);
    core.cylinder([0, 1.4, 0], [0, 1.9, 0], 0.32, 0.22, 8, 1);
    model('Lantern Stone', { stone, core });
  }
  {
    // an ice-fishing hole: a dark disc with a rim of snow blocks
    const water = new WM.TGeo(), stone = new WM.TGeo();
    water.cylinder([0, 0.02, 0], [0, 0.04, 0], 0.7, 0.7, 12, 1);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      stone.aabb([Math.cos(a) * 0.85 - 0.15, 0, Math.sin(a) * 0.85 - 0.15], [0.3, 0.18, 0.3]);
    }
    model('Ice Hole', { water, stone });
  }
}

// ---------------------------------------------------------------- Saltmere Harbour
const SALT = { id: 'saltmere', name: 'Saltmere Harbour', origin: [1800, -128], size: 256, maxH: 50, seed: 71 };
function saltmere(ctx, art) {
  const WL = 6;
  const shoreX = (z) => 168 + 10 * Math.sin(z / 27) + 4 * Math.sin(z / 9 + 1);
  const ISLE = [222, 66], TOWN = [104, 172];
  const isleR = (x, z) => {
    const a = Math.atan2(z - ISLE[1], x - ISLE[0]);
    return 19 + 3 * Math.sin(3 * a + 0.5) + 1.5 * Math.sin(5 * a);
  };
  const PIER_Z = 180, PIER0 = shoreX(PIER_Z) - 4, PIER1 = PIER0 + 38;
  const FPIER_Z = 148, FPIER0 = shoreX(FPIER_Z) - 3, FPIER1 = FPIER0 + 18;
  const IPIER_Z = 66, IPIER1 = ISLE[0] - isleR(ISLE[0] - 20, IPIER_Z) + 3, IPIER0 = IPIER1 - 16;
  const paths = new Paths([
    [[[2, 176], [40, 174], [72, 172], TOWN, [140, 174], [PIER0 + 2, PIER_Z]], 2.2],
    [[TOWN, [110, 140], [120, 112], [126, 84], [136, 58], [152, 40]], 1.7],
    [[TOWN, [92, 196]], 1.4],
    [[[140, 174], [146, 156], [FPIER0 + 2, FPIER_Z]], 1.3],
    [[[120, 112], [150, 132]], 1.3],
  ]);
  const landH = (x, z) => {
    let h = WL + 2.4 + (shoreX(z) - x) * 0.03 + (fbm(x / 60, z / 60, { seed: 91, octaves: 4 }) - 0.5) * 6 + (fbm(x / 18, z / 18, { seed: 93, octaves: 3 }) - 0.5) * 1.4;
    h += smooth(36, 6, z) * (16 + ridged(x / 40, z / 40, { seed: 95 }) * 14); // northern cliffs
    h += smooth(34, 4, x) * (14 + ridged(x / 40, z / 40, { seed: 97 }) * 10) * smooth(6, 16, Math.abs(z - 175)); // western hills (the road's pass)
    h += smooth(224, 252, z) * (12 + ridged(x / 40, z / 40, { seed: 99 }) * 10); // southern ridge
    // the town shelf
    const dt = Math.hypot(x - TOWN[0], (z - TOWN[1]) * 1.2);
    h = mixv(h, WL + 3.2, smooth(46, 30, dt));
    return h;
  };
  const height = (x, z) => {
    const d = x - shoreX(z);
    let h;
    if (d <= 0) h = mixv(landH(x, z), WL - 0.25, smooth(-13, 0, d));
    else h = WL - 0.25 - Math.min(7, d * 0.24);
    // Brinewatch Isle: a rocky top, a beach on its west side
    const di = Math.hypot(x - ISLE[0], z - ISLE[1]), r = isleR(x, z);
    const west = smooth(ISLE[0] - 4, ISLE[0] - 14, x);
    const edge = mixv(3, 9, west);
    const top = WL + 4 + (fbm(x / 14, z / 14, { seed: 101 }) - 0.5) * 2 + 3 * gauss(x, z, [232, 56], 7);
    const isle = mixv(WL - 6, top, smooth(r + edge * 0.5, r - edge * 0.5, di));
    h = Math.max(h, isle);
    if (paths.dist(x, z) < 1.5 && d < -3) h -= 0.12;
    return h;
  };
  const a = new Area(ctx, { ...SALT, height, water: WL });
  const def = a.def;
  def.entry = [10, 176];
  def.reachFrom = [[10, 176], [ISLE[0] - 8, ISLE[1]]];
  def.regions = { 7: 'saltmere', 8: 'coast', 9: 'isle' };
  def.layers = ctx.layerGuids.slice(0, 6); // meadow, lush, path, cliff, cobble, sand
  def.regionAt = (x, z) => (Math.hypot(x - ISLE[0], z - ISLE[1]) < 34 ? 9 : z < 118 ? 8 : 7);
  def.walk = (x, z, ar) => ar.hAt(x, z) > WL + 0.15 && ar.slopeDeg(x, z) < 33 && x > 3 && z > 3 && z < 253;
  def.splat = (x, z, ar) => {
    const h = ar.hAt(x, z);
    const rock = smooth(26, 36, ar.slopeDeg(x, z) + (fbm(x / 9, z / 9, { seed: 29 }) - 0.5) * 10);
    const sand = smooth(WL + 2.4, WL + 1.2, h + (fbm(x / 6, z / 6, { seed: 37 }) - 0.5) * 0.8) * (1 - rock);
    const cob = smooth(19, 15, Math.hypot(x - TOWN[0], (z - TOWN[1]) * 1.15) + (fbm(x / 3, z / 3, { seed: 41 }) - 0.5) * 3) * (1 - rock);
    const path = smooth(0.6, -0.4, paths.dist(x, z) + (fbm(x / 4, z / 4, { seed: 31 }) - 0.5)) * (1 - rock) * (1 - cob);
    const lush = clamp(smooth(0.55, 0.7, fbm(x / 30, z / 30, { seed: 33 })) * 0.7);
    const rest = Math.max(0, 1 - rock - sand - cob - path);
    return [rest * (1 - lush), rest * lush, path, rock, cob, sand];
  };
  const G = ctx.grass;
  def.detailPrototypes = [
    ctx.detail(G.grassTall, 0.8, 1.2, 0.5, 0.85, [0.9, 1, 0.8, 1], [1, 0.94, 0.66, 1]),
    ctx.detail(G.grassShort, 0.8, 1.2, 0.3, 0.5, [0.88, 1, 0.8, 1], [0.98, 0.94, 0.7, 1]),
    ctx.detail(G.flowersCool, 0.45, 0.7, 0.45, 0.7, [1, 1, 1, 1], [0.96, 0.96, 1, 1]),
    ctx.detail(G.reeds, 0.7, 1.1, 0.8, 1.2, [0.95, 1, 0.9, 1], [1, 0.96, 0.84, 1]),
  ];
  def.details = (x, z, ar) => {
    const h = ar.hAt(x, z);
    if (h < WL + 1.6 || ar.slopeDeg(x, z) > 30) return [0, 0, 0, h > WL + 1 && h < WL + 1.9 && x > shoreX(z) - 18 ? 1.5 : 0];
    const scale = smooth(0, 1.6, paths.dist(x, z)) * smooth(22, 30, Math.hypot(x - TOWN[0], z - TOWN[1]));
    const n = fbm(x / 14, z / 14, { seed: 51 });
    const fl = fbm(x / 9, z / 9, { seed: 53 });
    return [(1.5 + n * 4) * smooth(0.3, 0.55, n + 0.15) * scale, (2.5 + (1 - n) * 2) * scale, fl < 0.34 ? 2 * scale : 0, 0];
  };
  def.forest = (ar) => {
    const R = rng(131);
    for (let z = 6; z < 250; z += 5)
      for (let x = 6; x < 250; x += 5) {
        const px = x + (R() - 0.5) * 4.5, pz = z + (R() - 0.5) * 4.5;
        const h = ar.hAt(px, pz);
        if (h < WL + 2.5 || ar.slopeDeg(px, pz) > 33 || paths.dist(px, pz) < 3 || !ar.clearOfProps(px, pz, 2)) continue;
        if (Math.hypot(px - TOWN[0], pz - TOWN[1]) < 44) continue;
        const rim = Math.max(smooth(40, 14, x), smooth(40, 14, z), smooth(214, 240, z));
        const isle = Math.hypot(px - ISLE[0], pz - ISLE[1]) < 30;
        const dens = isle ? 0.05 : 0.08 + rim * 0.55;
        if (R() > dens) continue;
        const proto = isle ? 3 : R() < 0.5 ? 2 : R() < 0.5 ? 0 : 3;
        const s = 0.7 + R() * 0.45;
        ar.addTree(px, pz, proto, s, s * (0.9 + R() * 0.2));
      }
  };
  def.mood = [[0.8, 0.86, 0.9, 1], 70, 420];

  const M = ctx.mats;
  const slate = { thatch: M.slate };
  const HT = WL + 3.2;
  const footY = (x, z, w, d) => Math.min(a.hAt(x - w / 2, z - d / 2), a.hAt(x + w / 2, z - d / 2), a.hAt(x - w / 2, z + d / 2), a.hAt(x + w / 2, z + d / 2)) - 0.08;
  const house = (name, model, x, z, yaw, w, d, extra = {}) => a.place(a.G.Buildings, name, model, x, z, yaw, 1, { y: footY(x, z, w, d), block: ['b', w / 2 + 0.3, d / 2 + 0.3], mats: { ...slate, ...(extra.mats ?? {}) } });
  house('The Salted Gull', 'Inn', 98, 152, -4, 10, 7, { mats: { plaster: M.plaster } });
  house('Oskar\'s Wares', 'Shop', 124, 154, 6, 7.5, 5.6, { mats: { plaster: M.plasterB } });
  house('Harbourmaster\'s House', 'House', 148, 162, -10, 7, 5.5);
  house('Chapel of the Tides', 'Elder House', 80, 188, 4, 8.5, 6, { mats: { plaster: M.stone, timber: M.woodDark } });
  house('Net Maker\'s Cottage', 'House Small', 66, 158, 10, 5.5, 4.6);
  house('Fisher\'s Cottage', 'House Small', 120, 196, -8, 5.5, 4.6, { mats: { plaster: M.plasterB } });
  house('Sailmaker\'s House', 'House', 140, 198, 6, 7, 5.5);
  a.place(a.G.Buildings, 'Keeper\'s Cottage', 'House Small', 150, 128, -14, 1, { block: ['b', 3.1, 2.6], mats: { thatch: M.slate, plaster: M.plaster } });
  a.place(a.G.Props, 'Well', 'Well', 112, 182, 20, 1, { y: HT, block: ['c', 1.3] });
  a.place(a.G.Props, 'Fish Stall', 'Festival Stall', 112, 166, 0, 1, { y: HT, block: ['b', 1.4, 0.8], mats: { cloth: M.bannerBlue } });
  a.place(a.G.Props, 'Fish Stall', 'Festival Stall', 92, 168, 8, 1, { y: HT, block: ['b', 1.4, 0.8], mats: { cloth: M.bannerBlue } });
  for (const [x, z] of [[96, 178], [118, 174], [72, 176], [40, 176], [136, 176], [128, 120], [124, 88]]) a.place(a.G.Props, 'Lantern Post', 'Lantern Post', x, z - 3, 90, 1, { block: ['c', 0.3] });
  for (const [x, z, k] of [[PIER0 - 4, 176, 0], [PIER0 - 2.6, 177.4, 1], [PIER0 - 5, 184, 1], [130, 160, 0], [86, 160, 1], [158, 172, 0]])
    a.place(a.G.Props, k ? 'Crate' : 'Barrel', k ? 'Crate' : 'Barrel', x, z, x * 13, 1, { block: ['c', 0.55] });
  // piers: planks over posts, decks walkable over the water (World.groundY reads Places.json decks)
  {
    const deckY = WL + 1.0;
    const wood = new WM.TGeo(), dark = new WM.TGeo();
    const pier = (x0, x1, zc, w) => {
      for (let x = x0; x < x1; x += 0.55) wood.aabb([x + a.ox, deckY - 0.12, zc - w / 2 + a.oz], [0.5, 0.12, w]);
      for (let x = x0 + 1; x < x1; x += 3.2)
        for (const s of [-1, 1]) dark.cylinder([x + a.ox, WL - 3, zc + s * (w / 2 - 0.1) + a.oz], [x + a.ox, deckY + (x > x1 - 3.5 ? 0.9 : 0.1), zc + s * (w / 2 - 0.1) + a.oz], 0.14, 0.12, 6, 1);
      a.deck(x0, zc - w / 2, x1, zc + w / 2, deckY);
    };
    pier(PIER0, PIER1, PIER_Z, 3.2);
    pier(FPIER0, FPIER1, FPIER_Z, 2.4);
    pier(IPIER0, IPIER1, IPIER_Z, 3);
    a.mesh(a.G.Props, 'Piers', { Deck: wood, Posts: dark }, { Deck: M.wood, Posts: M.woodDark });
    for (const [x, z, yaw] of [[PIER0 + 9, PIER_Z + 4.2, 0], [PIER0 + 21, PIER_Z + 4.3, 4], [PIER0 + 30, PIER_Z - 4.4, 180], [FPIER1 - 4, FPIER_Z - 3.6, 176], [IPIER0 + 5, IPIER_Z + 3.6, 2]])
      a.place(a.G.Props, 'Boat', 'Boat', x, z, yaw, 1, { y: WL - 0.05, mats: { hull: art.hull, paint: art.hullPaint, wood: M.wood, cloth: art.sail } });
    // fishing on the piers (Data.FISH where: sea)
    a.fishing('sea', PIER1 - 1, PIER_Z + 2.3, 'Sea Fishing (Main Pier)');
    a.fishing('sea', FPIER1 - 0.5, FPIER_Z + 1.9, 'Sea Fishing (Fishing Pier)');
    a.fishing('sea', IPIER0 + 1, IPIER_Z + 2.2, 'Sea Fishing (Isle Pier)');
    a.dest('saltmere_pier', PIER1 - 4, PIER_Z, 'left', deckY);
    a.dest('saltmere_isle', IPIER0 + 3, IPIER_Z, 'right', deckY);
    a.travelPoint('saltmere_isle', 'Ferry to Brinewatch Isle', PIER1 - 1.5, PIER_Z - 0.6, { up: deckY - a.hAt(PIER1 - 1.5, PIER_Z - 0.6), sign: false });
    a.travelPoint('saltmere_pier', 'Ferry to Saltmere', IPIER0 + 1, IPIER_Z - 0.6, { up: deckY - a.hAt(IPIER0 + 1, IPIER_Z - 0.6), sign: false });
    a.npc('garrick', 'garrick', PIER1 - 3, PIER_Z - 1.2, 'down', 0, { up: deckY - a.hAt(PIER1 - 3, PIER_Z - 1.2) });
  }
  // the sea: one strip mesh from the beach to the horizon, uv2.x = depth (the River shader)
  {
    const water = new WM.TGeo();
    const STEP = 2, x0 = 110, x1 = 340, z0 = -60, z1 = 316;
    const depth = (x, z) => (x < 0 || z < 0 || x > 256 || z > 256 ? 9 : WL - a.hAt(x, z));
    const nx = Math.round((x1 - x0) / STEP) + 1, nz = Math.round((z1 - z0) / STEP) + 1;
    const vid = new Int32Array(nx * nz).fill(-1);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const x = x0 + i * STEP, z = z0 + j * STEP;
        water.u2 = [Math.max(0, depth(x, z)), 0];
        vid[j * nx + i] = water.vert([x + a.ox, WL, z + a.oz], [0, 1, 0], [x / 4, z / 4]);
      }
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const xs = [x0 + i * STEP, x0 + (i + 1) * STEP], zs = [z0 + j * STEP, z0 + (j + 1) * STEP];
        if (Math.max(depth(xs[0], zs[0]), depth(xs[1], zs[0]), depth(xs[0], zs[1]), depth(xs[1], zs[1])) < -0.4) continue;
        const A = vid[j * nx + i], B = vid[j * nx + i + 1], C = vid[(j + 1) * nx + i], D = vid[(j + 1) * nx + i + 1];
        water.indices.push(A, C, B, B, C, D);
      }
    const o = a.mesh(a.G.Props, 'Sea', { Water: water }, { Water: art.sea }, false);
    o.name = 'Saltmere Sea';
  }
  // the lighthouse on Brinewatch Isle: dark until Vivienne relights it (flag lighthouse_lit)
  {
    const lh = a.place(a.G.Buildings, 'Brinewatch Lighthouse', 'Tower', 234, 56, 0, [1, 1.25, 1], { block: ['c', 3], mats: { stone: M.plaster, roof: M.slate } });
    const top = 9.85; // local (the tower is stretched 1.25 in y)
    const lit = a.flagObject(lh, 'Lighthouse Flame', 'lighthouse_lit');
    ctx.child(lit, 'Lamp', [ctx.tr([0, top, 0], [0, 0, 0], [1.5, 1.2, 1.5]), { type: 'MeshFilter', enabled: true, data: { mesh: 'builtin:Sphere' } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [art.glowSea], castShadows: false, receiveShadows: false } }]);
    ctx.child(lit, 'Lighthouse Light', [ctx.tr([0, top + 0.5, 0]), { type: 'Light', enabled: true, data: { type: 'Point', color: [1, 0.78, 0.45, 1], intensity: 5, range: 40, shadows: 'No Shadows' } }]);
    ctx.child(lit, 'Flame', [ctx.tr([0, top - 0.2, 0]), ctx.fire(2.2)]);
    const dark = a.flagObject(lh, 'Lighthouse Dark Lamp', 'lighthouse_lit', [], false);
    ctx.child(dark, 'Lamp', [ctx.tr([0, top, 0], [0, 0, 0], [1.4, 1.1, 1.4]), { type: 'MeshFilter', enabled: true, data: { mesh: 'builtin:Sphere' } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [M.iron], castShadows: false, receiveShadows: true } }]);
    a.placeName('lighthouse', 232, 62);
  }
  // rocks on the coast and the isle
  {
    const RR = rng(141);
    for (let k = 0; k < 60; k++) {
      const x = 40 + RR() * 200, z = 30 + RR() * 200;
      const h = a.hAt(x, z);
      if (paths.dist(x, z) < 2.5 || h < WL - 0.8 || a.slopeDeg(x, z) > 30 || Math.hypot(x - TOWN[0], z - TOWN[1]) < 50) continue;
      const kind = Math.floor(RR() * 3), s = 0.7 + RR() * 0.9;
      a.place(a.G.Props, 'Rock', `Rock ${kind}`, x, z, RR() * 360, s, { up: -0.3, block: h > WL + 0.3 ? ['c', (1.0 + kind * 0.3) * 0.85] : undefined });
    }
  }
  // people
  a.npc('marlow', 'marlow', 150, 168.5, 'down');
  a.npc('nessa', 'nessa', 98, 158.5, 'down');
  a.npc('oskar', 'oskar', 124, 159.5, 'down');
  a.npc('ysolde', 'ysolde', 150, 133.5, 'down');
  a.npc('finn', 'finn', FPIER1 - 3, FPIER_Z - 0.4, 'right', 0, { up: WL + 1.0 - a.hAt(FPIER1 - 3, FPIER_Z - 0.4) });
  a.npc('wren', 'wren', 108, 186, 'down', 4);
  a.npc('maribel', 'maribel', 82, 194.5, 'down');
  // the coast and the isle
  let sk = 0;
  for (const [x, z] of [[118, 98], [140, 72], [100, 66], [152, 104], [130, 50]]) a.spawn(`sc${sk++}`, 'coast', x, z);
  for (const [x, z] of [[224, 60], [210, 74], [230, 76]]) a.spawn(`si${sk++}`, 'isle', x, z);
  a.lair('brinescale', 214, 50);
  a.chest('c_salt1', 66, 172, 10);
  a.chest('c_salt2', 92, 52, -10);
  a.chest('c_salt3', 150, 36, 20);
  a.chest('c_isle1', 230, 74, 0);
  a.chest('c_tidebloom', 240, 64, -30);
  a.shrine('shrine_saltmere', 'Saltmere Shrine', 86, 178);
  a.shrine('shrine_isle', 'Brinewatch Shrine', 216, 78);
  a.trigger('saltmere_arrive', 20, 176, 6);
  a.dest('saltmere_entry', 16, 176, 'right');
  a.travelPoint('cloudvale_south', 'Road to Cloudvale', 6, 176, { signDz: -2.6 });
  a.placeName('saltmere', TOWN[0], TOWN[1]);
  a.placeName('saltmere_inn', 98, 159);
  a.placeName('saltmere_chapel', 80, 195);
  a.placeName('isle', ISLE[0], ISLE[1]);
  a.placeName('gullwing', 128, 70);
  return a;
}

// ---------------------------------------------------------------- Frostpeak Pass
const FROST = { id: 'frostpeak', name: 'Frostpeak Pass', origin: [-128, -2200], size: 256, maxH: 90, seed: 73 };
function frostpeak(ctx, art) {
  const LODGE = [156, 196], LAKE = [78, 128], SUMMIT = [128, 36];
  const ROAD = [[128, 252], [134, 232], [150, 212], LODGE, [140, 180], [112, 170], [98, 152], [106, 126], [132, 110], [152, 94], [146, 74], [132, 56], SUMMIT];
  const paths = new Paths([[ROAD, 2.2], [[[112, 170], [92, 146], [LAKE[0] + 20, LAKE[1] + 6]], 1.4]]);
  const valley = (z) => 120 + 10 * Math.sin(z / 40);
  const base = (x, z) => 12 + (256 - z) * 0.15 + (fbm(x / 50, z / 50, { seed: 111, octaves: 4 }) - 0.5) * 6;
  const height = (x, z) => {
    let h = base(x, z);
    const dx = Math.abs(x - valley(z));
    h += smooth(66, 112, dx) * (26 + ridged(x / 60, z / 60, { seed: 113, octaves: 4 }) * 30);
    h += smooth(26, 2, z) * 26; // the peak behind the summit
    const flat = (c, r, k = 1) => {
      const d = Math.hypot(x - c[0], z - c[1]);
      h = mixv(h, base(c[0], c[1]) + k, smooth(r + 8, r, d));
    };
    flat(LODGE, 16, 0.5);
    flat(SUMMIT, 20, 1);
    // the lake: a flat icy basin
    const dl = Math.hypot(x - LAKE[0], (z - LAKE[1]) * 1.2);
    h = mixv(h, base(LAKE[0], LAKE[1]) - 2, smooth(34, 24, dl));
    // the road keeps a gentle grade: pulled towards a smoothed along-the-road height
    const pd = paths.dist(x, z);
    if (pd < 4) h = mixv(h, base(x, z) + 0.2, smooth(4, 0, pd) * 0.6) - (pd < 1.5 ? 0.12 : 0);
    return h;
  };
  const a = new Area(ctx, { ...FROST, height });
  const def = a.def;
  def.entry = [128, 246];
  def.regions = { 10: 'frostroad', 11: 'frostlake', 12: 'summit' };
  def.layers = [art.L.snow, art.L.snowPath, art.L.ice, art.L.frostRock];
  def.regionAt = (x, z) => (z < 72 ? 12 : Math.hypot(x - LAKE[0], z - LAKE[1]) < 44 ? 11 : 10);
  def.walk = (x, z, ar) => ar.slopeDeg(x, z) < 33 && x > 3 && x < 253 && z > 3 && z < 253;
  def.splat = (x, z, ar) => {
    const rock = smooth(27, 37, ar.slopeDeg(x, z) + (fbm(x / 9, z / 9, { seed: 29 }) - 0.5) * 12);
    const iceW = smooth(25, 22, Math.hypot(x - LAKE[0], (z - LAKE[1]) * 1.2) + (fbm(x / 5, z / 5, { seed: 117 }) - 0.5) * 3) * (1 - rock);
    const path = smooth(0.7, -0.5, paths.dist(x, z) + (fbm(x / 4, z / 4, { seed: 31 }) - 0.5) * 1.2) * (1 - rock) * (1 - iceW);
    const yard = smooth(13, 9, Math.hypot(x - LODGE[0], z - LODGE[1])) * 0.7 * (1 - rock);
    const p = Math.max(path, yard);
    return [Math.max(0, 1 - rock - iceW - p), p, iceW, rock];
  };
  const G = ctx.grass;
  def.detailPrototypes = [ctx.detail(G.grassShort, 0.7, 1.1, 0.25, 0.42, [0.82, 0.84, 0.72, 1], [0.9, 0.86, 0.7, 1])];
  def.details = (x, z, ar) => {
    const pd = paths.dist(x, z);
    if (ar.slopeDeg(x, z) > 28 || pd < 0.8 || Math.hypot(x - LAKE[0], (z - LAKE[1]) * 1.2) < 28) return [0];
    const n = fbm(x / 10, z / 10, { seed: 119 });
    return [n > 0.6 ? (n - 0.6) * 9 * smooth(0.8, 3, pd) : 0];
  };
  def.forest = (ar) => {
    const R = rng(151);
    for (let z = 6; z < 250; z += 4.4)
      for (let x = 6; x < 250; x += 4.4) {
        const px = x + (R() - 0.5) * 4, pz = z + (R() - 0.5) * 4;
        if (ar.slopeDeg(px, pz) > 36 || paths.dist(px, pz) < 3.5 || !ar.clearOfProps(px, pz, 2)) continue;
        if (Math.hypot(px - LAKE[0], (pz - LAKE[1]) * 1.2) < 30 || Math.hypot(px - LODGE[0], pz - LODGE[1]) < 22 || Math.hypot(px - SUMMIT[0], pz - SUMMIT[1]) < 26) continue;
        const dx = Math.abs(px - valley(pz));
        const dens = dx > 60 ? 0.75 : dx > 40 ? 0.35 : 0.1 + smooth(0.6, 0.75, fbm(px / 30, pz / 30, { seed: 153 })) * 0.4;
        if (pz < 60 && dx < 60) continue; // above the tree line
        if (R() > dens) continue;
        const s = 0.8 + R() * 0.5;
        ar.addTree(px, pz, R() < 0.6 ? 6 : 2, s, s * (0.85 + R() * 0.2));
      }
  };
  def.mood = [[0.84, 0.88, 0.94, 1], 50, 320];
  def.snow = 1;
  const M = ctx.mats;
  const HL = a.hAt(LODGE[0], LODGE[1]);
  a.place(a.G.Buildings, 'Frosthollow Lodge', 'Inn', LODGE[0], LODGE[1] - 8, 0, 1, { y: HL - 0.1, block: ['b', 5.3, 3.8], mats: { thatch: M.slate, plaster: M.timber, timber: M.woodDark } });
  a.place(a.G.Buildings, 'Woodcutter\'s Hut', 'House Small', 176, 190, -18, 1, { y: HL - 0.1, block: ['b', 3.1, 2.6], mats: { thatch: M.slate, plaster: M.timber } });
  a.place(a.G.Buildings, 'Trapper\'s Hut', 'House Small', 136, 194, 16, 1, { y: HL - 0.1, block: ['b', 3.1, 2.6], mats: { thatch: M.slate, plaster: M.timber } });
  for (const [x, z, k] of [[164, 196, 1], [165.4, 197.2, 0], [146, 200, 1], [170, 200, 0], [172.5, 201, 1]]) a.place(a.G.Props, k ? 'Crate' : 'Barrel', k ? 'Crate' : 'Barrel', x, z, x * 11, 1, { block: ['c', 0.55] });
  const torch = (x, z, light) => {
    const o = a.place(a.G.Props, 'Torch', 'Torch', x, z, 0, 1, { block: ['c', 0.3], mats: { core: M.torchFlame, iron: M.iron } });
    ctx.child(o, 'Fire', [ctx.tr([0, 2.48, 0]), ctx.fire()]);
    if (light) ctx.child(o, 'Torch Light', [ctx.tr([0, 2.9, 0]), { type: 'Light', enabled: true, data: { type: 'Point', color: [1, 0.62, 0.3, 1], intensity: 2.4, range: 10, shadows: 'No Shadows' } }]);
    return o;
  };
  torch(LODGE[0] - 4.5, LODGE[1] - 2, true);
  torch(LODGE[0] + 4.5, LODGE[1] - 2, false);
  torch(SUMMIT[0] - 6, SUMMIT[1] + 10, true);
  torch(SUMMIT[0] + 6, SUMMIT[1] + 10, false);
  for (const [x, z] of [[132, 234], [150, 214], [104, 160], [110, 124], [150, 96], [140, 66]]) a.place(a.G.Props, 'Lantern Post', 'Lantern Post', x + 3, z, 90, 1, { block: ['c', 0.3] });
  // the summit: a broken ring of the old Wyrmcrown shrine
  for (let k = 0; k < 9; k++) {
    if (k === 2 || k === 3) continue; // the way in from the road (south)
    const ang = (k / 9) * Math.PI * 2 + 0.6;
    a.place(a.G.Props, 'Wyrmcrown Pillar', k % 3 ? 'Pillar' : 'Pillar Short', SUMMIT[0] + Math.cos(ang) * 15, SUMMIT[1] + Math.sin(ang) * 13, (ang * 180) / Math.PI, 1, { block: ['c', 0.75], mats: { stone: M.ruin } });
  }
  // the lake: ice fishing holes (Data.FISH where: ice)
  for (const [x, z] of [[70, 130], [88, 122]]) {
    a.place(a.G.Props, 'Ice Hole', 'Ice Hole', x, z, 0, 1, { mats: { water: M.well, stone: M.plaster } });
    a.fishing('ice', x, z, 'Ice Fishing Hole');
  }
  // rocks
  {
    const RR = rng(161);
    for (let k = 0; k < 70; k++) {
      const x = 20 + RR() * 216, z = 20 + RR() * 216;
      if (paths.dist(x, z) < 2.5 || a.slopeDeg(x, z) > 30 || Math.hypot(x - LODGE[0], z - LODGE[1]) < 20 || Math.hypot(x - LAKE[0], (z - LAKE[1]) * 1.2) < 30) continue;
      const kind = Math.floor(RR() * 3), s = 0.7 + RR() * 0.9;
      a.place(a.G.Props, 'Rock', `Rock ${kind}`, x, z, RR() * 360, s, { up: -0.3, block: ['c', (1.0 + kind * 0.3) * 0.85], mats: { rock: M.rock, moss: M.plaster } });
    }
  }
  a.npc('brann', 'brann', LODGE[0] - 1.5, LODGE[1] - 1.5, 'down');
  a.npc('sigrun', 'sigrun', 172, 206, 'left');
  a.npc('hale', 'hale', 56, 122, 'right');
  let sk = 0;
  for (const [x, z] of [[126, 222], [108, 186], [96, 160], [140, 150], [118, 200]]) a.spawn(`fr${sk++}`, 'frostroad', x, z);
  for (const [x, z] of [[78, 108], [62, 140], [96, 132]]) a.spawn(`fl${sk++}`, 'frostlake', x, z);
  for (const [x, z] of [[150, 84], [138, 62], [120, 70]]) a.spawn(`fs${sk++}`, 'summit', x, z);
  a.lair('rimewyrm', SUMMIT[0], SUMMIT[1] - 2);
  a.chest('c_frost1', 184, 210, -20);
  a.chest('c_frost2', 52, 136, 10);
  a.chest('c_frost3', 160, 74, -10);
  a.chest('c_frost4', 104, 30, 15);
  a.shrine('shrine_lodge', 'Frosthollow Shrine', 146, 204);
  a.shrine('shrine_summit', 'Wyrmcrown Shrine', 140, 58);
  a.trigger('frost_arrive', 128, 241, 6);
  a.trigger('wyrmcrown', SUMMIT[0], SUMMIT[1] + 14, 7);
  a.dest('frostpeak_entry', 128, 244, 'up');
  a.travelPoint('cloudvale_north', 'Trail to Cloudvale', 128, 251, { signDx: 2.4, signDz: -1.5 });
  a.placeName('lodge', LODGE[0], LODGE[1] - 2);
  a.placeName('frostlake', LAKE[0], LAKE[1]);
  a.placeName('summit', SUMMIT[0], SUMMIT[1] + 6);
  a.placeName('hale', 58, 122);
  return a;
}

// ---------------------------------------------------------------- the Emberhold Undercroft
const UC = { id: 'undercroft', name: 'Emberhold Undercroft', origin: [-2200, -64], size: 128, maxH: 24, seed: 79 };
const FLOOR = 3;
/** rooms and corridors: [x0, z0, x1, z1] (local) — the walkable floor */
const ROOMS = {
  entry: [52, 100, 76, 124],
  hallway: [61, 86, 67, 101],
  braziers: [46, 62, 82, 88],
  doorA: [61, 55, 67, 63],
  mirrors: [34, 22, 94, 56],
  doorB: [93, 37, 106, 43],
  vestibule: [104, 33, 122, 56],
  moonDoor: [110, 27, 116, 34],
  keeper: [100, 4, 124, 28],
  west: [20, 104, 53, 111],
  westDown: [21, 96, 27, 105],
  deep: [6, 62, 42, 97],
};
function undercroft(ctx, art) {
  const inRect = (x, z, [x0, z0, x1, z1], m = 0) => x >= x0 + m && x <= x1 - m && z >= z0 + m && z <= z1 - m;
  const rectDist = (x, z, [x0, z0, x1, z1]) => {
    const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
    return Math.hypot(dx, dz);
  };
  const floorDist = (x, z) => Math.min(...Object.values(ROOMS).map((r) => rectDist(x, z, r)));
  const height = (x, z) => {
    const d = floorDist(x, z);
    if (d <= 0) return FLOOR + (fbm(x / 6, z / 6, { seed: 171 }) - 0.5) * 0.08;
    // walls: tall where a floor lies just to the south and none to the north (the outer north walls: the camera
    // looks north, so walls between rooms stay low and never hide the party)
    let south = false, north = false;
    for (let k = 1; k <= 9 && !south; k++) south = floorDist(x, z + k) <= 0;
    for (let k = 1; k <= 14 && south && !north; k++) north = floorDist(x, z - k) <= 0;
    const tall = south && !north ? 9.5 : 2.2;
    const rough = (ridged(x / 8, z / 8, { seed: 173, octaves: 3 }) - 0.5) * 1.2;
    return FLOOR + smooth(0, 1.4, d) * (tall + rough);
  };
  const a = new Area(ctx, { ...UC, height });
  const def = a.def;
  def.entry = [64, 114];
  def.reachFrom = [[64, 114], [64, 50], [100, 40], [112, 20], [24, 80]];
  def.regions = { 13: 'undercroft', 14: 'deep' };
  def.layers = [ctx.layerGuids[4], art.L.cryptWall, ctx.layerGuids[2], ctx.layerGuids[6]]; // cobble, crypt rock, dirt, moss
  def.regionAt = (x, z) => (inRect(x, z, ROOMS.deep) || inRect(x, z, ROOMS.westDown) ? 14 : 13);
  // the floor (union of the rooms) shrunk by 0.6 m: four probes must all stand on it
  def.walk = (x, z) => floorDist(x - 0.6, z - 0.6) <= 0 && floorDist(x + 0.6, z - 0.6) <= 0 && floorDist(x - 0.6, z + 0.6) <= 0 && floorDist(x + 0.6, z + 0.6) <= 0;
  def.splat = (x, z, ar) => {
    const d = floorDist(x, z);
    const wall = smooth(0.2, 1.2, d);
    const moss = smooth(0.5, 0.7, fbm(x / 7, z / 7, { seed: 175 })) * (1 - wall);
    const dirt = smooth(0.62, 0.75, fbm(x / 5, z / 5, { seed: 177 })) * (1 - wall) * (1 - moss);
    return [Math.max(0, 1 - wall - moss - dirt), wall, dirt, moss];
  };
  def.detailPrototypes = [];
  def.details = () => [];
  def.mood = [[0.32, 0.3, 0.36, 1], 18, 110];
  const M = ctx.mats, Y = FLOOR;
  const torch = (x, z, light = true, blue = false) => {
    const o = a.place(a.G.Props, 'Torch', 'Torch', x, z, 0, 1, { y: Y, block: ['c', 0.3], mats: { core: blue ? art.glowMoon : M.torchFlame, iron: M.iron } });
    ctx.child(o, 'Fire', [ctx.tr([0, 2.48, 0]), ctx.fire()]);
    if (light) ctx.child(o, 'Torch Light', [ctx.tr([0, 2.9, 0]), { type: 'Light', enabled: true, data: { type: 'Point', color: blue ? [0.5, 0.7, 1, 1] : [1, 0.62, 0.3, 1], intensity: 2.6, range: 11, shadows: 'No Shadows' } }]);
    return o;
  };
  // the entry hall: the stair up to Emberhold, a shrine
  a.dest('undercroft_entry', 64, 116, 'up');
  a.travelPoint('cloudvale_ruins', 'Stair to Emberhold', 64, 122, { signDx: 3 });
  a.shrine('shrine_undercroft', 'Undercroft Shrine', 56, 110);
  for (const [x, z] of [[54, 102], [74, 102], [54, 121], [74, 121]]) torch(x, z, z < 110);
  a.place(a.G.Props, 'Undercroft Arch', 'Arch', 64, 100.5, 0, 1, { y: Y - 0.1, mats: { stone: M.castle } });
  a.trigger('undercroft_arrive', 64, 113.5, 4);
  // the brazier room: light the pair "that face the rising sun" (the east pair) — PuzzleSwitch braziers 0..3
  {
    const B = [[52, 68], [76, 68], [52, 82], [76, 82]];
    B.forEach(([x, z], i) => {
      const o = a.place(a.G.Props, `Puzzle Brazier ${i}`, 'Brazier', x, z, 0, 0.8, { y: Y, block: ['c', 0.9], mats: { core: M.glowEmber }, comps: [{ type: 'PuzzleSwitch', enabled: true, data: { puzzle: 'braziers', index: i } }] });
      const f = ctx.obj('Flame', [ctx.tr([0, 2.1, 0])], { parent: o.id, active: false });
      ctx.child(f, 'Fire', [ctx.tr(), ctx.fire(2)]);
      ctx.child(f, 'Light', [ctx.tr([0, 0.8, 0]), { type: 'Light', enabled: true, data: { type: 'Point', color: [1, 0.6, 0.28, 1], intensity: 2.6, range: 10, shadows: 'No Shadows' } }]);
    });
    a.lore('lore_braziers', 62, 86.2, 0);
    a.gate('Door of Dawn', 'uc_braziers', 64, 60.5, 0, 6);
  }
  // the mirror hall: turn the mirrors so the lantern stone's beam reaches the receiver (PuzzleSwitch mirrors 0..3)
  {
    a.place(a.G.Props, 'Mirror Source', 'Lantern Stone', 36.5, 48, 0, 1, { y: Y, block: ['c', 0.8], mats: { stone: M.castle, core: art.glowBeam } });
    a.place(a.G.Props, 'Mirror Receiver', 'Lantern Stone', 78, 24.5, 0, 1, { y: Y, block: ['c', 0.8], mats: { stone: M.castle, core: art.glowMoon } });
    [[52, 48], [52, 30], [78, 30], [78, 48]].forEach(([x, z], i) =>
      a.place(a.G.Props, `Mirror ${i}`, 'Mirror', x, z, 0, 1, { y: Y, block: ['c', 0.75], mats: { iron: M.iron, glass: art.mirrorGlass, stone: M.castle }, comps: [{ type: 'PuzzleSwitch', enabled: true, data: { puzzle: 'mirrors', index: i } }] }),
    );
    a.lore('lore_mirrors', 42, 54.2, 0);
    a.gate('Door of Dusk', 'uc_mirrors', 95.5, 40, 90, 5);
    for (const [x, z] of [[36, 24], [92, 24], [36, 54], [92, 54]]) torch(x, z, false);
  }
  // the moon door: open only at night (Gate night)
  {
    a.lore('lore_moondoor', 108, 54.2, 0);
    a.gate('Moon Door', '', 113, 30.5, 0, 6, { night: true, mat: art.glowMoon });
    for (const [x, z] of [[106, 35], [120, 35]]) torch(x, z, true, true);
  }
  // the keeper's chamber: Sir Caddoc's echo, the Keeper, the Oathblade
  {
    a.lair('keeper', 112, 12);
    a.chest('c_oathblade', 121, 7, -20);
    for (const [x, z] of [[102, 6], [122, 26], [102, 26]]) torch(x, z, z < 20);
    a.npc('caddoc', 'caddoc', 104, 18, 'right');
    a.trigger('keeper_chamber', 112, 27, 3.5);
  }
  // the west way down to the Deep Sanctum (opens after the ending: Gate flag "ending")
  {
    a.gate('Sealed Stair', 'ending', 24, 101, 0, 5, { mat: art.glowMoon });
    a.lore('lore_deep', 30, 109.7, 0);
    for (const [x, z] of [[22, 105], [50, 105]]) torch(x, z, false);
    const ring = (c, r, n) => {
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2;
        a.place(a.G.Props, 'Deep Pillar', 'Pillar Tall', c[0] + Math.cos(ang) * r, c[1] + Math.sin(ang) * r * 0.9, (ang * 180) / Math.PI, 0.8, { y: Y - 0.1, block: ['c', 0.75], mats: { stone: M.ruin } });
      }
    };
    ring([24, 76], 13, 8);
    for (const [x, z] of [[10, 66], [38, 66], [10, 94], [38, 94]]) torch(x, z, true, true);
    a.lair('hollowseason', 24, 74);
    a.chest('c_deep', 9, 92, 10);
    a.trigger('deep_sanctum', 24, 92, 4);
  }
  let sk = 0;
  for (const [x, z] of [[64, 76], [48, 38], [72, 40], [112, 46]]) a.spawn(`uc${sk++}`, 'undercroft', x, z);
  for (const [x, z] of [[14, 84], [34, 86]]) a.spawn(`ud${sk++}`, 'deep', x, z);
  a.chest('c_uc1', 90, 52, -20);
  a.chest('c_uc2', 48, 107, 0);
  a.chest('c_uc3', 80, 66, 10);
  a.placeName('undercroft', 64, 112);
  a.placeName('braziers', 64, 76);
  a.placeName('mirrors', 64, 40);
  a.placeName('keeper', 112, 16);
  a.placeName('deep', 24, 80);
  return a;
}

/**
 * Builds the three areas into the scene objects; returns { areas, walks, travel, places } for Places.json and the
 * GameManager (walk files by area id).
 */
export async function buildAreas(ctx) {
  const art = await areaArt(ctx);
  areaModels(ctx);
  const out = { areas: [], walks: [], travel: {}, places: {}, beamMat: art.glowBeam };
  for (const make of [saltmere, frostpeak, undercroft]) {
    const a = make(ctx, art);
    const r = a.finish();
    out.areas.push(r.entry);
    out.walks.push(r.walkGuid);
    Object.assign(out.travel, r.travel);
    Object.assign(out.places, r.places);
  }
  return out;
}
