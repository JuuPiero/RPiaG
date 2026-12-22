// Full-game bot (roadmap 5.6): plays the web build from New Journey to the credits by the quest guide's targets,
// then (--side) every side quest from the cleared save. Run it before every release.
//
//   (build first: node ../PiaEngine/scripts/pia.mjs build . --target web)
//   node Tools~/game-bot.mjs [--side] [--side-only] [--quests a,b] [--headed]   (--quests: only those side quests)
//
// It teleports next to each target (no walking), talks / opens / fights like a player (Space = OK, r = Auto battle,
// f = battle speed; dialogue choices: each option once, shops and "Leave" last), plays the fishing timing game through
// the touch controls' virtual gamepad, buys what a "Buy …" step names, and waits for night when a person repeats
// themselves. A step fails when its target repeats without progress. The party gets a level floor on the main road
// (random battles are skipped). Exit code 1 on any failure.
//
// Needs Chrome (CHROME = its path; default: the Windows install) and puppeteer-core (this project's node_modules or
// ../PiaEngine/scripts/e2e). Screenshots / the browser profile go to RPG_TMP (default: %TEMP%/cloudvale-bot).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const web = path.join(root, 'Build/web');
if (!fs.existsSync(path.join(web, 'index.html'))) {
  console.error('Build/web/index.html not found: build the game for the web first.');
  process.exit(1);
}
async function findPuppeteer() {
  for (const p of [path.join(root, 'node_modules/puppeteer-core'), path.resolve(root, '../PiaEngine/scripts/e2e/node_modules/puppeteer-core')]) {
    if (!fs.existsSync(p)) continue;
    const entry = path.join(p, 'lib/esm/puppeteer/puppeteer-core.js');
    return (await import(pathToFileURL(entry).href)).default;
  }
  throw new Error('puppeteer-core not found (npm install it, or keep ../PiaEngine next to this project)');
}
const puppeteer = await findPuppeteer();
const tmp = process.env.RPG_TMP ?? path.join(process.env.TEMP ?? root, 'cloudvale-bot');
const OUT = path.join(tmp, 'shots') + path.sep;
fs.mkdirSync(OUT, { recursive: true });
const SIDE = process.argv.includes('--side');

