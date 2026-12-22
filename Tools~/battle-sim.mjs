// Battle balance simulator: runs the real battle rules (Assets/Game/Scripts/BattleCore.ts) headless, the party
// choosing with the Auto-battle logic, against every encounter group of every region, the mini-bosses and the
// bosses — and checks the data the battles read (Data.ts) for broken references.
//
//   node Tools~/battle-sim.mjs                 table: party level N vs region N
//   node Tools~/battle-sim.mjs --check         also fail (exit code 1) when a row leaves its target range
//   node Tools~/battle-sim.mjs --runs 400      battles per row (default 200)
//   node Tools~/battle-sim.mjs --region 4      one region only
//   node Tools~/battle-sim.mjs --no-crests     the party without Lantern Crests
//   node Tools~/battle-sim.mjs --weather storm the weather of every battle (clear, rain, storm, mist, ashfall...)
//   node Tools~/battle-sim.mjs --night         night battles
//   node Tools~/battle-sim.mjs --party alden,mira --levels 1,1,1   other members / levels on arrival (every region)
//
// Rerun after every change to Data.ts (stats, skills, enemies, encounter tables) or BattleCore.ts.
// Columns: win % · rounds (mean) · party HP lost (mean % of the party's max HP, wins only) · KOs per battle
// · Breaks / Lantern Links / charged moves (cancelled) per battle.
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

// ---------------------------------------------------------------- options
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? def : argv[i + 1];
};
const CHECK = argv.includes('--check');
const RUNS = Number(opt('runs', 200));
const ONLY = opt('region', null);
const CRESTS_ON = !argv.includes('--no-crests');
const WEATHER = opt('weather', 'clear');
const NIGHT = argv.includes('--night');
/** party levels of regions 1-6 (--levels 3,6,9,12,16,20) */
const LEVELS = opt('levels', null)?.split(',').map(Number);

// ---------------------------------------------------------------- bundle the rules (engine stubbed)
const tmp = process.env.RPG_TMP ?? path.join(process.env.TEMP ?? root, 'cloudvale-sim');
fs.mkdirSync(tmp, { recursive: true });
const out = path.join(tmp, 'battle-core.mjs');
await findEsbuild().build({
  stdin: {
    contents: "export * from './BattleCore'; export * as Data from './Data'; export * as State from './State';",
    resolveDir: path.join(game, 'Scripts'), loader: 'ts',
  },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error',
  plugins: [{
    name: 'pia-stub',
    setup(b) {
      b.onResolve({ filter: /^@pia\/core$/ }, () => ({ path: 'pia-core', namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
        contents: 'export const PlayerPrefs = { getString: () => "", setString() {}, getInt: () => 0, setInt() {}, hasKey: () => false, deleteKey() {}, save() {} }; export const Time = { unscaledDeltaTime: 0 };',
        loader: 'js',
      }));
    },
  }],
});
const { BattleCore, Data, State } = await import(pathToFileURL(out).href + `?t=${Date.now()}`);
const { ENEMIES, ENCOUNTERS, HEROES, ITEMS, SKILLS, CRESTS, LINKS, PASSIVES, LAIRS, REGION_ENCOUNTER, REGION_SCALE, SHOPS, CHESTS, STATUS_NAMES } = Data;

