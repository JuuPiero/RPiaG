// Generates every pixel-art sheet of the game (party, NPCs, monsters, portraits) into Assets/Game/Art.
//   node "Tools~/make-sprites.mjs"
// Deterministic: the same files every run (GUIDs from the file paths).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { characterSheet, portrait, hex, shade } from './lib/pixel.mjs';
import { monsterSheet } from './lib/monsters.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(projectDir, 'Assets/Game/Art');
const guidOf = (rel) => crypto.createHash('md5').update(`cloudvale:Art/${rel}`).digest('hex');
const pixelImporter = { filterMode: 'Point', generateMipMaps: false, wrapMode: 'Clamp', anisoLevel: 0 };
const save = (rel, img) => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  img.save(file);
  // keep the GUID of an existing .meta (renamed files keep their references)
  let guid = guidOf(rel);
  try {
    guid = JSON.parse(fs.readFileSync(`${file}.meta`, 'utf8').replace(/^\uFEFF/, '')).guid || guid;
  } catch {}
  fs.writeFileSync(`${file}.meta`, JSON.stringify({ guid, importer: pixelImporter }, null, 2) + '\n');
  return guid;
};

const C = (main, dark, light, accent) => ({ main: hex(main), dark: hex(dark), light: hex(light), accent: hex(accent) });
const H = (a, b, c) => [hex(a), hex(b), hex(c)];
const SKIN = { fair: hex('#f6d2b0'), warm: hex('#e8b98e'), tan: hex('#c98f62'), deep: hex('#9a6644') };

