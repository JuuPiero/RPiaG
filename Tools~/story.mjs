// Compiles and checks the story data of Cloudvale (Assets/Game/Story).
//
//   node Tools~/story.mjs           compile Story.ink → Story.ink.json (+ .meta files), then check everything
//   node Tools~/story.mjs --check   check only (exit code 1 on any error) — the story test
//
// Checks: ink compile errors / warnings, EXTERNAL calls (unknown flags / items / quests / heroes, step numbers),
// stage commands ("> name args :: text") against Scripts/StorySpec.ts, speakers, knots the game calls
// (npc_<id> of every Npc in the scene, trigger_<id> of every EventTrigger, intro, found, ending), Quests.json /
// Cast.json / World.json references, a simulated run of every entry knot in several game states (every choice
// taken) that must finish without ink runtime errors, and "English only": no file the player can see text from
// (story, data, scripts, UI, scenes) may contain Vietnamese letters.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const game = path.join(root, 'Assets/Game');
const storyDir = path.join(game, 'Story');
const checkOnly = process.argv.includes('--check');
const require = createRequire(import.meta.url);

const { Compiler, CompilerOptions } = await import(pathToFileURL(path.join(root, 'node_modules/inkjs/dist/ink-full.mjs')).href);
const { Story } = await import(pathToFileURL(path.join(root, 'node_modules/inkjs/dist/ink.mjs')).href);

// ---- TypeScript modules without engine imports (Data.ts, StorySpec.ts) through esbuild
function findEsbuild() {
  for (const p of [path.join(root, 'node_modules/esbuild'), path.resolve(root, '../PiaEngine/node_modules/esbuild')]) if (fs.existsSync(p)) return require(p);
  throw new Error('esbuild not found (install it or keep ../PiaEngine next to this project)');
}
const esbuild = findEsbuild();
const tmp = process.env.RPG_TMP ?? path.join(process.env.TEMP ?? root, 'cloudvale-story');
fs.mkdirSync(tmp, { recursive: true });
async function importTs(rel) {
  const out = path.join(tmp, path.basename(rel).replace(/\.ts$/, '.mjs'));
  esbuild.buildSync({ entryPoints: [path.join(game, rel)], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
  return import(pathToFileURL(out).href + `?t=${Date.now()}`);
}
const Data = await importTs('Scripts/Data.ts');
const Spec = await importTs('Scripts/StorySpec.ts');

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(game, rel), 'utf8').replace(/^\uFEFF/, ''));
const guidOf = (rel) => crypto.createHash('md5').update(`cloudvale:${rel}`).digest('hex');
const ensureMeta = (rel) => {
  const file = path.join(game, rel) + '.meta';
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify({ guid: guidOf(rel), importer: {} }, null, 2) + '\n');
};

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

// ---- compile
const inkFiles = fs.readdirSync(storyDir).filter((f) => f.endsWith('.ink'));
const fileHandler = {
  ResolveInkFilename: (name) => path.join(storyDir, name),
  LoadInkFileContents: (full) => fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, ''),
};
const compiler = new Compiler(fileHandler.LoadInkFileContents(path.join(storyDir, 'Story.ink')), new CompilerOptions('Story.ink', [], false, null, fileHandler));
let json = null;
try {
  json = compiler.Compile().ToJson();
} catch {
  /* reported below */
}
for (const e of compiler.errors) err(`ink: ${e}`);
for (const w of compiler.warnings) warn(`ink: ${w}`);
if (!json) {
  report();
  process.exit(1);
}
if (!checkOnly) {
  fs.writeFileSync(path.join(storyDir, 'Story.ink.json'), json);
  for (const f of ['Story.ink.json', 'Quests.json', 'Cast.json', 'World.json', 'Achievements.json', ...inkFiles]) if (fs.existsSync(path.join(storyDir, f))) ensureMeta(`Story/${f}`);
}

