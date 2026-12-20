// Tests of the living world (Assets/Game/Scripts/Life.ts) against the real data (Data/Calendar.json,
// Data/Schedules.json, Data/Walk.json, the FISH / MEALS / FORGE_* tables of Scripts/Data.ts).
//
//   node Tools~/life-test.mjs        exit code 1 on any failure
//
// Checks:
// - the calendar: dates, years, the festival day and hours, smooth season colours;
// - schedules: every spot exists and stands on walkable ground, every villager has a place at every hour (dry, wet,
//   festival), indoors only at doors, and each move between consecutive places can be walked;
// - fishing: every fish is an item, every spot has fish at every hour / weather / season, picks follow the weights,
//   the reeling game stays playable;
// - forge and meals: costs name real items, bonuses grow with the level, every ingredient can be found (a drop or a
//   fish), every meal passive exists.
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
const L = await bundle('Scripts/Life.ts', 'Life.mjs');
const D = await bundle('Scripts/Data.ts', 'Data.mjs');
const { GuidePlanner } = await bundle('Scripts/GuidePath.ts', 'GuidePath.mjs');
const { loadAreas } = await import(pathToFileURL(path.join(here, 'lib/areamaps.mjs')).href);
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(game, rel), 'utf8').replace(/^\uFEFF/, ''));
const cal = readJson('Data/Calendar.json');
const sched = readJson('Data/Schedules.json');
const weather = readJson('Data/Weather.json');