// ---------------------------------------------------------------- the cast
export const CAST = {
  // party
  alden: { skin: SKIN.warm, hair: H('#6b4026', '#4a2a18', '#8f5a34'), hairStyle: 'spiky', outfit: C('#3e6fb0', '#2b4c80', '#6b96d0', '#e0b048'), style: 'tunic', legs: hex('#5a4636'), boots: hex('#5b3a26'), weapon: 'sword', cape: hex('#c8463c'), eye: hex('#2c2a4a') },
  mira: { skin: SKIN.fair, hair: H('#2c2238', '#1b1424', '#4a3a5c'), hairStyle: 'braid', outfit: C('#4f9a6a', '#356f4a', '#86c896', '#f2efe0'), style: 'dress', boots: hex('#6a4a34'), weapon: 'staff', gem: hex('#9cf0c8'), eye: hex('#3a2040') },
  kael: { skin: SKIN.tan, hair: H('#c89848', '#9a6e2e', '#e8c070'), hairStyle: 'short', outfit: C('#8a6a44', '#5f4830', '#b08e62', '#3f7a4a'), style: 'tunic', legs: hex('#4a5a3a'), boots: hex('#4a3020'), weapon: 'bow', hat: 'bandana', hatColor: hex('#3f7a4a'), eye: hex('#23301e') },
  vivienne: { skin: SKIN.fair, hair: H('#e07a3a', '#b0542a', '#f4a060'), hairStyle: 'bun', outfit: C('#6a4a9a', '#4a3274', '#9a7ac8', '#f0c860'), style: 'robe', boots: hex('#3a2a4a'), weapon: 'book', hat: 'wizard', hatColor: hex('#5a3c88'), gem: hex('#ffd27a'), eye: hex('#3a2a5a') },
  // village
  elder: { skin: SKIN.warm, hair: H('#e8e4dc', '#bdb8ae', '#ffffff'), hairStyle: 'bald', beard: hex('#ece8e0'), outfit: C('#8a5a3a', '#643e26', '#b07a52', '#e0c070'), style: 'robe', build: 'old', weapon: 'staff', gem: hex('#ffb060'), eye: hex('#2a2020') },
  hilda: { skin: SKIN.warm, hair: H('#4a3428', '#33221a', '#6a4c3a'), hairStyle: 'bun', outfit: C('#c86a5a', '#9a4a3e', '#e8988a', '#f4ecd8'), style: 'dress', boots: hex('#5a3a2a'), eye: hex('#2a1a1a') },
  bram: { skin: SKIN.tan, hair: H('#3a3030', '#221c1c', '#5a4a48'), hairStyle: 'short', beard: hex('#3a3030'), outfit: C('#e8dcc0', '#b8a888', '#fff6e0', '#7a5a3a'), style: 'tunic', build: 'big', legs: hex('#5a4a3a'), boots: hex('#3a2a20'), eye: hex('#1a1414') },
  smith: { skin: SKIN.deep, hair: H('#1e1a1a', '#100c0c', '#3a3030'), hairStyle: 'short', outfit: C('#5a5450', '#3c3836', '#7a7470', '#b0703a'), style: 'tunic', build: 'big', legs: hex('#3a3030'), weapon: 'hammer', weaponColor: hex('#8a8a94'), hat: 'bandana', hatColor: hex('#9a3a2a'), eye: hex('#140c0c') },
  farmer: { skin: SKIN.tan, hair: H('#5a3a22', '#3a2414', '#7a5232'), hairStyle: 'short', outfit: C('#7a9a4a', '#56703a', '#9ab86a', '#c0a060'), style: 'tunic', legs: hex('#6a5a40'), hat: 'straw', eye: hex('#1a1410') },
  guard: { skin: SKIN.warm, hair: H('#3a2a20', '#221810', '#5a4030'), hairStyle: 'short', outfit: C('#7a8a9a', '#56646e', '#a8b8c4', '#c84a3a'), style: 'armor', legs: hex('#4a4a52'), weapon: 'spear', hat: 'helm', hatColor: hex('#8a96a2'), eye: hex('#1a1a22') },
  kid: { skin: SKIN.fair, hair: H('#a8582a', '#7a3a1a', '#c87a44'), hairStyle: 'spiky', outfit: C('#e0a030', '#b07a1a', '#f4c860', '#5a8ac8'), style: 'tunic', build: 'small', legs: hex('#4a5a7a'), eye: hex('#2a1a10') },
  girl: { skin: SKIN.warm, hair: H('#2a1a14', '#140c08', '#4a3024'), hairStyle: 'pony', outfit: C('#d88aa8', '#aa6080', '#f4b8cc', '#ffffff'), style: 'dress', build: 'small', eye: hex('#2a1014') },
  granny: { skin: SKIN.fair, hair: H('#cfcac4', '#a8a29c', '#eeeae4'), hairStyle: 'bun', outfit: C('#6a7a9a', '#4a566e', '#8e9cba', '#e8e0c8'), style: 'dress', build: 'old', eye: hex('#2a2a30') },
  traveler: { skin: SKIN.tan, hair: H('#2a2a2a', '#141414', '#4a4a4a'), hairStyle: 'short', outfit: C('#4a6a6a', '#324a4a', '#6a9090', '#c8a050'), style: 'tunic', cape: hex('#7a5a3a'), hat: 'hood', hatColor: hex('#5a4a3a'), legs: hex('#3a3a30'), eye: hex('#141414') },
  angler: { skin: SKIN.warm, hair: H('#b8b2a8', '#8e887e', '#dcd6cc'), hairStyle: 'short', beard: hex('#c8c2b8'), outfit: C('#4a6a8a', '#344c66', '#6a8cae', '#d8b060'), style: 'tunic', build: 'old', legs: hex('#4a4034'), boots: hex('#3a2a1e'), hat: 'straw', eye: hex('#1a1a20') },
  ranger: { skin: SKIN.deep, hair: H('#2a1a12', '#140c08', '#4a3020'), hairStyle: 'long', outfit: C('#3a6a4a', '#284a34', '#5a8a6a', '#c8b070'), style: 'tunic', legs: hex('#3a3024'), weapon: 'bow', eye: hex('#140c08') },
  // v1.5: Saltmere Harbour, Frostpeak Pass, the Undercroft
  marlow: { skin: SKIN.warm, hair: H('#b8b4ae', '#8e8a84', '#dedad4'), hairStyle: 'short', beard: hex('#c8c4be'), outfit: C('#2e4a6e', '#1e3250', '#4a6c94', '#d8b048'), style: 'tunic', build: 'old', legs: hex('#3a3a44'), boots: hex('#2a2020'), eye: hex('#1a1a22') },
  nessa: { skin: SKIN.fair, hair: H('#b8442a', '#8a2e1a', '#e0704a'), hairStyle: 'pony', outfit: C('#3a7a8a', '#285864', '#62a2b0', '#f4ecd8'), style: 'dress', boots: hex('#4a3020'), eye: hex('#1e2a2a') },
  oskar: { skin: SKIN.tan, hair: H('#2a2a2a', '#141414', '#4a4a4a'), hairStyle: 'short', beard: hex('#2a2a2a'), outfit: C('#2a7a6a', '#1a5448', '#4aa292', '#e0c060'), style: 'tunic', build: 'big', legs: hex('#4a3a2a'), hat: 'bandana', hatColor: hex('#c8463c'), eye: hex('#141414') },
  ysolde: { skin: SKIN.fair, hair: H('#d8d4ce', '#aeaaa4', '#f4f0ea'), hairStyle: 'bun', outfit: C('#4a5a6e', '#323e4e', '#6e7e94', '#e8d8a0'), style: 'dress', build: 'old', hat: 'hood', hatColor: hex('#2e3a4a'), eye: hex('#22222a') },
  garrick: { skin: SKIN.deep, hair: H('#1a1414', '#0c0808', '#3a2e2e'), hairStyle: 'short', beard: hex('#1a1414'), outfit: C('#3a4a6a', '#26324a', '#5a6c8e', '#c8a050'), style: 'tunic', legs: hex('#4a4034'), boots: hex('#2a1e14'), hat: 'straw', eye: hex('#0c0808') },
  finn: { skin: SKIN.warm, hair: H('#e0b060', '#b08038', '#f4d088'), hairStyle: 'spiky', outfit: C('#d8d0b8', '#aaa290', '#f4eed8', '#3a6a9a'), style: 'tunic', build: 'small', legs: hex('#3a5a7a'), eye: hex('#1a2030') },
  wren: { skin: SKIN.tan, hair: H('#3a2418', '#22140c', '#5a3a28'), hairStyle: 'braid', outfit: C('#e8c040', '#b8922a', '#f8dc78', '#ffffff'), style: 'dress', build: 'small', eye: hex('#1a1008') },
  maribel: { skin: SKIN.fair, hair: H('#4a3a2a', '#2e2418', '#6a5440'), hairStyle: 'long', outfit: C('#e8e4dc', '#b8b4ac', '#ffffff', '#4a7ab0'), style: 'robe', hat: 'hood', hatColor: hex('#4a7ab0'), weapon: 'staff', gem: hex('#a8d8ff'), eye: hex('#2a2a3a') },
  brann: { skin: SKIN.fair, hair: H('#b84a2a', '#8a321a', '#e0704a'), hairStyle: 'short', beard: hex('#c0502e'), outfit: C('#7a5a3e', '#54402a', '#a08060', '#e8e4dc'), style: 'tunic', build: 'big', legs: hex('#4a3a30'), boots: hex('#2a1e18'), weapon: 'hammer', weaponColor: hex('#8a6a4a'), eye: hex('#1a1410') },
  sigrun: { skin: SKIN.tan, hair: H('#c89848', '#9a6e2e', '#e8c070'), hairStyle: 'braid', outfit: C('#5a7a8a', '#3e5864', '#82a2b0', '#e8e4dc'), style: 'tunic', legs: hex('#4a4a3a'), boots: hex('#4a3020'), weapon: 'bow', cape: hex('#e8e4dc'), eye: hex('#23301e') },
  hale: { skin: SKIN.warm, hair: H('#5a4030', '#3a2818', '#7a5a44'), hairStyle: 'long', beard: hex('#5a4030'), outfit: C('#6a5a44', '#4a3e2e', '#8e7c62', '#c8c0b0'), style: 'tunic', legs: hex('#3a3428'), hat: 'hood', hatColor: hex('#8a8478'), eye: hex('#1a1410') },
  caddoc: { skin: hex('#c8e0f0'), hair: H('#e0f0ff', '#a8c8e0', '#ffffff'), hairStyle: 'short', outfit: C('#8ab0d0', '#6088aa', '#b8d8f0', '#f0e8a0'), style: 'armor', legs: hex('#6a88a0'), weapon: 'sword', hat: 'helm', hatColor: hex('#a8c8e0'), cape: hex('#4a6a9a'), eye: hex('#ffffff') },
};