// ---- data
const quests = readJson('Story/Quests.json');
const cast = readJson('Story/Cast.json');
const world = readJson('Story/World.json');
const places = readJson('Data/Places.json');
const scene = readJson('Scenes/Cloudvale.scene.json');
const sceneComps = (type) => scene.objects.flatMap((o) => o.components.filter((c) => c.type === type).map((c) => c.data));
const npcIds = sceneComps('Npc').map((d) => d.npcId);
const triggerIds = sceneComps('EventTrigger').map((d) => d.eventId);
const loreKnots = sceneComps('Lore').map((d) => d.knot);
const gateFlags = sceneComps('Gate').map((d) => d.flag);
const sheetIds = new Set(fs.readdirSync(path.join(game, 'Art/Characters')).concat(fs.readdirSync(path.join(game, 'Art/Monsters'))).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)));

const known = {
  // a key ending in '*' declares a family of flags ("sight_*")
  flag: (v) => v in quests.flags || Object.keys(quests.flags).some((k) => k.endsWith('*') && v.startsWith(k.slice(0, -1))),
  item: (v) => v in Data.ITEMS,
  quest: (v) => v in quests.quests,
  hero: (v) => v in Data.HEROES,
  skill: (v) => v in Data.SKILLS,
  speaker: (v) => v in cast.speakers,
  enemy: (v) => v in Data.ENEMIES,
  place: (v) => v in places.places || v in (places.areaPlaces ?? {}),
  npc: (v) => npcIds.includes(v),
};
const tags = new Set();
const knownArg = (kind, v) => {
  switch (kind) {
    case 'target': {
      if (v === 'player') return true;
      const [k, id] = v.split(':');
      if (k === 'hero') return known.hero(id);
      if (k === 'npc') return known.npc(id);
      if (k === 'place') return known.place(id);
      if (k === 'actor') return true; // checked against spawned tags in the simulation
      return false;
    }
    case 'tag': return /^[a-z][a-z0-9_]*$/.test(v);
    case 'tagOrAll': return v === '*' || /^[a-z][a-z0-9_]*$/.test(v);
    case 'sheet': return sheetIds.has(v);
    case 'enemies': return v.split(',').every(known.enemy);
    case 'hero': return known.hero(v);
    case 'shop': return v in Data.SHOPS;
    case 'place': return known.place(v);
    case 'shot': return v in Spec.SHOTS;
    case 'facing': return Spec.FACINGS.includes(v);
    case 'pose': return Spec.POSES.includes(v);
    case 'sfx': return Spec.SFX.includes(v);
    case 'music': return Spec.MUSIC.includes(v);
    case 'fx': return Spec.FX_KINDS.includes(v);
    case 'region': return v in world.regions;
    case 'onoff': return v === 'on' || v === 'off';
  }
  return false;
};

