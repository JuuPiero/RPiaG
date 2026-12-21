// Tests of the quest guide trail (Assets/Game/Scripts/GuidePath.ts) against the real map and quest data
// (Data/Walk.json, Data/Places.json, Story/Quests.json, Scenes/Cloudvale.scene.json).
//
//   node Tools~/guide-test.mjs        exit code 1 on any failure
//
// Checks:
// - every quest step has a target that names something real (NPC, chest, trigger, shrine, place, enemy);
// - every main-quest step has one (the guide never goes dark before the end);
// - each target is reachable from the start with the story's gates open, and those before the seal with it closed;
// - the paths stay on walkable cells, keep their spacing, turn smoothly, and come out the same every time;
// - searches stay fast enough to run during play.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const game = path.join(root, 'Assets/Game');
const require = createRequire(import.meta.url);
function findEsbuild() {
  for (const p of [path.join(root, 'node_modules/esbuild'), path.resolve(root, '../PiaEngine/node_modules/esbuild')]) if (fs.existsSync(p)) return require(p);
  throw new Error('esbuild not found (install it or keep ../PiaEngine next to this project)');
}
const tmp = process.env.RPG_TMP ?? path.join(process.env.TEMP ?? root, 'cloudvale-story');
fs.mkdirSync(tmp, { recursive: true });
const bundle = (entry, name) => {
  const out = path.join(tmp, name);
  findEsbuild().buildSync({ entryPoints: [path.join(game, entry)], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
  return import(pathToFileURL(out).href + `?t=${Date.now()}`);
};
const { GuidePlanner, STEP } = await bundle('Scripts/GuidePath.ts', 'GuidePath.mjs');
const { ENEMIES, livesIn } = await bundle('Scripts/Data.ts', 'Data.mjs');
const { loadAreas } = await import(pathToFileURL(path.join(here, 'lib/areamaps.mjs')).href);
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(game, rel), 'utf8').replace(/^\uFEFF/, ''));

