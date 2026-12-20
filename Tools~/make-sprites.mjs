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
};

const out = { characters: {}, monsters: {} };
for (const [id, spec] of Object.entries(CAST)) {
  out.characters[id] = save(`Characters/${id}.png`, characterSheet(spec));
  save(`Portraits/${id}.png`, portrait(spec, shade(spec.outfit.main, 0.45)));
}
for (const [id, [kind, S, pal]] of Object.entries(MON)) out.monsters[id] = save(`Monsters/${id}.png`, monsterSheet(kind, S, pal));
fs.writeFileSync(path.join(root, 'sprites.generated.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`characters ${Object.keys(CAST).length}, monsters ${Object.keys(MON).length} → ${root}`);