// ---- the ink sources, line by line
const texts = new Map(); // translation key → where
const addText = (text, where) => {
  const k = Spec.translationKey(text.replace(/\{[^}]*\}/g, '0')).key;
  if (!texts.has(k)) texts.set(k, where);
};
const externalsDeclared = new Set();
const weatherStates = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(game, 'Data/Weather.json'), 'utf8').replace(/^\uFEFF/, '')).states));
for (const f of inkFiles) {
  const lines = fs.readFileSync(path.join(storyDir, f), 'utf8').split(/\r?\n/);
  lines.forEach((raw, i) => {
    const at = `${f}:${i + 1}`;
    const line = raw.replace(/\/\/.*$/, '').trim();
    if (!line) return;
    const ext = /^EXTERNAL\s+(\w+)\s*\(/.exec(line);
    if (ext) {
      externalsDeclared.add(ext[1]);
      if (!Spec.EXTERNALS[ext[1]]) err(`${at}: EXTERNAL ${ext[1]} is not implemented by StoryRunner (StorySpec EXTERNALS)`);
      return;
    }
    // weather() compared with a literal: must be a state of Data/Weather.json
    for (const m of line.matchAll(/weather\(\)\s*[!=]=\s*"([^"]*)"/g)) if (!weatherStates.has(m[1])) err(`${at}: unknown weather "${m[1]}" (Data/Weather.json states)`);
    // EXTERNAL calls with literal arguments
    for (const m of line.matchAll(/\b([a-z_]+)\(([^()]*)\)/g)) {
      const spec = Spec.EXTERNALS[m[1]];
      if (!spec) continue;
      const args = m[2].split(',').map((s) => s.trim()).filter(Boolean);
      if (args.length !== spec[0].length) err(`${at}: ${m[1]}() takes ${spec[0].length} arguments`);
      args.forEach((a, j) => {
        const kind = spec[0][j];
        const lit = /^"(.*)"$/.exec(a);
        if (kind === 'num' || !lit) return;
        if (known[kind] && !known[kind](lit[1])) err(`${at}: unknown ${kind} "${lit[1]}" in ${m[1]}()`);
      });
      if (m[1] === 'set_step') {
        const q = /^"(.*)"$/.exec(args[0] ?? '')?.[1];
        const n = Number(args[1]);
        if (q && quests.quests[q] && !(n >= 0 && n < quests.quests[q].steps.length)) err(`${at}: quest "${q}" has no step ${args[1]}`);
      }
    }
    if (/^(INCLUDE|===|=|~|->|-\s*->|\{|\}|VAR|CONST)/.test(line) || /^-\s*(\(|$)/.test(line)) {
      // conditions with text after ':' on the same line (`{cond: text}`) are rare; only `- cond:` headers here
      return;
    }
    let body = line;
    const choice = /^[*+]+\s*(\{[^}]*\}\s*)*\[([^\]]*)\]/.exec(body);
    if (choice) {
      addText(choice[2], at);
      return;
    }
    if (/^-\s+[^>]/.test(body) && /:\s*$/.test(body)) return; // "- cond:" branch header
    body = body.replace(/^-\s+/, '');
    const parsed = Spec.parseLine(body.replace(/\{[^}]*\}/g, '0'));
    if (!parsed) return;
    if (parsed.kind === 'command') {
      for (const e of Spec.checkCommand(parsed.cmd, knownArg)) err(`${at}: ${e}`);
      if (parsed.cmd.text) addText(parsed.cmd.text, at);
      return;
    }
    if (parsed.kind === 'say') {
      if (!known.speaker(parsed.speaker)) err(`${at}: unknown speaker '${parsed.speaker}'`);
      addText(body.slice(body.indexOf(':') + 1).trim(), at);
      return;
    }
    addText(body, at);
  });
}
for (const name of Object.keys(Spec.EXTERNALS)) if (!externalsDeclared.has(name)) warn(`EXTERNAL ${name} is implemented but not declared in the ink`);

// ---- knots the game calls
const story = new Story(json);
const knots = new Set([...story.mainContentContainer.namedContent.keys()]);
for (const k of ['intro', 'found', 'ending', 'crest_found', 'lair', 'campfire', 'festival_lantern', 'festival_wish']) if (!knots.has(k)) err(`missing knot '${k}'`);
for (const id of npcIds) if (!knots.has(`npc_${id}`)) err(`Npc '${id}' of the scene has no knot npc_${id}`);
for (const id of triggerIds) if (!knots.has(`trigger_${id}`)) err(`EventTrigger '${id}' of the scene has no knot trigger_${id}`);
for (const k of loreKnots) if (!knots.has(k)) err(`Lore of the scene reads knot '${k}', which does not exist`);
for (const k of ['puzzle_braziers', 'puzzle_mirrors']) if (!knots.has(k)) err(`missing knot '${k}'`);
for (const k of knots) {
  if (k.startsWith('npc_') && !npcIds.includes(k.slice(4))) warn(`knot ${k}: no Npc '${k.slice(4)}' in the scene`);
  if (k.startsWith('trigger_') && !triggerIds.includes(k.slice(8))) warn(`knot ${k}: no EventTrigger '${k.slice(8)}' in the scene`);
  // Lantern Sight scenes (GameManager SIGHT_VERBS) and festival talks
  const sight = /^sight_(.+)_([a-z]+)$/.exec(k);
  if (k.startsWith('sight_') && (!sight || !npcIds.includes(sight[1]) || !['ask', 'mend', 'barter', 'read'].includes(sight[2]))) err(`knot ${k}: expected sight_<npc of the scene>_<ask|mend|barter|read>`);
  if (k.startsWith('fest_') && !npcIds.includes(k.slice(5))) err(`knot ${k}: no Npc '${k.slice(5)}' in the scene`);
}
for (const f of gateFlags) if (f && !known.flag(f)) err(`Gate flag '${f}' of the scene is not declared in Quests.json flags`);