// ---------------------------------------------------------------- Build/web on a free port
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const file = path.join(web, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(web) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: process.argv.includes('--headed') ? false : 'new',
  userDataDir: path.join(tmp, 'profile'),
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errors = [];
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|AudioContext/.test(m.text())) { errors.push(m.text()); console.log('[console.error]', m.text().slice(0, 300)); } });
await page.goto(url, { waitUntil: 'load', timeout: 180000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (f, ...a) => page.evaluate(f, ...a);
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const checks = [];
const check = (name, ok, extra = '') => { checks.push([name, ok]); console.log(ok ? 'PASS' : 'FAIL', name, extra); };

await sleep(12000);
// --side-only: the profile already holds a cleared save (a previous full run)
const SIDE_ONLY = process.argv.includes('--side-only');
if (!SIDE_ONLY) {
  // a clean start (the profile may hold a save of an earlier run)
  await ev(() => { void globalThis.__cloudvale.newGame(); });
  await sleep(2500);
}

/** what the game shows: mode, modal stack, the list title, the tracked quest's target */
const look = () => ev(() => {
  const g = globalThis.__cloudvale;
  const top = g.ui.top();
  const listTitle = g.ui.q('.list .list-title, .list-title')?.textContent ?? '';
  const id = g.mode === 'field' && !g.ui.busy ? g.trackedQuest() : null;
  const tg = id ? g.guideTarget() : null;
  return { mode: g.mode, busy: g.ui.busy, top: top ? top.constructor.name : '', listTitle, quest: id, step: id ? g.quests.step(id) : -1, progress: id ? g.quests.progress(id) : 0, target: tg, area: g.area, main: g.quests.step('main'), mainDone: g.quests.done('main') };
});

let battles = 0, defeats = 0, lastBattle = false;
/** one input for whatever is open (dialogue, lists, battle) */
async function handleBusy(s) {
  if (s.mode === 'battle') {
    if (!lastBattle) { battles++; lastBattle = true; }
    const help = await ev(() => globalThis.__cloudvale.ui.q('#bhelp')?.textContent ?? '');
    if (/Auto off/.test(help)) await page.keyboard.press('r');
    if (/Speed ×1/.test(help)) await page.keyboard.press('f');
    await page.keyboard.press('Space');
    await sleep(500);
    return;
  }
  lastBattle = false;
  const said = await ev(() => { const g = globalThis.__cloudvale; const d = g.ui.q('#dialog'); const t = g.ui.top(); return (d && !d.classList.contains('hidden') ? d.querySelector('.dlg-name').textContent + ': ' + d.querySelector('.dlg-text').textContent.slice(0, 90) : '') + (t?.opts?.items ? ' LIST ' + t.opts.items.map((x) => x.label).join('|') : ''); });
  if (said && recent[recent.length - 1] !== said) { recent.push(said); if (recent.length > 12) recent.shift(); }
  if (/has fallen/.test(s.listTitle)) {
    defeats++;
    log('DEFEAT', defeats);
    await shot(`defeat-${defeats}`);
  }
  if (s.top === 'ListWidget' && s.mode !== 'title' && !/has fallen/.test(s.listTitle)) {
    const info = await ev(() => { const t = globalThis.__cloudvale.ui.top(); return { title: t.opts.title ?? '', labels: t.opts.items.map((i) => i.label), off: t.opts.items.map((i) => !!i.disabled) }; });
    // a step that says "Buy <item> ...": Buy in the shop, then the item named in the step
    const want = await ev(() => { const g = globalThis.__cloudvale; const id = g.trackedQuest(); return id ? (g.quests.def(id).steps[g.quests.step(id)]?.text ?? '') : ''; });
    const buying = /^Buy /.test(want) && !bought.has(want);
    if (buying && /· Buy$/.test(info.title)) {
      const k = info.labels.findIndex((l, i) => !info.off[i] && want.includes(l));
      if (k >= 0) {
        bought.add(want);
        log('buying', info.labels[k]);
        await ev((n) => { globalThis.__cloudvale.ui.top().index = n; }, k);
        await page.keyboard.press('Space');
        await sleep(300);
        return;
      }
    }
    if (buying && info.labels[0] === 'Buy') {
      await ev(() => { globalThis.__cloudvale.ui.top().index = 0; });
      await page.keyboard.press('Space');
      await sleep(300);
      return;
    }
    // a knock on a house with several villagers inside: call for the one the quest guide points at
    if (info.title === 'Who do you call for?') {
      const name = await ev(() => { const g = globalThis.__cloudvale; const t = g.guideTarget?.(); const k = t?.key ?? ''; const m = /npc:([a-z_]+)/.exec(k); return m ? g.story.speakerName(m[1]) : ''; });
      const k = Math.max(0, info.labels.indexOf(name));
      await ev((n) => { globalThis.__cloudvale.ui.top().index = n; }, k);
      await page.keyboard.press('Space');
      await sleep(300);
      return;
    }
    // shops / the forge / the kitchen: leave them
    if (/· (Buy|Sell)|Forge|Kitchen|Cooking|Fish Log/i.test(info.title) || (info.labels[0] === 'Buy' && info.labels[1] === 'Sell')) {
      await page.keyboard.press('Escape');
      await sleep(300);
      return;
    }
    // dialogue choices: each option once (quests come through "Need a hand?"-like options), shops last, then leave
    const sig = info.labels.join('|');
    const used = chosen.get(sig) ?? new Set();
    chosen.set(sig, used);
    const ok = info.labels.map((l, i) => i).filter((i) => !info.off[i] && !used.has(i));
    const pick = (buying ? ok.find((i) => /^(Buy|Browse|Shop)/i.test(info.labels[i])) : undefined) ?? ok.find((i) => !AVOID.test(info.labels[i])) ?? (info.labels.length > 1 ? undefined : ok[0]);
    if (pick === undefined) {
      await page.keyboard.press('Escape');
      await sleep(300);
      // a choice list without a cancel: its last option (usually "Leave")
      if ((await look()).top === 'ListWidget') {
        await ev((n) => { globalThis.__cloudvale.ui.top().index = n; }, info.labels.length - 1);
        await page.keyboard.press('Space');
      }
      return;
    }
    used.add(pick);
    await ev((n) => { globalThis.__cloudvale.ui.top().index = n; }, pick);
    await page.keyboard.press('Space');
    await sleep(300);
    return;
  }
  await page.keyboard.press('Space');
  await sleep(220);
}
/** choices made per list (by its labels): reset when the field comes back */
const chosen = new Map();
/** the last dialogue lines / lists (printed when a quest gets stuck) */
const recent = [];
/** steps whose item was bought already */
const bought = new Set();
const AVOID = /^(Buy|Sell|Temper|Forge|Cook|Rest|Stay|Sleep|Never ?mind|Leave|Goodbye|Nothing|Not now|No\b|Don't|Maybe later|Browse|Shop|Fish Log)/i;
const shot = (n) => page.screenshot({ path: OUT + n + '.png' });

/** the party's level floor for the story's progress (the bot skips random battles) */
// steps 0-2 (before Kael): a new game's Lv 1 pair, so the forced battle with Kael is played at the real level;
// Grimfang (step 3) and Morcant (step 5) about one level above battle-sim's STORY parties (the bot has no crests / gear)
const FLOOR = [1, 1, 1, 6, 9, 11, 20, 20];
async function levelFloor(lv) {
  await ev((lv) => {
    const g = globalThis.__cloudvale;
    let up = false;
    for (const m of g.state.data.party) if (m.level < lv) (m.level = lv), (up = true);
    if (up) g.state.healAll();
  }, lv);
}

/**
 * Plays the fishing timing game: A (the touch controls' virtual gamepad, pressed from a rAF loop in the page) when
 * the float dips, then whenever the marker will be inside the gold zone on the next frame.
 */
const fish = () => ev(async () => {
  const g = globalThis.__cloudvale, t = g.touch;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const was = t.enabled;
  t.setEnabled(true);
  let release = false, presses = 0, seen = false;
  const end = performance.now() + 25000;
  while (performance.now() < end) {
    await raf();
    const w = g.ui.top();
    if (!w || w.constructor.name !== "TimingWidget") { if (seen || performance.now() > end - 21000) break; continue; }
    seen = true;
    if (release) { t.send('buttonSouth', 0); release = false; continue; }
    let press = w.phase === 'bite';
    if (w.phase === 'reel') {
      const p = ((w.t + 1 / 60) * w.o.speed) % 2, x = p < 1 ? p : 2 - p;
      press = Math.abs(x - w.zoneAt) <= w.o.zone * 0.3;
    }
    if (press) { t.send('buttonSouth', 1); release = true; presses++; }
  }
  if (release) t.send('buttonSouth', 0);
  t.setEnabled(was);
  return { seen, presses };
});

/** teleports next to a target and uses it */
async function act(spec, at, travel, n = 1) {
  if (travel) {
    await ev((x, z) => globalThis.__cloudvale.teleport(x - 1.2, z, 'right'), at.x, at.z);
    await sleep(900);
    await page.keyboard.press('Space');
    await sleep(500);
    await page.keyboard.press('Space');
    await sleep(2500);
    return;
  }
  const kind = spec.slice(0, spec.indexOf(':'));
  const name = spec.slice(spec.indexOf(':') + 1);
  if (kind === 'npc') {
    // in front of them; another side when someone else stands closer (villagers crowd the square at festivals)
    for (const [dx, dz, face] of [[0, 1.3, 'up'], [0, -1.3, 'down'], [1.3, 0, 'left'], [-1.3, 0, 'right'], [0, 0.7, 'up']]) {
      await ev((name, dx, dz, face) => {
        const g = globalThis.__cloudvale;
        const n = g.npcs.find((x) => x.npc.npcId === name && (x.npc.gameObject.activeSelf || x.inside));
        if (!n) return;
        const p = n.actor.transform.position;
        g.teleport(p.x + dx, p.z + dz, face);
      }, name, dx, dz, face);
      await sleep(700);
      if (await ev((name) => globalThis.__cloudvale.interactTarget?.obj?.npc?.npcId === name, name)) break;
    }
    await page.keyboard.press('Space');
  } else if (kind === 'fishing') {
    await ev((x, z) => globalThis.__cloudvale.teleport(x, z + 1.3, 'up'), at.x, at.z);
    await sleep(900);
    await page.keyboard.press('Space');
    await sleep(600);
    log('fishing', JSON.stringify(await fish()));
  } else if (kind === 'trigger' || kind === 'place') {
    await ev((x, z) => globalThis.__cloudvale.teleport(x, z, 'up'), at.x, at.z);
    await sleep(900);
  } else if (kind === 'monster') {
    // a roaming one: stand next to it, the battle starts on contact
    const roaming = await ev((x, z) => globalThis.__cloudvale.monsters.some((m) => m.actor && Math.hypot(m.actor.transform.position.x - x, m.actor.transform.position.z - z) < 0.5), at.x, at.z);
    if (roaming) {
      await ev((x, z) => globalThis.__cloudvale.teleport(x, z + 0.8, 'up'), at.x, at.z);
      await sleep(1500);
    } else {
      // the place they live: monsters appear 14–70 m from their spawn, by time of day / weather
      const [ox, oz] = [[0, 24], [24, 0], [0, -24], [-24, 0]][n % 4];
      if (n % 6 === 3) await ev(() => globalThis.__cloudvale.atmo.setHour(22));
      if (n % 6 === 0) await ev(() => globalThis.__cloudvale.atmo.setHour(10));
      await ev((x, z) => globalThis.__cloudvale.teleport(x, z, 'up'), at.x + ox, at.z + oz);
      await sleep(1500);
    }
  } else {
    // chests, shrines, lairs: stand in front, press OK
    await ev((x, z) => globalThis.__cloudvale.teleport(x, z + 1.3, 'up'), at.x, at.z);
    await sleep(800);
    await page.keyboard.press('Space');
  }
  await sleep(500);
}

/** runs until `done()` is true; fails when the same target repeats too often */
async function follow(label, done, maxMinutes = 30) {
  const seen = new Map();
  const end = Date.now() + maxMinutes * 60000;
  while (Date.now() < end) {
    const s = await look();
    if (await done(s)) return true;
    if (s.mode === 'title') return 'title';
    if (s.mode !== 'field' || s.busy) { await handleBusy(s); continue; }
    chosen.clear();
    if (!s.quest || !s.target) {
      await sleep(400);
      const again = await look();
      if (!again.target && again.mode === 'field' && !again.busy) { log(label, 'no target', JSON.stringify(again)); return false; }
      continue;
    }
    const key = s.target.key;
    // a step counts as stuck only while its progress (defeats, items) doesn't move
    const n = (seen.get(key + '#' + s.progress) ?? 0) + 1;
    seen.set(key + '#' + s.progress, n);
    if (n === 1) log(label, s.quest, s.step, key, s.area);
    if (n > (key.includes(':monster:') ? 30 : 12)) { log(label, 'STUCK at', key); await shot(`stuck-${label}`); console.log('  recent:\n   ' + recent.join('\n   ')); console.log('  inventory:', await ev(() => JSON.stringify(globalThis.__cloudvale.state.data.inventory)), 'hour', await ev(() => globalThis.__cloudvale.atmo.hour)); return false; }
    // a person who only helps at night (or by day): wait for the other half of the day, like sleeping at an inn
    if (key.includes(':npc:') && n === 4) await ev(() => globalThis.__cloudvale.atmo.setHour(22));
    if (key.includes(':npc:') && n === 8) await ev(() => globalThis.__cloudvale.atmo.setHour(10));
    if (s.quest === 'main') await levelFloor(FLOOR[Math.min(FLOOR.length - 1, s.step)]);
    const [, , ...rest] = key.split(':');
    const spec = rest.join(':').split('>')[0];
    await act(spec, s.target, key.includes('>'), n);
  }
  log(label, 'timeout', JSON.stringify(await look()));
  await shot(`timeout-${label}`);
  console.log('  battle:', await ev(() => { const u = globalThis.__cloudvale.ui; return [u.q('#bhelp')?.textContent, u.q('#battle')?.textContent?.replace(/\s+/g, ' ').slice(0, 600), u.top()?.constructor.name].join(' | '); }));
  return false;
}

// ---------------------------------------------------------------- the main story
if (!SIDE_ONLY) {
const r = await follow('main', async (s) => s.mainDone || s.mode === 'title');
await shot('after-main');
const end = await look();
check('main quest finished', end.mainDone || r === 'title', JSON.stringify(end));
// credits → save prompt → title: press OK only while a dialogue / menu waits for it (saving in the first slot) —
// a press sent during the fades lands on the title menu, whose default is Continue once a save exists
for (let i = 0; i < 400; i++) {
  const s = await look();
  if (s.mode === 'title') break;
  if (s.top) await page.keyboard.press('Space');
  await sleep(400);
}
check('back on the title after the credits', (await look()).mode === 'title');
const ach = await ev(() => { const a = globalThis.__cloudvale.achievements; return a ? { n: a.defs.length, got: a.defs.filter((d) => a.unlocked[d.id]).map((d) => d.id) } : null; });
check('achievements loaded', !!ach && ach.n >= 25, JSON.stringify(ach));
check('ending achievement unlocked', !!ach && ach.got.length > 0, ach?.got.join(','));
const saves = await ev(() => Object.keys(localStorage).filter((k) => /cloudvale\.slot\d/.test(k)).length);
check('the cleared game was saved', saves > 0, saves);
log('battles', battles, 'defeats', defeats);
check('no defeats on the main road', defeats === 0, defeats);
}

// ---------------------------------------------------------------- side quests (after the ending, from the save)
if (SIDE || SIDE_ONLY) {
  // the title selects Continue when a save exists
  log('title', JSON.stringify(await look()));
  await page.keyboard.press('Space');
  await sleep(4000);
  for (let i = 0; i < 30 && ((await look()).mode !== 'field' || (await look()).busy); i++) { await page.keyboard.press('Space'); await sleep(400); }
  log('continued', JSON.stringify(await look()));
  await shot('continued');
  await levelFloor(32);
  const quests = await ev(() => { const g = globalThis.__cloudvale; return g.quests.ids ? g.quests.ids() : Object.keys(g.quests.defs ?? {}); });
  log('quests', quests.join(','));
  const onlyArg = process.argv.indexOf('--quests');
  const only = onlyArg > 0 ? process.argv[onlyArg + 1].split(',') : null;
  for (const id of quests) {
    if (only && !only.includes(id)) continue;
    if (id === 'main') continue;
    const st = await ev((id) => { const g = globalThis.__cloudvale; return { step: g.quests.step(id), done: g.quests.done(id), giver: g.quests.def(id).giver }; }, id);
    if (st.done) { check(`side ${id}`, true, 'already done'); continue; }
    if (st.step < 0) {
      // talk to the giver (first choice = accept)
      for (let k = 0; k < 3 && (await ev((id) => globalThis.__cloudvale.quests.step(id), id)) < 0; k++) {
        chosen.clear();
        // other areas through their travel points (arrival events start some quests)
        for (let hop = 0; hop < 4; hop++) {
          const way = await ev((name) => { const g = globalThis.__cloudvale; const n = g.npcs.find((x) => x.npc.npcId === name); if (!n) return null; const p = n.actor.transform.position; return g.wayTo(p.x, p.z, 'giver'); }, st.giver);
          if (!way || !way.key.includes('>')) break;
          await act('', way, true);
          for (let i = 0; i < 60 && ((await look()).mode !== 'field' || (await look()).busy); i++) await handleBusy(await look());
        }
        if (k === 1) await ev(() => globalThis.__cloudvale.atmo.setHour(22));
        if (k === 2) await ev(() => globalThis.__cloudvale.atmo.setHour(10));
        await act(`npc:${st.giver}`, null, false);
        for (let i = 0; i < 60 && ((await look()).mode !== 'field' || (await look()).busy); i++) await handleBusy(await look());
      }
    }
    const started = (await ev((id) => globalThis.__cloudvale.quests.step(id), id)) >= 0;
    if (!started) { await shot(`nostart-${id}`); check(`side ${id}`, false, `not started by ${st.giver} ${JSON.stringify(await look())}`); continue; }
    await ev((id) => { globalThis.__cloudvale.state.data.tracked = id; }, id);
    // (the Hollow Season's battle alone can take ten minutes)
    const ok = await follow(id, (s) => ev((id) => globalThis.__cloudvale.quests.done(id), id), 20);
    check(`side ${id}`, ok === true);
  }
}

await shot('end');
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${checks.filter((c) => c[1]).length}/${checks.length} passed in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
await browser.close();
server.close();
process.exit(checks.every((c) => c[1]) ? 0 : 1);
