// Tests of the clock and the weather (Assets/Game/Scripts/Sky.ts) against the real data files
// (Assets/Game/Data/Clock.json, Weather.json).
//
//   node Tools~/sky-test.mjs        exit code 1 on any failure
//
// Checks:
// - the clock wraps, its text and night range, and that its light has no jumps;
// - the data: keys sorted, every weather table names real states;
// - weather blends: they reach their target and keep values between the two states;
// - rolls replay the same from the same seed, and a save → restore round trip resumes identically.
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
const out = path.join(tmp, 'Sky.mjs');
findEsbuild().buildSync({ entryPoints: [path.join(game, 'Scripts/Sky.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const Sky = await import(pathToFileURL(out).href + `?t=${Date.now()}`);
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(game, rel), 'utf8').replace(/^\uFEFF/, ''));
const clock = readJson('Data/Clock.json');
const weather = readJson('Data/Weather.json');

let failures = 0, checks = 0;
const ok = (cond, msg) => {
  checks++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${msg}`);
  }
};
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

// ---- clock
ok(near(Sky.wrapHour(25.5), 1.5), 'wrapHour(25.5) = 1.5');
ok(near(Sky.wrapHour(-0.5), 23.5), 'wrapHour(-0.5) = 23.5');
ok(near(Sky.wrapHour(48), 0), 'wrapHour(48) = 0');
ok(Sky.formatClock(0) === '12:00 AM', `formatClock(0) = ${Sky.formatClock(0)}`);
ok(Sky.formatClock(12) === '12:00 PM', `formatClock(12) = ${Sky.formatClock(12)}`);
ok(Sky.formatClock(6 + 5 / 60) === '6:05 AM', `formatClock(6:05) = ${Sky.formatClock(6 + 5 / 60)}`);
ok(Sky.formatClock(23.999999) === '11:59 PM', `formatClock(23.999999) = ${Sky.formatClock(23.999999)}`);
ok(Sky.formatClock(24 + 13.5) === '1:30 PM', `formatClock(37.5) = ${Sky.formatClock(37.5)}`);
ok(Sky.isNight(clock, 23) && Sky.isNight(clock, 2) && Sky.isNight(clock, clock.nightFrom), 'night across midnight');
ok(!Sky.isNight(clock, 12) && !Sky.isNight(clock, clock.nightTo), 'day at noon and at nightTo');
ok(Sky.isNight(clock, 24 + 1), 'isNight wraps');
ok(near(Sky.hoursUntil(22, clock.wakeHour), 24 - 22 + clock.wakeHour), 'hoursUntil across midnight');
ok(near(Sky.hoursUntil(5, 7), 2) && near(Sky.hoursUntil(7, 7), 24), 'hoursUntil forward, 24 for the same hour');

// keys sorted, inside the day
for (let i = 1; i < clock.keys.length; i++) ok(clock.keys[i].hour > clock.keys[i - 1].hour, `Clock.json keys sorted at ${i}`);
ok(clock.keys[0].hour >= 0 && clock.keys.at(-1).hour < 24, 'Clock.json keys inside [0, 24)');

// the light is continuous: no jump between neighbouring minutes, including midnight
const fields = ['sunIntensity', 'ambient', 'exposure', 'temperature', 'lamps'];
let worst = 0, worstAt = 0;
for (let m = 0; m <= 24 * 60; m++) {
  const a = Sky.sampleClock(clock, (m - 1) / 60), b = Sky.sampleClock(clock, m / 60);
  for (const f of fields) {
    const range = Math.max(...clock.keys.map((k) => k[f])) - Math.min(...clock.keys.map((k) => k[f])) || 1;
    const d = Math.abs(a[f] - b[f]) / range;
    if (d > worst) (worst = d), (worstAt = m / 60);
  }
}
ok(worst < 0.05, `sampleClock has a jump of ${(worst * 100).toFixed(1)} % at ${Sky.formatClock(worstAt)}`);
ok(near(Sky.sampleClock(clock, 0).ambient, Sky.sampleClock(clock, 24).ambient), 'sampleClock(0) = sampleClock(24)');
for (const k of clock.keys) ok(near(Sky.sampleClock(clock, k.hour).sunIntensity, k.sunIntensity, 1e-6), `sampleClock hits key ${k.hour}`);

// sun / moon above the horizon all day
for (let h = 0; h < 24; h += 0.25) {
  const d = Sky.lightDirection(clock, h);
  if (!(d.y > 0.1 && near(Math.hypot(d.x, d.y, d.z), 1, 1e-6))) {
    ok(false, `lightDirection(${h}) = ${JSON.stringify(d)}`);
    break;
  }
}
ok(Sky.lightDirection(clock, 12).moon === false && Sky.lightDirection(clock, 0).moon === true, 'sun at noon, moon at midnight');

// ---- weather data
const states = Object.keys(weather.states);
for (const [r, reg] of Object.entries(weather.regions)) {
  for (const [s, w] of reg.table) ok(states.includes(s) && w > 0, `Weather.json region ${r}: state "${s}" weight ${w}`);
  ok(reg.hold[0] > 0 && reg.hold[1] >= reg.hold[0], `Weather.json region ${r}: hold ${reg.hold}`);
}
ok(!!weather.regions.default, 'Weather.json has a default region');
for (const [id, s] of Object.entries(weather.states)) {
  ok(typeof s.label === 'string' && s.label.length > 0, `state ${id} has a label`);
  for (const [t, v] of Object.entries(s.damage ?? {})) ok(['sword', 'bow', 'staff', 'book', 'fire', 'ice', 'light', 'wind'].includes(t) && v > 0, `state ${id}: damage ${t} ${v}`);
}

// ---- blends
{
  const sim = new Sky.WeatherSim(weather);
  sim.set('clear', true);
  sim.hold = 99;
  sim.set('storm');
  ok(sim.t === 0 && sim.from === 'clear' && sim.to === 'storm', 'set starts a blend');
  let prevRain = -1, monotonic = true;
  for (let i = 0; i < 200; i++) {
    sim.step(weather.blendSeconds / 100, 0, 1);
    const m = sim.mix();
    if (m.rain < prevRain - 1e-9) monotonic = false;
    prevRain = m.rain;
    if (m.rain < 0 || m.rain > weather.states.storm.rain || m.clouds < 0 || m.clouds > 1) ok(false, `blend out of range at ${i}`);
  }
  ok(monotonic, 'rain grows steadily during clear → storm');
  ok(sim.t === 1, `blend reaches 1 (t = ${sim.t})`);
  const m = sim.mix();
  ok(near(m.rain, weather.states.storm.rain) && m.label === weather.states.storm.label, 'blend ends on the target state');
  ok(sim.current === 'storm', 'current = target');
  // a change during a blend starts from the nearer state
  sim.set('mist');
  sim.step(weather.blendSeconds * 0.3, 0, 1);
  sim.set('clear');
  ok(sim.from === 'storm' && sim.to === 'clear', `re-target during a blend (from ${sim.from})`);
  // unknown states are ignored
  sim.set('volcano');
  ok(sim.to === 'clear', 'unknown state ignored');
}

// ---- rolls: weighted, deterministic, the hold runs on game hours
{
  const run = (seed) => {
    const sim = new Sky.WeatherSim(weather, { seed });
    const seq = [];
    for (let i = 0; i < 400; i++) {
      sim.step(1, 0.25, 1 + (i % 3));
      seq.push(sim.to);
    }
    return seq;
  };
  const a = run(77), b = run(77), c = run(78);
  ok(a.join() === b.join(), 'same seed, same weather');
  ok(a.join() !== c.join(), 'another seed, other weather');
  const counts = {};
  const sim = new Sky.WeatherSim(weather, { seed: 5 });
  for (let i = 0; i < 20000; i++) {
    const s = sim.roll(1);
    counts[s] = (counts[s] ?? 0) + 1;
  }
  const reg = weather.regions['1'];
  const total = reg.table.reduce((n, [, w]) => n + w, 0);
  const [top] = [...reg.table].sort((x, y) => y[1] - x[1]);
  ok(Math.abs(counts[top[0]] / 20000 - top[1] / total) < 0.03, `roll follows the weights (${top[0]}: ${counts[top[0]]})`);
  // a region that doesn't allow the current state changes it
  const s2 = new Sky.WeatherSim(weather);
  s2.set('ashfall', true);
  s2.hold = 50;
  s2.step(0.01, 0, 1);
  ok(s2.to !== 'ashfall' || weather.regions['1'].table.some(([s]) => s === 'ashfall'), 'a region drops states it doesn\'t list');
}

// ---- save / restore round trip
{
  const sim = new Sky.WeatherSim(weather, { seed: 4242 });
  for (let i = 0; i < 57; i++) sim.step(0.7, 0.3, 2);
  const save = JSON.parse(JSON.stringify(sim.save()));
  const copy = new Sky.WeatherSim(weather);
  copy.restore(save);
  ok(JSON.stringify(copy.save()) === JSON.stringify(sim.save()), 'restore gives the saved state');
  let same = true;
  for (let i = 0; i < 300; i++) {
    sim.step(0.5, 0.2, 3);
    copy.step(0.5, 0.2, 3);
    if (JSON.stringify(sim.mix()) !== JSON.stringify(copy.mix())) same = false;
  }
  ok(same, 'a restored weather continues exactly like the original');
  const broken = new Sky.WeatherSim(weather);
  broken.restore({ from: 'nonsense', t: 7, seed: 'x' });
  ok(broken.from === 'clear' && broken.t === 1, 'restore of junk falls back to clear');
  broken.restore(undefined);
  ok(broken.from === 'clear', 'restore of nothing = clear');
}

console.log(`sky: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