// ---- ink conditions that a "collect" objective makes unreachable: once the items are in the bag the quest moves on
// to the next step by itself (QuestBook.refresh), so `step("q") == N && count("item")` for step N collecting that
// item is true for a moment at most (Sister Maribel never took the Tidebloom)
for (const f of inkFiles) {
  fs.readFileSync(path.join(storyDir, f), 'utf8').split(/\r?\n/).forEach((raw, i) => {
    for (const m of raw.matchAll(/step\("(\w+)"\)\s*==\s*(\d+)\s*&&\s*count\("(\w+)"\)/g)) {
      const o = quests.quests[m[1]]?.steps[Number(m[2])]?.objective;
      if (o?.collect === m[3]) err(`${f}:${i + 1}: step("${m[1]}") == ${m[2]} && count("${m[3]}") — that step collects ${m[3]}, so the quest is already on step ${Number(m[2]) + 1} when it is true (use >= ${m[2]})`);
    }
  });
}

// ---- Quests.json / Cast.json / World.json
for (const [id, q] of Object.entries(quests.quests)) {
  addText(q.title, `quest ${id}`);
  if (q.doneText) addText(q.doneText, `quest ${id}`);
  if (q.giver && !known.speaker(q.giver)) err(`quest ${id}: unknown giver '${q.giver}'`);
  if (q.requires && (!known.quest(q.requires.quest) || q.requires.step >= quests.quests[q.requires.quest].steps.length)) err(`quest ${id}: bad requires`);
  if (!q.steps.length) err(`quest ${id}: no steps`);
  q.steps.forEach((s, i) => {
    addText(s.text, `quest ${id} step ${i}`);
    const o = s.objective;
    if (!o) return;
    if (o.collect && !known.item(o.collect)) err(`quest ${id} step ${i}: unknown item '${o.collect}'`);
    if (o.defeat && !known.enemy(o.defeat)) err(`quest ${id} step ${i}: unknown enemy '${o.defeat}'`);
    if (!(o.count > 0) || (!o.collect && !o.defeat)) err(`quest ${id} step ${i}: bad objective`);
    if (i === q.steps.length - 1) err(`quest ${id}: the last step can't have an objective (nothing to advance to)`);
  });
  for (const item of Object.keys(q.rewards?.items ?? {})) if (!known.item(item)) err(`quest ${id}: unknown reward item '${item}'`);
}
const checkCond = (c, where) => {
  const p = Spec.parseCond(c);
  if (!p) return err(`${where}: bad condition '${c}'`);
  const ok = { member: known.hero, flag: known.flag, step: known.quest, done: known.quest, stat: (v) => Spec.STATS.includes(v) }[p.kind](p.id);
  if (p.kind === 'stat' && !p.op) err(`${where}: stat condition '${c}' needs a comparison (stat:x>=n)`);
  if (!ok) err(`${where}: unknown ${p.kind} '${p.id}'`);
};
for (const [id, s] of Object.entries(cast.speakers)) {
  addText(s.name, `speaker ${id}`);
  if (s.portrait && !sheetIds.has(s.portrait)) err(`speaker ${id}: no portrait art '${s.portrait}'`);
}
// Achievements.json: ids, English texts, conditions
{
  const ach = readJson('Story/Achievements.json');
  const ids = new Set();
  for (const a of ach.achievements) {
    if (ids.has(a.id)) err(`achievement '${a.id}' twice`);
    ids.add(a.id);
    addText(a.name, `achievement ${a.id}`);
    addText(a.desc, `achievement ${a.id}`);
    if (!a.icon || !a.when?.length) err(`achievement ${a.id}: needs an icon and conditions`);
    for (const c of a.when ?? []) checkCond(c, `achievement ${a.id}`);
  }
}
for (const [id, n] of Object.entries(cast.npcs)) {
  if (!npcIds.includes(id)) err(`Cast.json npcs: no Npc '${id}' in the scene`);
  if (n.hideWhen) checkCond(n.hideWhen, `Cast.json npc ${id}`);
}
addText(world.valley, 'World.json valley');
for (const [r, reg] of Object.entries(world.regions)) {
  addText(reg.name, `region ${r}`);
  addText(reg.kind, `region ${r}`);
}
for (const b of world.blockers) {
  if (!known.place(b.place)) err(`World.json blocker ${b.id}: unknown place '${b.place}'`);
  checkCond(b.while, `World.json blocker ${b.id}`);
}
for (const c of world.credits) for (const t of [c.title, c.heading, c.text]) if (t) addText(t, 'credits');