let failures = 0, checks = 0;
const ok = (cond, msg) => {
  checks++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${msg}`);
  }
};

// ---------------------------------------------------------------- the map (as World.load reads it)
// every area has its own grid; targets in another area are reached from where the player arrives there
const AREAS = loadAreas(readJson, GuidePlanner);
const { places, walkable } = AREAS;

// ---------------------------------------------------------------- what targets can name (from the scene)
const scene = readJson('Scenes/Cloudvale.scene.json');
const byId = new Map(scene.objects.map((o) => [o.id, o]));
const worldPos = (o) => {
  // scene objects are flat with parent ids; positions add up (the world generator never rotates parents)
  let x = 0, z = 0;
  for (let c = o; c; c = c.parent ? byId.get(c.parent) : null) {
    const t = c.components.find((k) => k.type === 'Transform');
    const p = t?.data?.position ?? t?.data?.localPosition ?? [0, 0, 0];
    x += p[0];
    z += p[2];
  }
  return [x, z];
};
const things = { npc: new Map(), chest: new Map(), trigger: new Map(), shrine: new Map(), lair: new Map(), gate: [], spawns: [], fishing: [] };
for (const o of scene.objects) {
  for (const c of o.components ?? []) {
    if (c.type === 'Npc') things.npc.set(c.data.npcId, worldPos(o));
    if (c.type === 'Chest') things.chest.set(c.data.chestId, worldPos(o));
    if (c.type === 'EventTrigger') things.trigger.set(c.data.eventId, worldPos(o));
    if (c.type === 'SavePoint') things.shrine.set(c.data.shrineId, worldPos(o));
    if (c.type === 'BossLair') things.lair.set(c.data.enemyId, worldPos(o));
    if (c.type === 'FishingSpot') things.fishing.push({ kind: c.data.kind ?? 'river', at: worldPos(o) });
    if (c.type === 'EnemySpawn') things.spawns.push({ region: c.data.region ?? 'meadow', at: worldPos(o) });
    if (c.type === 'Gate') {
      const [x, z] = worldPos(o);
      things.gate.push({ x, z, r: c.data.radius ?? 3 });
    }
  }
}
ok(things.npc.size > 0 && things.chest.size > 0 && things.trigger.size > 0, 'scene objects found (Npc / Chest / EventTrigger)');

/** spec → world points it can stand for (monsters: while none roams, the guide leads to the spawns they live at) */
function resolve(spec) {
  const colon = spec.indexOf(':');
  const kind = spec.slice(0, colon), name = spec.slice(colon + 1);
  if (kind === 'place') {
    const p = places.places[name] ?? places.areaPlaces?.[name];
    return p ? [p] : [];
  }
  if (kind === 'fishing') {
    // (without a rod the guide leads to Old Wendel first)
    const spots = things.fishing.filter((f) => f.kind === name).map((f) => f.at);
    return spots.length && things.npc.has('angler') ? spots : null;
  }
  if (kind === 'monster') {
    if (!ENEMIES[name]) return null;
    const homes = things.spawns.filter((s) => livesIn(s.region, name)).map((s) => s.at);
    return homes.length ? homes : null;
  }
  const m = things[kind];
  if (!(m instanceof Map)) return null;
  return m.has(name) ? [m.get(name)] : null;
}

// ---------------------------------------------------------------- quest targets
const quests = readJson('Story/Quests.json').quests;
const targets = [];
for (const [id, q] of Object.entries(quests)) {
  q.steps.forEach((s, i) => {
    if (q.main) ok(!!s.target, `main step ${i} has a target`);
    if (!s.target) return;
    // a list leads to its nearest valid entry: mixing kinds (a chest, then the person to bring it to) points at
    // whichever is closer — the quest giver standing next to the player hid the chest (The Night Bells)
    if (Array.isArray(s.target)) ok(new Set(s.target.map((t) => t.slice(0, t.indexOf(':')))).size === 1, `${id} step ${i}: one kind of target in the list`);
    for (const spec of Array.isArray(s.target) ? s.target : [s.target]) {
      const r = resolve(spec);
      ok(r !== null, `${id} step ${i}: target "${spec}" names something real`);
      for (const p of r ?? []) targets.push({ label: `${id}[${i}] ${spec}`, x: p[0], z: p[1], afterSeal: id === 'main' && i >= 5 });
    }
  });
}
ok(targets.length >= 15, `targets with positions: ${targets.length}`);

// ---------------------------------------------------------------- paths
let worst = 0, longest = 0;
for (const t of targets) {
  const area = AREAS.areaAt(t.x, t.z);
  const planner = AREAS.planners.get(area);
  // the nearest place the player arrives at in the target's area (Cloudvale: the start)
  let sx = 0, sz = 0, p = null;
  const t0 = performance.now();
  for (const [ax, az] of AREAS.starts(area)) {
    const q = planner.find(ax, az, t.x, t.z, []);
    if (q && (!p || q.length < p.length)) (p = q), (sx = ax), (sz = az);
  }
  worst = Math.max(worst, (performance.now() - t0) / Math.max(1, AREAS.starts(area).length));
  ok(!!p, `${t.label}: reachable from the start of ${area}`);
  if (!p) continue;
  longest = Math.max(longest, p.length);
  const pts = p.points;
  // ends
  ok(Math.hypot(pts[0] - sx, pts[1] - sz) < 1e-3, `${t.label}: starts at the start`);
  ok(Math.hypot(pts[2 * p.count - 2] - t.x, pts[2 * p.count - 1] - t.z) < 6.5, `${t.label}: ends at the target`);
  let offGrid = 0, badStep = 0, shortStep = 0, sharp = 0, firstOff = '';
  for (let i = 0; i < p.count; i++) {
    if (!walkable(pts[2 * i], pts[2 * i + 1])) {
      offGrid++;
      firstOff ||= ` first #${i}/${p.count} at (${pts[2 * i].toFixed(1)}, ${pts[2 * i + 1].toFixed(1)})`;
    }
    if (i > 0) {
      const d = Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
      // arc-length samples: the chord across a bend is a little shorter than STEP (much shorter only at a kept corner)
      if (d > STEP + 1e-3) badStep++;
      if (i < p.count - 1 && d < STEP * 0.8) shortStep++;
    }
    if (i > 1 && i < p.count - 1) {
      const ax = pts[2 * i - 2] - pts[2 * i - 4], az = pts[2 * i - 1] - pts[2 * i - 3];
      const bx = pts[2 * i] - pts[2 * i - 2], bz = pts[2 * i + 1] - pts[2 * i - 1];
      const turn = Math.acos(Math.max(-1, Math.min(1, (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1))));
      if (turn > (40 * Math.PI) / 180) sharp++;
    }
  }
  ok(offGrid === 0, `${t.label}: all ${p.count} points on walkable ground (${offGrid} off${firstOff})`);
  ok(badStep === 0 && shortStep <= 2, `${t.label}: points ${STEP} m apart (${badStep} too far, ${shortStep} at kept corners)`);
  // (piers and vault doors of the other areas: one more right-angle step onto a deck / through a door)
  ok(sharp <= (area === 'cloudvale' ? 1 : 2), `${t.label}: smooth turns (${sharp} sharper than 40°)`);
  ok(p.length < Math.hypot(t.x - sx, t.z - sz) * 2.2 + 25, `${t.label}: no long detour (${p.length.toFixed(0)} m)`);
  // the same search again gives the same path
  const q = planner.find(sx, sz, t.x, t.z, []);
  ok(q && q.count === p.count && q.points.every((v, i) => v === pts[i]), `${t.label}: deterministic`);
  // with the seal still closed, everything before it stays reachable
  // (only Cloudvale: the Undercroft's targets lie behind its puzzle doors)
  if (!t.afterSeal && area === 'cloudvale') ok(!!planner.find(sx, sz, t.x, t.z, things.gate), `${t.label}: reachable with the gates closed`);
}
ok(worst < 60, `slowest search ${worst.toFixed(1)} ms (< 60)`);
// the sanctum is behind the seal: closed gates must cut it off (the guide stops at the seal instead of leading through)
const sanctum = things.trigger.get('sanctum');
if (sanctum && things.gate.length) ok(!AREAS.planners.get('cloudvale').find(places.start[0], places.start[1], sanctum[0], sanctum[1], things.gate), 'the sealed gate blocks the way to the sanctum');
// the Undercroft's doors: closed, they keep the Keeper's vault and the Deep Sanctum out of reach
for (const id of ['keeper_chamber', 'deep_sanctum']) {
  const t = things.trigger.get(id);
  if (!t) continue;
  const [ax, az] = AREAS.starts('undercroft')[0];
  ok(!AREAS.planners.get('undercroft').find(ax, az, t[0], t[1], things.gate), `the Undercroft doors block the way to ${id}`);
}

console.log(`${checks - failures}/${checks} checks passed · ${targets.length} targets · longest path ${longest.toFixed(0)} m · slowest search ${worst.toFixed(1)} ms`);
process.exit(failures ? 1 : 0);