const MON = {
  dewslime: ['slime', 40, { main: hex('#5ab0e8'), accent: hex('#c8f0ff') }],
  emberslime: ['slime', 40, { main: hex('#f08a3a'), accent: hex('#ffe08a') }],
  ashcap: ['shroom', 40, { main: hex('#8a6aa8'), stem: hex('#e8dcc8'), spots: hex('#e8e0f0'), accent: hex('#b8a8c8') }],
  thornwolf: ['wolf', 48, { main: hex('#7a8088'), belly: hex('#b8bcc0'), accent: hex('#6a9a4a'), eye: hex('#f0d040') }],
  alphawolf: ['wolf', 48, { main: hex('#3a3a4a'), belly: hex('#6a6a7a'), accent: hex('#c84a3a'), eye: hex('#ff5a3a') }],
  shadebat: ['bat', 40, { main: hex('#4a3a5a'), wing: hex('#6a4a7a'), eye: hex('#ff4a6a'), accent: hex('#c890ff') }],
  wisp: ['wisp', 40, { main: hex('#ffb050'), mid: hex('#ff8a3a'), tip: hex('#ff5a3a'), core: hex('#fff2c0') }],
  sentinel: ['golem', 48, { main: hex('#8a8a7a'), moss: hex('#6a9a4a'), rune: hex('#7ae0ff') }],
  // v1.2: new foes (recolours of the old kinds + new kinds), mini-bosses at 72 px
  thornbeetle: ['beetle', 40, { main: hex('#3a4a2a'), shell: hex('#6a8a3a'), horn: hex('#d8c890'), eye: hex('#ffd040'), accent: hex('#a8e070') }],
  galehawk: ['hawk', 40, { main: hex('#8a6a4a'), belly: hex('#e8dcc0'), wing: hex('#6a5038'), head: hex('#f0ead8'), beak: hex('#f0b030'), eye: hex('#202020'), accent: hex('#c8f0d0') }],
  stormslime: ['slime', 40, { main: hex('#6a6ae0'), accent: hex('#fff080') }],
  rivercrab: ['crab', 40, { main: hex('#c85a3a'), claw: hex('#e87a4a'), accent: hex('#a8d8ff') }],
  bogtoad: ['toad', 40, { main: hex('#5a7a3a'), belly: hex('#d8d098'), spots: hex('#3a5a2a'), tongue: hex('#e86a7a'), accent: hex('#c8e0a0') }],
  reedviper: ['snake', 40, { main: hex('#6a9a4a'), band: hex('#c8b048'), eye: hex('#ffe040'), tongue: hex('#e83a4a'), accent: hex('#a870e0') }],
  bramble: ['bramble', 40, { main: hex('#3a6a3a'), wood: hex('#5a4030'), thorn: hex('#e8e0c0'), berry: hex('#c83a5a'), heart: hex('#ffd860') }],
  duskwolf: ['wolf', 48, { main: hex('#3a3050'), belly: hex('#6a5a80'), accent: hex('#9a70d8'), eye: hex('#c8a0ff') }],
  frostcap: ['shroom', 40, { main: hex('#6aa8d8'), stem: hex('#e8f0f8'), spots: hex('#ffffff'), accent: hex('#c8ecff') }],
  mossgolem: ['golem', 48, { main: hex('#5a6a4a'), moss: hex('#8ac85a'), rune: hex('#c8ff7a') }],
  cinderimp: ['imp', 40, { main: hex('#b8402a'), belly: hex('#f0a060'), wing: hex('#5a2a2a'), horn: hex('#2a1a1a'), eye: hex('#ffe060'), fire: hex('#ffa030') }],
  ashsoldier: ['soldier', 48, { armor: hex('#6a6670'), cloak: hex('#3a2e30'), trim: hex('#a88a5a'), plume: hex('#c84a3a'), blade: hex('#b8bcc8'), eye: hex('#ff8a3a'), ember: hex('#ff8a3a') }],
  cinderbat: ['bat', 40, { main: hex('#5a2a20'), wing: hex('#8a3a20'), eye: hex('#ffd040'), accent: hex('#ff8a3a') }],
  frostwisp: ['wisp', 40, { main: hex('#a8e0ff'), mid: hex('#7ac0f0'), tip: hex('#4a8ad8'), core: hex('#ffffff') }],
  ironsentinel: ['golem', 48, { main: hex('#5a5e6a'), moss: hex('#8a7a6a'), rune: hex('#ff9a3a') }],
  silvergill: ['eel', 72, { main: hex('#8a9aa8'), belly: hex('#d8e0e0'), fin: hex('#5a7a90'), whisker: hex('#e8e0c8'), eye: hex('#ffe070'), water: hex('#4a8ab8') }],
  galecrest: ['hawk', 72, { main: hex('#5a6a8a'), belly: hex('#d8e4f0'), wing: hex('#3a4a6a'), head: hex('#f0f4ff'), beak: hex('#e8c040'), eye: hex('#ff4a3a'), accent: hex('#c8f0ff') }],
  weaver: ['spider', 72, { main: hex('#3a2a40'), leg: hex('#5a4060'), mark: hex('#e84a6a'), silk: hex('#f0ecf8'), eye: hex('#ff4a6a'), fang: hex('#e8e0c8') }],
  hollowhelm: ['knight', 72, { armor: hex('#7a8090'), cape: hex('#3a3a6a'), trim: hex('#c8a858'), plume: hex('#d8d8e8'), glow: hex('#8ad8ff'), shield: hex('#3a4a7a'), sun: hex('#ffd860'), blade: hex('#c8d0e0') }],
  warden: ['warden', 96, { robe: hex('#3a3440'), armor: hex('#5a5262'), horn: hex('#d8d0c0'), ember: hex('#ff8a3a'), blade: hex('#9aa0b0') }],
  // v1.5: the coast, the pass, the Undercroft, the post-game
  tidecrab: ['crab', 40, { main: hex('#2a8a8a'), claw: hex('#4ab0a8'), accent: hex('#f0e8c0') }],
  gullwing: ['hawk', 40, { main: hex('#c8ccd4'), belly: hex('#ffffff'), wing: hex('#8a92a0'), head: hex('#ffffff'), beak: hex('#f0b030'), eye: hex('#202020'), accent: hex('#a8d8ff') }],
  brineslime: ['slime', 40, { main: hex('#3ab098'), accent: hex('#d8fff0') }],
  seaserpent: ['snake', 40, { main: hex('#2a5a9a'), band: hex('#7ad0e0'), eye: hex('#ffe040'), tongue: hex('#e83a4a'), accent: hex('#a8f0ff') }],
  drownedsailor: ['soldier', 48, { armor: hex('#4a6a6a'), cloak: hex('#2a3a3a'), trim: hex('#8ab0a0'), plume: hex('#3a8a7a'), blade: hex('#a8b8b0'), eye: hex('#7affd8'), ember: hex('#7affd8') }],
  lanternjelly: ['wisp', 40, { main: hex('#f0a8e0'), mid: hex('#c878d0'), tip: hex('#8a58c8'), core: hex('#fff0ff') }],
  brinescale: ['eel', 72, { main: hex('#2a6a7a'), belly: hex('#c8f0e8'), fin: hex('#1a4a5a'), whisker: hex('#f0e8c0'), eye: hex('#ff6a4a'), water: hex('#3a9ab8') }],
  snowwolf: ['wolf', 48, { main: hex('#d8dce4'), belly: hex('#ffffff'), accent: hex('#7ab0e0'), eye: hex('#4ab0ff') }],
  frosthawk: ['hawk', 40, { main: hex('#6a8ab0'), belly: hex('#e8f4ff'), wing: hex('#4a6a90'), head: hex('#e8f4ff'), beak: hex('#c8d8e8'), eye: hex('#2a2a40'), accent: hex('#c8f0ff') }],
  glaciergolem: ['golem', 48, { main: hex('#8ab0c8'), moss: hex('#e8f4ff'), rune: hex('#4ad8ff') }],
  icebeetle: ['beetle', 40, { main: hex('#2a4a6a'), shell: hex('#6aa8d8'), horn: hex('#e8f4ff'), eye: hex('#a8f0ff'), accent: hex('#c8ecff') }],
  rimewyrm: ['snake', 72, { main: hex('#8ab8e0'), band: hex('#e8f4ff'), eye: hex('#4a6aff'), tongue: hex('#3a8ad8'), accent: hex('#c8f0ff') }],
  gravewisp: ['wisp', 40, { main: hex('#b8a8e8'), mid: hex('#8a78c8'), tip: hex('#5a4aa0'), core: hex('#f4f0ff') }],
  cryptbat: ['bat', 40, { main: hex('#2a2a3a'), wing: hex('#3a3a5a'), eye: hex('#a8ff7a'), accent: hex('#7ad87a') }],
  lostsoldier: ['soldier', 48, { armor: hex('#6a7890'), cloak: hex('#2a3048'), trim: hex('#c8b070'), plume: hex('#4a6ab0'), blade: hex('#c8d0e0'), eye: hex('#a8d8ff'), ember: hex('#a8d8ff') }],
  stonewarden: ['golem', 48, { main: hex('#4a4a52'), moss: hex('#6a6a7a'), rune: hex('#c8a0ff') }],
  keeper: ['knight', 72, { armor: hex('#4a4a5a'), cape: hex('#6a2a2a'), trim: hex('#d8b858'), plume: hex('#e84a3a'), glow: hex('#ffb060'), shield: hex('#5a2a2a'), sun: hex('#ffd860'), blade: hex('#d0d8e8') }],
  hollowseason: ['warden', 96, { robe: hex('#2a3a4a'), armor: hex('#6a7a8a'), horn: hex('#f0ecd8'), ember: hex('#a8f0ff'), blade: hex('#e8f0ff') }],
};

const out = { characters: {}, monsters: {} };
for (const [id, spec] of Object.entries(CAST)) {
  out.characters[id] = save(`Characters/${id}.png`, characterSheet(spec));
  save(`Portraits/${id}.png`, portrait(spec, shade(spec.outfit.main, 0.45)));
}
for (const [id, [kind, S, pal]] of Object.entries(MON)) out.monsters[id] = save(`Monsters/${id}.png`, monsterSheet(kind, S, pal));
fs.writeFileSync(path.join(root, 'sprites.generated.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`characters ${Object.keys(CAST).length}, monsters ${Object.keys(MON).length} → ${root}`);