// ---------------------------------------------------------------- data checks
let failures = 0;
const fail = (msg) => {
  failures++;
  console.log(`  ✗ ${msg}`);
};
{
  const skill = (id, where) => SKILLS[id] || fail(`${where}: unknown skill '${id}'`);
  const item = (id, where) => ITEMS[id] || fail(`${where}: unknown item '${id}'`);
  for (const h of Object.values(HEROES)) {
    for (const [s] of h.skills) skill(s, `hero ${h.id}`);
    for (const [p] of h.passives ?? []) PASSIVES[p] || fail(`hero ${h.id}: unknown passive '${p}'`);
    for (const id of Object.values(h.startEquip)) if (id) item(id, `hero ${h.id} startEquip`);
  }
  for (const c of Object.values(CRESTS)) {
    for (const [s] of c.skills) skill(s, `crest ${c.id}`);
    PASSIVES[c.passive] || fail(`crest ${c.id}: unknown passive '${c.passive}'`);
    for (let i = 1; i < c.skills.length; i++) if (c.skills[i][1] <= c.skills[i - 1][1]) fail(`crest ${c.id}: JP costs must grow`);
    if (c.skills.at(-1)[1] >= c.masterJp) fail(`crest ${c.id}: the last skill must cost less than mastery`);
  }
  const pairs = new Set();
  for (const l of LINKS) {
    for (const h of l.pair) HEROES[h] || fail(`link ${l.id}: unknown hero '${h}'`);
    const key = [...l.pair].sort().join('+');
    if (pairs.has(key)) fail(`link ${l.id}: a second duo attack for ${key}`);
    pairs.add(key);
    if (l.status && !STATUS_NAMES[l.status.id]) fail(`link ${l.id}: unknown status`);
  }
  const heroes = Object.keys(HEROES);
  for (let i = 0; i < heroes.length; i++) for (let j = i + 1; j < heroes.length; j++) if (!pairs.has([heroes[i], heroes[j]].sort().join('+'))) fail(`no duo attack for ${heroes[i]} + ${heroes[j]}`);
  for (const e of Object.values(ENEMIES)) {
    for (const [m] of e.moves) if (m !== 'attack') skill(m, `enemy ${e.id}`);
    for (const [d] of e.drops ?? []) item(d, `enemy ${e.id} drops`);
    if (e.charge) skill(e.charge.skill, `enemy ${e.id} charge`);
    if (e.mech === 'stance' && !e.stances) fail(`enemy ${e.id}: stance without stances`);
  }
  for (const [k, groups] of Object.entries(ENCOUNTERS)) for (const g of groups) for (const id of g) ENEMIES[id] || fail(`encounters ${k}: unknown enemy '${id}'`);
  for (const id of Object.keys(LAIRS)) ENEMIES[id]?.boss || fail(`lair ${id}: not a boss enemy`);
  for (const [s, list] of Object.entries(SHOPS)) for (const id of list) item(id, `shop ${s}`);
  for (const [c, v] of Object.entries(CHESTS)) {
    const id = v.split(':')[0];
    if (id !== 'gold') item(id, `chest ${c}`);
  }
  for (const s of Object.values(SKILLS)) {
    for (const st of [s.status, s.buff, ...(s.buffs ?? [])]) if (st && !STATUS_NAMES[st.id]) fail(`skill ${s.id}: unknown status '${st.id}'`);
  }
  // every enemy is met somewhere (encounter tables, lairs, story bosses)
  const met = new Set([...Object.values(ENCOUNTERS).flat(2), ...Object.keys(LAIRS), 'alphawolf', 'warden']);
  for (const id of Object.keys(ENEMIES)) if (!met.has(id)) fail(`enemy ${id} is never met`);
  // sprites
  const sheets = path.join(game, 'Art/sprites.generated.json');
  if (fs.existsSync(sheets)) {
    const txt = fs.readFileSync(sheets, 'utf8');
    for (const e of Object.values(ENEMIES)) if (!txt.includes(`"${e.sheet}"`)) fail(`enemy ${e.id}: no sprite sheet '${e.sheet}' (rerun Tools~/make-sprites.mjs)`);
  }
}
console.log(failures ? `data checks: ${failures} problem(s)` : 'data checks: ok');

// ---------------------------------------------------------------- the party per region
/**
 * Party level, members, gear and crest JP on ARRIVAL in each region, along the main road: Thornbury (1, no field
 * foes) → over the bridge into the Windmere Hills (3) with Mira only, both Lv 1 → Kael joins on the hills (forced
 * battle) → the riverbank (2, a side strip) → Glimmerwood (4) as three, Vivienne joins after Grimfang → the castle
 * ruins (5) → the sanctum (6). Levels: every member gets the battle's full EXP (Data.xpToNext), ~10-14 field battles
 * per region plus quest rewards (a player who fights what crosses their path); gear = the shops / chests reachable by
 * then. Before 2026-12 this table assumed the hills came after the forest (Lv 6 party of four): the first battles of
 * a new game were lost by a Lv 1 pair.
 */