let failures = 0, checks = 0;
const ok = (cond, msg) => {
  checks++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${msg}`);
  }
};

// ---------------------------------------------------------------- calendar
{
  const d0 = L.dateOf(cal, 0);
  ok(d0.year === 1 && d0.season === cal.start[0] && d0.day === cal.start[1], `day 0 = the start date (${L.formatDate(d0)})`);
  const perYear = cal.daysPerSeason * cal.seasons.length;
  let prev = d0;
  for (let i = 1; i < perYear * 3; i++) {
    const d = L.dateOf(cal, i);
    const next = prev.day < cal.daysPerSeason ? d.day === prev.day + 1 && d.season === prev.season : d.day === 1 && d.season === (prev.season + 1) % cal.seasons.length;
    ok(next, `day ${i} follows day ${i - 1} (${L.formatDate(prev)} → ${L.formatDate(d)})`);
    ok(d.year === prev.year + (d.season === 0 && d.day === 1 ? 1 : 0), `year of day ${i}`);
    prev = d;
  }
  ok(cal.seasons.some((s) => s.id === cal.festival.season) && cal.festival.day >= 1 && cal.festival.day <= cal.daysPerSeason, 'festival date exists');
  const fd = L.daysToFestival(cal, 0);
  ok(fd >= 0 && L.festivalDay(cal, fd), `first festival in ${fd} days`);
  ok(L.festivalNow(cal, fd, (cal.festival.from + cal.festival.to) / 2) && !L.festivalNow(cal, fd, cal.festival.from - 0.5) && !L.festivalNow(cal, fd + 1, cal.festival.from + 1), 'festival hours');
  ok(L.daysToFestival(cal, fd + 1) === perYear - 1, 'the festival comes back a year later');
  let worst = 0;
  let last = L.seasonLook(cal, 0, 0);
  for (let h = 1; h < perYear * 24 * 2; h++) {
    const c = L.seasonLook(cal, Math.floor(h / 24), h % 24);
    for (const k of ['grass', 'foliage', 'ground']) for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs(c[k][i] - last[k][i]));
    last = c;
  }
  ok(worst < 0.06, `season colours change smoothly (largest hourly step ${worst.toFixed(3)})`);
  for (const s of cal.seasons) for (const k of Object.keys(s.weather)) ok(weather.states[k], `season ${s.id}: weather '${k}' exists`);
}

// ---------------------------------------------------------------- schedules
{
  const walk = readJson('Data/Walk.json');
  const bin = Buffer.from(walk.rle, 'base64').toString('latin1');
  const grid = new Uint8Array(walk.width * walk.height);
  for (let i = 0, k = 0; i < bin.length; i += 2) {
    grid.fill(bin.charCodeAt(i), k, k + bin.charCodeAt(i + 1));
    k += bin.charCodeAt(i + 1);
  }
  const map = { width: walk.width, height: walk.height, ox: walk.origin[0], oz: walk.origin[1], grid };
  const walkable = (x, z) => {
    const i = Math.floor(x - map.ox), j = Math.floor(z - map.oz);
    return i >= 0 && j >= 0 && i < map.width && j < map.height && (grid[j * map.width + i] & 1) === 1;
  };
  const planner = new GuidePlanner(map);
  for (const [id, [x, z]] of Object.entries(sched.spots)) ok(walkable(x, z), `spot '${id}' (${x}, ${z}) is walkable`);
  const scene = fs.readFileSync(path.join(game, 'Scenes/Cloudvale.scene.json'), 'utf8');
  const AREAS = loadAreas(readJson, GuidePlanner);
  const routes = new Set();
  for (const [npc, s] of Object.entries(sched.npcs)) {
    ok(scene.includes(`"npcId": "${npc}"`), `villager '${npc}' is in the scene`);
    if (s.festival) ok(sched.spots[s.festival], `${npc}: festival spot '${s.festival}'`);
    for (const e of s.entries) {
      ok(sched.spots[e.at], `${npc}: spot '${e.at}'`);
      if (e.rain) ok(sched.spots[e.rain], `${npc}: rain spot '${e.rain}'`);
      if (e.hidden) ok(e.at.endsWith('_door'), `${npc}: goes inside only at a door (${e.at})`);
    }
    for (const fest of [false, true]) for (const wet of [false, true]) {
      let prev = null;
      for (let h = 0; h < 48; h += 0.25) {
        const p = L.placementOf(sched, npc, h % 24, wet, fest);
        ok(p, `${npc} has a place at ${h % 24}h (wet ${wet}, festival ${fest})`);
        if (p && prev && p.spot !== prev.spot) routes.add(`${prev.spot}>${p.spot}`);
        prev = p;
      }
    }
  }
  for (const r of routes) {
    const [a, b] = r.split('>').map((k) => sched.spots[k]);
    ok(planner.find(a[0], a[1], b[0], b[1]), `a villager can walk ${r}`);
  }
  console.log(`schedules: ${Object.keys(sched.npcs).length} villagers, ${routes.size} routes`);

  // Every interactable must be reachable on foot: a walkable cell inside its interaction radius
  // that the planner can reach from the village square.
  const sceneJson = JSON.parse(scene);
  const byId = new Map(sceneJson.objects.map((o) => [o.id, o]));
  const worldPos = (o) => {
    let x = 0, z = 0;
    for (let c = o; c; c = c.parent ? byId.get(c.parent) : null) {
      const p = c.components.find((k) => k.type === 'Transform')?.data.position ?? [0, 0, 0];
      x += p[0];
      z += p[2];
    }
    return [x, z];
  };
  const square = sched.spots.square ?? Object.values(sched.spots)[0];
  // other areas: from any place the player arrives at there (their travel destinations)
  const reachable = (x, z) => {
    const area = AREAS.areaAt(x, z);
    if (area === 'cloudvale') return walkable(x, z) && planner.find(square[0], square[1], x, z);
    return AREAS.walkable(x, z) && AREAS.starts(area).some(([ax, az]) => AREAS.planners.get(area).find(ax, az, x, z));
  };
  const RADIUS = { CrestShrine: 2.3, BossLair: 3.2, FishingSpot: 2.4 };
  let checked = 0;
  for (const o of sceneJson.objects) {
    const kind = o.components.find((k) => RADIUS[k.type])?.type;
    if (!kind) continue;
    const [x, z] = worldPos(o);
    const r = RADIUS[kind] - 0.5;
    let reach = null;
    for (let dz = -r; dz <= r && !reach; dz += 0.5)
      for (let dx = -r; dx <= r && !reach; dx += 0.5)
        if (dx * dx + dz * dz <= r * r && reachable(x + dx, z + dz)) reach = [x + dx, z + dz];
    ok(reach, `${kind} '${o.name}' (${x.toFixed(1)}, ${z.toFixed(1)}) can be reached on foot`);
    checked++;
  }
  ok(checked >= 10, `interactables found in the scene (${checked})`);
}

// ---------------------------------------------------------------- fishing
{
  for (const f of Object.values(D.FISH)) ok(D.ITEMS[f.id]?.kind === 'material', `fish '${f.id}' is a material item`);
  for (const spot of ['river', 'deep'])
    for (const s of cal.seasons)
      for (const w of Object.keys(weather.states))
        for (let h = 0; h < 24; h++) ok(L.fishCandidates(spot, h + 0.5, w, s.id).length > 0, `${spot} has fish at ${h}h, ${w}, ${s.id}`);
  const night = L.fishCandidates('deep', 23, 'clear', 'autumn').map((c) => c.fish.id);
  ok(night.includes('moonfin') && !L.fishCandidates('river', 23, 'clear', 'autumn').some((c) => c.fish.id === 'moonfin'), 'the Moonfin: deep pool, clear autumn nights');
  ok(!L.fishCandidates('deep', 12, 'clear', 'autumn').some((c) => c.fish.id === 'eel'), 'no eels at noon');
  const c = L.fishCandidates('river', 8, 'clear', 'spring');
  const counts = {};
  for (let i = 0; i < 10000; i++) {
    const f = L.pickFish(c, (i + 0.5) / 10000);
    counts[f.id] = (counts[f.id] ?? 0) + 1;
  }
  const total = c.reduce((n, x) => n + x.weight, 0);
  for (const x of c) ok(Math.abs(counts[x.fish.id] / 10000 - x.weight / total) < 0.01, `pick share of ${x.fish.id}`);
  for (let d = 1; d <= 5; d++) {
    const r = L.reelOf(d);
    ok(r.zone >= 0.1 && r.speed <= 1.5 && r.hits >= 1 && r.misses >= 1 && r.bite >= 0.45, `reeling game ${d} stays playable (${JSON.stringify(r)})`);
  }
  for (const f of Object.values(D.FISH)) {
    ok(L.fishSize(f, 0) === f.size[0] && L.fishSize(f, 0.9999) <= f.size[1], `${f.id} sizes`);
  }
}

// ---------------------------------------------------------------- forge, meals, materials
{
  const dropped = new Set();
  for (const e of Object.values(D.ENEMIES)) for (const [id] of e.drops ?? []) {
    ok(D.ITEMS[id], `${e.id} drops a real item '${id}'`);
    dropped.add(id);
  }
  const findable = (id) => dropped.has(id) || D.FISH[id];
  for (const [i, lv] of D.FORGE_LEVELS.entries()) {
    ok(lv.gold > 0 && (i === 0 || lv.gold > D.FORGE_LEVELS[i - 1].gold), `forge level ${i + 1} costs more`);
    for (const id of Object.keys(lv.items)) ok(D.ITEMS[id] && findable(id), `forge level ${i + 1}: '${id}' can be found`);
  }
  ok(L.forgeCost(D.MAX_FORGE) === null && L.forgeCost(0), 'forge cost range');
  for (const w of Object.values(D.ITEMS).filter((x) => x.kind === 'weapon')) {
    let prev = 0;
    for (let lv = 1; lv <= D.MAX_FORGE; lv++) {
      const b = L.forgeBonus(w.id, lv);
      const sum = Object.values(b).reduce((a, v) => a + v, 0);
      ok(sum > prev, `${w.id} +${lv} adds more than +${lv - 1}`);
      prev = sum;
    }
  }
  ok(L.forgedName('ironsword', 2) === 'Iron Sword +2' && L.forgedName('ironsword', 0) === 'Iron Sword', 'forged names');
  for (const r of D.FORGE_RECIPES) {
    ok(D.ITEMS[r.id] && D.ITEMS[r.id].price === 0, `recipe '${r.id}' makes a forge-only item`);
    for (const id of Object.keys(r.items)) ok(findable(id), `recipe '${r.id}': '${id}' can be found`);
  }
  for (const m of Object.values(D.MEALS)) {
    for (const id of Object.keys(m.items)) ok(D.ITEMS[id] && findable(id), `meal '${m.id}': '${id}' can be found`);
    if (m.passive) ok(D.PASSIVES[m.passive], `meal '${m.id}': passive '${m.passive}'`);
    if (m.learn !== 'start' && m.learn !== 'flag') ok(D.FISH[m.learn], `meal '${m.id}' is learned from a real fish`);
    for (const k of Object.keys(m.stats ?? {})) ok(['hp', 'sp', 'atk', 'def', 'mag', 'spd'].includes(k), `meal '${m.id}': stat ${k}`);
  }
  ok(L.mealKnown(D.MEALS.herbbrew, () => 0, () => 0) && !L.mealKnown(D.MEALS.troutpie, () => 0, () => 0) && L.mealKnown(D.MEALS.troutpie, () => 0, (f) => (f === 'trout' ? 1 : 0)), 'meal recipes are learned');
  const s = L.mealStats({ hp: 100, sp: 50, atk: 20, def: 10, mag: 10, spd: 10 }, 'troutpie');
  ok(s.atk === 22 && s.hp === 105 && s.def === 10, 'meal stats');
  for (const id of D.SHOPS.festival) ok(D.ITEMS[id] && D.ITEMS[id].price > 0, `festival stall sells '${id}'`);
}

console.log(`life: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