// ---- simulated runs (mock game state) of every entry knot
const runtimeTexts = new Set();
function makeState(level) {
  const st = { flags: {}, items: { ricecake: 4 }, gold: 120, party: ['alden'], quests: { main: { step: 0, done: false, n: 0 } } };
  // the clock and the weather vary with the level, so night / rain branches run too
  st.night = level % 2 === 1;
  st.hour = st.night ? 22 : 10;
  st.weather = ['clear', 'storm', 'rain', 'snow'][level] ?? 'clear';
  st.season = ['autumn', 'winter', 'spring', 'summer'][level];
  st.festival = level === 2;
  st.fish = [{}, { minnow: 1, perch: 2, trout: 1 }, { minnow: 3, perch: 1, trout: 1, pike: 1, eel: 1, carp: 1 }, Object.fromEntries(Object.keys(Data.FISH).filter((f) => f !== 'oldboot').map((f) => [f, 1]))][level];
  st.meal = level === 1 ? 'troutpie' : '';
  if (level >= 1) Object.assign(st.quests.main, { step: 2 }), st.party.push('mira');
  if (level >= 2) {
    st.quests.main.step = 4;
    st.party.push('kael', 'vivienne');
    for (const id of Object.keys(quests.quests)) if (id !== 'main') st.quests[id] = { step: 1, done: false, n: 9 };
    Object.assign(st.items, { moss: 3, hairpin: 1, firefly: 1 });
  }
  if (level >= 3) {
    st.quests.main.step = 6;
    for (const id of Object.keys(quests.quests)) st.quests[id].done = true;
    st.flags.seal_broken = 1;
    st.flags.ending = 1;
    st.gold = 5;
  }
  return st;
}
function bind(s, st, where) {
  const q = (id) => st.quests[id];
  const impl = {
    flag: (n) => st.flags[n] ?? 0,
    count: (i) => st.items[i] ?? 0,
    gold: () => st.gold,
    member: (h) => st.party.includes(h),
    step: (id) => (q(id) ? q(id).step : -1),
    done: (id) => !!q(id)?.done,
    progress: (id) => q(id)?.n ?? 0,
    hour: () => st.hour ?? 12,
    is_night: () => !!st.night,
    weather: () => st.weather ?? 'clear',
    season: () => st.season ?? 'autumn',
    day: () => st.day ?? 3,
    year: () => 1,
    festival: () => !!st.festival,
    caught: (i) => st.fish?.[i] ?? 0,
    fish_kinds: () => Object.keys(st.fish ?? {}).length,
    meal: () => st.meal ?? '',
    set_flag: (n, v) => void (st.flags[n] = v),
    give: (i, n) => void (st.items[i] = (st.items[i] ?? 0) + n),
    give_quiet: (i, n) => void (st.items[i] = (st.items[i] ?? 0) + n),
    take: (i, n) => void (st.items[i] = (st.items[i] ?? 0) - n),
    give_gold: (n) => void (st.gold += n),
    take_gold: (n) => void (st.gold -= n),
    heal_all: () => {},
    start_quest: (id) => void (st.quests[id] ??= { step: 0, done: false, n: 0 }),
    set_step: (id, n) => {
      st.quests[id] ??= { step: 0, done: false, n: 0 };
      st.quests[id].step = Math.max(st.quests[id].step, n);
    },
    finish_quest: (id) => {
      st.quests[id] ??= { step: 0, done: false, n: 0 };
      st.quests[id].done = true;
    },
    learn: (h, skill) => {
      if (!Data.SKILLS[skill]) err(`${where}: learn: unknown skill '${skill}'`);
    },
    ng_plus: () => st.ngPlus ?? 0,
  };
  for (const [name, [, safe]] of Object.entries(Spec.EXTERNALS)) s.BindExternalFunction(name, impl[name], safe);
  s.onError = (m) => err(`${where}: ink runtime: ${m}`);
}
function simulate(entry, args, level, choicePath) {
  const st = makeState(level);
  const s = new Story(json);
  const where = `${entry}${args.length ? `(${args})` : ''} [state ${level}, choices ${choicePath.join('') || '-'}]`;
  bind(s, st, where);
  s.ChoosePathString(entry, true, args);
  const spawned = new Set();
  let steps = 0;
  const branches = [];
  let depth = 0;
  for (;;) {
    while (s.canContinue) {
      if (++steps > 2000) return err(`${where}: does not end (loop?)`);
      const text = s.Continue();
      const p = Spec.parseLine(text);
      if (!p) continue;
      if (p.kind === 'command') {
        for (const e of Spec.checkCommand(p.cmd, knownArg)) err(`${where}: ${e}`);
        if (p.cmd.name === 'spawn') spawned.add(p.cmd.args[0]);
        if (p.cmd.name === 'despawn') p.cmd.args[0] === '*' ? spawned.clear() : spawned.delete(p.cmd.args[0]);
        for (const a of p.cmd.args) if (a.startsWith('actor:') && !spawned.has(a.slice(6))) err(`${where}: '${a}' was not spawned`);
        if (p.cmd.text) runtimeTexts.add(Spec.translationKey(p.cmd.text).key);
      } else {
        if (p.kind === 'say' && !known.speaker(p.speaker)) err(`${where}: unknown speaker '${p.speaker}'`);
        runtimeTexts.add(Spec.translationKey(p.text).key);
      }
    }
    const choices = s.currentChoices;
    if (!choices.length) break;
    for (const c of choices) runtimeTexts.add(Spec.translationKey(c.text).key);
    // follow the given path, then always the last choice (usually "Goodbye")
    const pick = depth < choicePath.length ? choicePath[depth] : choices.length - 1;
    if (depth === choicePath.length && depth < 3) branches.push(choices.length);
    if (pick >= choices.length) return;
    s.ChooseChoiceIndex(pick);
    depth++;
  }
  return branches;
}
const entries = [['intro', []], ['ending', []], ...[...knots].filter((k) => /^(npc|trigger|sight|fest|lore|puzzle)_/.test(k) || ['campfire', 'festival_lantern', 'festival_wish'].includes(k)).map((k) => [k, []]), ...Object.keys(Data.ITEMS).map((i) => ['found', [i]])];
for (const [entry, args] of entries)
  for (let level = 0; level <= 3; level++) {
    const queue = [[]];
    let runs = 0;
    while (queue.length && runs++ < 40) {
      const pathTaken = queue.shift();
      const n = simulate(entry, args, level, pathTaken);
      if (Array.isArray(n) && n.length && pathTaken.length < 3) for (let i = 0; i < n[0]; i++) queue.push([...pathTaken, i]);
    }
  }

// ---- English only: every text the player can see (story, data, scripts, UI markup, scenes, prefabs)
const VIETNAMESE = /[ăâđêôơưĂÂĐÊÔƠƯ\u0300-\u0323àáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/;
const playerFiles = [];
const walkFiles = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p);
    else if (/\.(ts|json|ink|html|css)$/.test(e.name)) playerFiles.push(p);
  }
};
walkFiles(game);
for (const k of runtimeTexts) if (VIETNAMESE.test(k)) err(`not English: runtime text "${k}"`);
for (const p of playerFiles) {
  fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (VIETNAMESE.test(line)) err(`not English: ${path.relative(root, p)}:${i + 1}: ${line.trim().slice(0, 100)}`);
  });
}

report();
process.exit(errors.length ? 1 : 0);

function report() {
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const e of errors) console.log(`ERROR: ${e}`);
  console.log(`story: ${inkFiles.length} ink files, ${texts.size} texts, ${errors.length} errors, ${warnings.length} warnings${checkOnly ? '' : ' — wrote Story.ink.json'}`);
}