const PROGRESS = {
  1: { level: 1, party: ['alden', 'mira'], gear: 0, crestJp: 0 },
  2: { level: 3, party: ['alden', 'mira', 'kael'], gear: 0, crestJp: 20 },
  3: { level: 1, party: ['alden', 'mira'], gear: 0, crestJp: 0 },
  4: { level: 4, party: ['alden', 'mira', 'kael'], gear: 1, crestJp: 60 },
  5: { level: 7, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 1, crestJp: 160 },
  6: { level: 9, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 2, crestJp: 250 },
  // phase 4: the Harbour Road, the Frostpeak Trail and the Undercroft open around the middle of the main road;
  // players reach them after the castle at the earliest (region 7 = Saltmere town has no battles)
  7: { level: 11, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 2, crestJp: 300 },
  8: { level: 11, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 2, crestJp: 300 },
  9: { level: 12, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 3, crestJp: 340 },
  10: { level: 13, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 3, crestJp: 360 },
  11: { level: 14, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 3, crestJp: 380 },
  12: { level: 15, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 3, crestJp: 400 },
  13: { level: 15, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 3, crestJp: 400 },
  // post-game: every personal story done (ultimates, their weapons)
  14: { level: 24, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 4, crestJp: 700, ultimates: true },
};
const ULTIMATES = { alden: 'sunsunder', mira: 'tidevow', kael: 'skypiercer', vivienne: 'starfall' };
/** field battles are fought back to back: HP / SP carry over this many battles (the fallen stand up with 1 HP) */
const STREAK = Number(opt('streak', 4));
const GEAR = [
  null,
  { alden: ['ironsword', 'leather', 'charm'], mira: ['willowstaff', 'silkrobe', 'amulet'], kael: ['huntbow', 'leather', 'ring'], vivienne: ['starbook', 'silkrobe', 'amulet'] },
  { alden: ['emberblade', 'chain', 'charm'], mira: ['dewstaff', 'silkrobe', 'fireflycharm'], kael: ['windbow', 'chain', 'ring'], vivienne: ['lanternbook', 'silkrobe', 'fireflycharm'] },
  { alden: ['cutlass', 'oilskin', 'icepick'], mira: ['coralstaff', 'oilskin', 'shellring'], kael: ['whalebow', 'oilskin', 'icepick'], vivienne: ['tidebook', 'oilskin', 'shellring'] },
  { alden: ['oathblade', 'moonmail', 'festivalcharm'], mira: ['tidebloomstaff', 'furcoat', 'shellring'], kael: ['skybow', 'furcoat', 'icepick'], vivienne: ['starlantern', 'furcoat', 'shellring'] },
];
/** which crest each hero wears in the sim (the crests found by that region) */
const SIM_CRESTS = { alden: 'bulwark', mira: 'dawn', kael: 'gale', vivienne: 'ember' };
const CREST_REGION = { bulwark: 1, frost: 2, dawn: 2, gale: 3, shade: 4, ember: 5 };

// --scale 3:2.4:1.5:1.3,4:3:1.7 = try region strengths (hp, atk, def) without editing Data.ts
for (const part of (opt('scale', '') ?? '').split(',').filter(Boolean)) {
  const [r, hp, atk, def] = part.split(':').map(Number);
  REGION_SCALE[r] = { ...REGION_SCALE[r], hp, atk: atk ?? REGION_SCALE[r].atk, def: def ?? REGION_SCALE[r].def };
}
// --boss alphawolf:2.5:1.4 = try boss strengths (hp, atk)
for (const part of (opt('boss', '') ?? '').split(',').filter(Boolean)) {
  const [id, hp, atk] = part.split(':');
  const s = ENEMIES[id].stats;
  s.hp = Math.round(s.hp * Number(hp));
  if (atk) (s.atk = Math.round(s.atk * Number(atk))), (s.mag = Math.round(s.mag * Number(atk)));
}
if (LEVELS) LEVELS.forEach((lv, i) => PROGRESS[i + 1] && (PROGRESS[i + 1].level = lv));
const PARTY = opt('party', null)?.split(',');

/** the story battles and optional mini-bosses: who fights them, at which level (overrides of PROGRESS) */
const STORY = {
  // trigger_meet_kael: right after the first field battles of the hills, Kael joins at the pair's level
  kael: { level: 2, party: ['alden', 'mira', 'kael'], gear: 0, crestJp: 0 },
  // trigger_forest_clearing: Grimfang and one of his wolves at the end of Glimmerwood, before Vivienne joins — the trio
  // of the forest's arrival plus a few field battles (at Lv 4 it should still be winnable: ~85 %)
  grimfang: { level: 5, party: ['alden', 'mira', 'kael'], gear: 1, crestJp: 80 },
  // trigger_sanctum: Morcant at the end of the castle (at Lv 9, the castle's arrival level: ~85 %)
  morcant: { level: 10, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 2, crestJp: 300 },
};
/** mini-boss lairs are optional (come back stronger): the party a few levels past the region's arrival */
const MINI = {
  2: { level: 5, party: ['alden', 'mira', 'kael'], gear: 1, crestJp: 60 },
  3: { level: 6, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 1, crestJp: 60 },
  4: { level: 8, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 1, crestJp: 160 },
  5: { level: 10, party: ['alden', 'mira', 'kael', 'vivienne'], gear: 2, crestJp: 250 },
};

function party(region, over) {
  const p = { ...PROGRESS[region], ...(over ?? {}), ...(PARTY ? { party: PARTY } : {}) };
  return p.party.map((id) => {
    const m = State.GameState.newMember(id, p.level);
    const g = GEAR[p.gear]?.[id];
    if (g) m.equip = { weapon: g[0], armor: g[1], accessory: g[2] };
    const crest = SIM_CRESTS[id];
    if (CRESTS_ON && p.crestJp > 0 && CREST_REGION[crest] <= region) {
      m.crest = crest;
      m.jp = { [crest]: p.crestJp };
      State.fillPassiveSlots(m);
    }
    if (p.ultimates) m.learned = [ULTIMATES[id]];
    const s = State.statsOf(m);
    m.hp = s.hp;
    m.sp = s.sp;
    return m;
  });
}

// ---------------------------------------------------------------- one battle, headless
function mulberry(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const noop = () => {};
const resolved = () => Promise.resolve();
function headlessView(getCore) {
  return {
    choose: (f) => Promise.resolve(getCore().autoAction(f)),
    say: noop, wait: resolved, refresh: noop, turnStart: noop, actionStart: resolved, actionEnd: resolved, swing: resolved, hit: resolved,
    heal: noop, status: noop, note: noop, boost: noop, tick: resolved, shieldsBack: noop, phase: resolved, linkStart: resolved, linkEnd: resolved, kill: resolved, down: noop,
  };
}
const WEATHER_DAMAGE = {
  clear: {}, cloudy: {}, rain: { fire: 0.75, ice: 1.15 }, storm: { fire: 0.65, wind: 1.3, light: 1.2 }, mist: { bow: 0.85 }, ashfall: { fire: 1.2, light: 0.9 }, snow: { ice: 1.2, fire: 0.9 }, blizzard: { ice: 1.35, fire: 0.8, bow: 0.85 },
};

async function fight(region, enemies, seed, members) {
  const rng = mulberry(seed);
  const known = new Set();
  let core;
  core = new BattleCore(
    {
      party: members, enemies, rng, night: NIGHT, scale: REGION_SCALE[region],
      weather: { id: WEATHER, label: WEATHER, damage: WEATHER_DAMAGE[WEATHER] ?? {} },
      // a player who has met the foe knows its weaknesses after the first battle: half of the runs know them
      knownWeak: (e, t) => known.has(`${e}:${t}`) || (seed & 1) === 0,
      learnWeak: (e, t) => known.add(`${e}:${t}`),
    },
    headlessView(() => core),
  );
  const heroes = core.fighters.filter((f) => f.side === 'party');
  const maxHp = heroes.reduce((s, f) => s + f.maxHp, 0);
  const hpStart = heroes.reduce((s, f) => s + Math.max(0, f.hp), 0);
  const result = await core.run();
  const hpLeft = heroes.reduce((s, f) => s + Math.max(0, f.hp), 0);
  for (const f of heroes) {
    f.member.hp = Math.max(1, f.hp);
    f.member.sp = f.sp;
    f.member.poison = f.status.get('poison') ?? 0;
  }
  return { result, rounds: core.round, lost: Math.max(0, hpStart - hpLeft) / maxHp, kos: heroes.filter((f) => f.hp <= 0).length, stats: core.stats };
}

// ---------------------------------------------------------------- the table
/**
 * Target ranges. Field groups are fought in streaks without items (the auto party only heals with skills), so a
 * win rate a little under 100% means "bring potions". "hp" is the party's net HP loss at the end of a won battle.
 */
const TARGETS = {
  normal: { win: 0.9, rounds: [1, 5.5], lost: [0, 0.4] },
  mini: { win: 0.8, rounds: [5, 14], lost: [0.05, 0.7] },
  boss: { win: 0.75, rounds: [5, 16], lost: [0.05, 0.8] },
  // a forced, no-escape battle of the main road with a fresh party
  story: { win: 0.97, rounds: [1, 8], lost: [0, 0.6] },
};
const rows = [];
async function row(label, region, enemies, kind, over) {
  const acc = { wins: 0, rounds: 0, lost: 0, kos: 0, breaks: 0, links: 0, charges: 0, cancelled: 0, n: 0 };
  let members = null;
  for (let i = 0; i < RUNS; i++) {
    // bosses are fought fresh (a shrine stands before each); field groups in streaks
    if (kind !== 'normal' || i % STREAK === 0) members = party(region, over);
    const r = await fight(region, enemies, 1000 + i * 7919 + region * 31, members);
    acc.n++;
    acc.rounds += r.rounds;
    acc.kos += r.kos;
    acc.breaks += r.stats.breaks;
    acc.links += r.stats.links;
    acc.charges += r.stats.charges;
    acc.cancelled += r.stats.cancelled;
    if (r.result === 'win') {
      acc.wins++;
      acc.lost += r.lost;
    }
  }
  const t = TARGETS[kind];
  const win = acc.wins / acc.n, rounds = acc.rounds / acc.n, lost = acc.wins ? acc.lost / acc.wins : 1;
  const bad = [];
  if (win < t.win) bad.push('win');
  if (rounds < t.rounds[0] || rounds > t.rounds[1]) bad.push('rounds');
  if (lost < t.lost[0] || lost > t.lost[1]) bad.push('hp');
  rows.push({ label, region, kind, win, rounds, lost, kos: acc.kos / acc.n, breaks: acc.breaks / acc.n, links: acc.links / acc.n, charges: acc.charges / acc.n, cancelled: acc.cancelled / acc.n, bad });
}

const regions = ONLY ? [Number(ONLY)] : [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14];
for (const r of regions) {
  const table = REGION_ENCOUNTER[r] ?? 'meadow';
  const groups = new Map();
  for (const key of [table, `${table}_night`, `${table}_${WEATHER}`]) for (const g of ENCOUNTERS[key] ?? []) groups.set(g.join('+'), g);
  for (const g of groups.values()) await row(g.join(' + '), r, g, 'normal');
  for (const [id, l] of Object.entries(LAIRS)) if (l.region === r && ENEMIES[id].mini) await row(`★ ${ENEMIES[id].name}`, r, [id], 'mini', MINI[r]);
  if (r === 3) await row('⚔ Kael\'s ambush', r, ['ashcap', 'dewslime', 'ashcap'], 'story', STORY.kael);
  if (r === 4) await row('☠ Grimfang', r, ['thornwolf', 'alphawolf'], 'boss', STORY.grimfang);
  if (r === 6) await row('☠ Morcant', r, ['warden'], 'boss', STORY.morcant);
  if (r === 14) await row('☠ The Hollow Season', r, ['hollowseason'], 'boss');
}

const pct = (v) => `${Math.round(v * 100)}%`.padStart(5);
const num = (v, d = 1) => v.toFixed(d).padStart(5);
let region = 0;
console.log(`\nbattle-sim: ${RUNS} runs per row (streaks of ${STREAK}) · weather ${WEATHER}${NIGHT ? ' · night' : ''} · crests ${CRESTS_ON ? 'on' : 'off'}`);
console.log(`${'group'.padEnd(44)}  win  rnds  hp-  KOs  brk  lnk  chg(cx)`);
for (const r of rows) {
  if (r.region !== region) {
    region = r.region;
    const p = PROGRESS[region];
    console.log(`— region ${region} · party Lv ${p.level} × ${p.party.length}${CRESTS_ON && p.crestJp ? ` · crests ${p.crestJp} JP` : ''}`);
  }
  const flag = r.bad.length ? `  ◀ ${r.bad.join(', ')}` : '';
  console.log(`${r.label.slice(0, 44).padEnd(44)} ${pct(r.win)} ${num(r.rounds)} ${pct(r.lost)} ${num(r.kos)} ${num(r.breaks)} ${num(r.links)} ${num(r.charges)}(${r.cancelled.toFixed(1)})${flag}`);
}
const off = rows.filter((r) => r.bad.length);
console.log('\nper region (field groups): mean rounds · mean HP lost · lowest win');
for (const reg of regions) {
  const n = rows.filter((r) => r.region === reg && r.kind === 'normal');
  if (!n.length) continue;
  const m = (k) => n.reduce((s, r) => s + r[k], 0) / n.length;
  console.log(`  region ${reg}: ${m('rounds').toFixed(2)} rounds · ${Math.round(m('lost') * 100)}% HP · win ≥ ${Math.round(Math.min(...n.map((r) => r.win)) * 100)}%`);
}
console.log(`\n${rows.length} rows, ${off.length} outside their target range (normal: win ≥ 90%, ≤ 5.5 rounds, ≤ 40% HP; mini-boss: win ≥ 80%, 5-14 rounds; boss: win ≥ 75%, 5-16 rounds; story: win ≥ 97%, ≤ 8 rounds)`);
if (CHECK && (off.length || failures)) process.exit(1);
if (failures) process.exit(1);
