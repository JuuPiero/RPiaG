// Static game data of Cloudvale: party members, skills, items, equipment, enemies, encounter tables, shops,
// chest contents (the story, quests and dialogue are data: Assets/Game/Story). Plain objects only (no engine types)
// so the logic can be tested in Node.
export type DamageType = 'sword' | 'bow' | 'staff' | 'book' | 'fire' | 'ice' | 'light' | 'wind';
export const TYPE_NAMES: Record<DamageType, string> = {
  sword: 'Sword', bow: 'Bow', staff: 'Staff', book: 'Tome', fire: 'Fire', ice: 'Ice', light: 'Light', wind: 'Wind',
};
export const TYPE_ICONS: Record<DamageType, string> = {
  sword: '⚔', bow: '➶', staff: '⚚', book: '✎', fire: '🔥', ice: '❄', light: '✦', wind: '≋',
};

export interface Stats { hp: number; sp: number; atk: number; def: number; mag: number; spd: number }
export type StatKey = keyof Stats;

export interface HeroDef {
  id: string;
  name: string;
  title: string;
  weapon: DamageType;
  base: Stats;
  growth: Stats;
  /** skill id → level it is learned at */
  skills: [string, number][];
  startEquip: { weapon: string; armor: string; accessory: string };
  bio: string;
}

export const HEROES: Record<string, HeroDef> = {
  alden: {
    id: 'alden', name: 'Alden', title: 'Squire', weapon: 'sword',
    base: { hp: 120, sp: 22, atk: 15, def: 12, mag: 6, spd: 10 },
    growth: { hp: 15, sp: 2, atk: 3, def: 2, mag: 1, spd: 1 },
    skills: [['flameslash', 1], ['guardall', 3], ['crossslash', 5], ['dawnblade', 10]],
    startEquip: { weapon: 'woodsword', armor: 'cloth', accessory: '' },
    bio: 'Foster son of the village elder and night-keeper of Thornbury\'s lamps. Dreams of being knighted. Hot-headed, good-hearted.',
  },
  mira: {
    id: 'mira', name: 'Mira', title: 'Healer Acolyte', weapon: 'staff',
    base: { hp: 92, sp: 40, atk: 9, def: 9, mag: 14, spd: 11 },
    growth: { hp: 11, sp: 5, atk: 1.5, def: 1.5, mag: 3, spd: 1 },
    skills: [['heal', 1], ['breeze', 1], ['cleanse', 3], ['revive', 6], ['healall', 8]],
    startEquip: { weapon: 'oakstaff', armor: 'cloth', accessory: '' },
    bio: 'Alden\'s childhood friend, a young acolyte of the village chapel. Gentle, but never one to back down.',
  },
  kael: {
    id: 'kael', name: 'Kael', title: 'Wandering Archer', weapon: 'bow',
    base: { hp: 104, sp: 26, atk: 14, def: 10, mag: 8, spd: 15 },
    growth: { hp: 12, sp: 3, atk: 2.8, def: 1.8, mag: 1.2, spd: 1.6 },
    skills: [['poisonarrow', 1], ['arrowrain', 1], ['aim', 4], ['windshot', 7]],
    startEquip: { weapon: 'shortbow', armor: 'leather', accessory: '' },
    bio: 'A hunter from the northern mountains who tracked the thornwolf pack all the way down to the Windmere Hills.',
  },
  vivienne: {
    id: 'vivienne', name: 'Vivienne', title: 'Lamplighter Mage', weapon: 'book',
    base: { hp: 86, sp: 50, atk: 7, def: 8, mag: 19, spd: 12 },
    growth: { hp: 10, sp: 6, atk: 1, def: 1.4, mag: 3.4, spd: 1.2 },
    skills: [['fireball', 1], ['icicle', 1], ['lightray', 1], ['blizzard', 6], ['lanternglow', 9]],
    startEquip: { weapon: 'primer', armor: 'silkrobe', accessory: '' },
    bio: 'The last apprentice of the Order of Lamplighters. She knows how to break the seal on the ruined castle.',
  },
};

export type Target = 'enemy' | 'allEnemies' | 'randomEnemies' | 'ally' | 'allAllies' | 'self' | 'deadAlly';
export interface SkillDef {
  id: string;
  name: string;
  sp: number;
  target: Target;
  /** damage type (attacks) */
  type?: DamageType;
  /** 'phys' uses atk, 'mag' uses mag */
  stat?: 'phys' | 'mag';
  power?: number;
  hits?: number;
  heal?: number;
  revive?: number;
  cure?: boolean;
  status?: { id: StatusId; chance: number; turns: number };
  buff?: { id: StatusId; turns: number };
  /** extra shields removed per hit whatever the weakness */
  pierce?: number;
  desc: string;
  fx: 'slash' | 'fire' | 'ice' | 'light' | 'wind' | 'heal' | 'arrow' | 'buff' | 'dark' | 'poison';
}
export type StatusId = 'poison' | 'atkUp' | 'defUp' | 'atkDown' | 'defDown';
export const STATUS_NAMES: Record<StatusId, string> = { poison: 'Poison', atkUp: 'ATK ↑', defUp: 'DEF ↑', atkDown: 'ATK ↓', defDown: 'DEF ↓' };

export const SKILLS: Record<string, SkillDef> = {
  flameslash: { id: 'flameslash', name: 'Flame Slash', sp: 6, target: 'enemy', type: 'fire', stat: 'phys', power: 1.5, desc: 'A sword stroke wreathed in fire (Fire).', fx: 'fire' },
  guardall: { id: 'guardall', name: 'Lantern Ward', sp: 8, target: 'allAllies', buff: { id: 'defUp', turns: 3 }, desc: 'Raises the whole party\'s defense for 3 turns.', fx: 'buff' },
  crossslash: { id: 'crossslash', name: 'Cross Slash', sp: 12, target: 'randomEnemies', type: 'sword', stat: 'phys', power: 0.75, hits: 3, desc: 'Three cuts at random foes (Sword).', fx: 'slash' },
  dawnblade: { id: 'dawnblade', name: 'Dawnblade', sp: 20, target: 'enemy', type: 'light', stat: 'phys', power: 2.6, desc: 'A mighty cut carrying the light of dawn (Light).', fx: 'light' },
  heal: { id: 'heal', name: 'Mend', sp: 5, target: 'ally', heal: 2.4, desc: 'Restores HP to one ally.', fx: 'heal' },
  breeze: { id: 'breeze', name: 'Gale', sp: 8, target: 'allEnemies', type: 'wind', stat: 'mag', power: 0.8, desc: 'A cutting wind that sweeps every foe (Wind).', fx: 'wind' },
  cleanse: { id: 'cleanse', name: 'Cleanse', sp: 4, target: 'ally', cure: true, heal: 0.8, desc: 'Cures poison and restores a little HP.', fx: 'heal' },
  revive: { id: 'revive', name: 'Rekindle', sp: 16, target: 'deadAlly', revive: 0.4, desc: 'Raises a fallen ally (40% HP).', fx: 'light' },
  healall: { id: 'healall', name: 'Blessed Rain', sp: 14, target: 'allAllies', heal: 1.5, desc: 'Restores HP to the whole party.', fx: 'heal' },
  poisonarrow: { id: 'poisonarrow', name: 'Venom Arrow', sp: 5, target: 'enemy', type: 'bow', stat: 'phys', power: 1.0, status: { id: 'poison', chance: 0.7, turns: 4 }, desc: 'A poisoned arrow (Bow), likely to poison.', fx: 'poison' },
  arrowrain: { id: 'arrowrain', name: 'Arrow Rain', sp: 9, target: 'allEnemies', type: 'bow', stat: 'phys', power: 0.7, desc: 'Looses a volley on every foe (Bow).', fx: 'arrow' },
  aim: { id: 'aim', name: 'True Aim', sp: 6, target: 'enemy', type: 'bow', stat: 'phys', power: 1.1, pierce: 1, desc: 'Strikes a gap in the armor: always breaks 1 extra shield.', fx: 'arrow' },
  windshot: { id: 'windshot', name: 'Wind Arrow', sp: 8, target: 'enemy', type: 'wind', stat: 'phys', power: 1.6, desc: 'An arrow riding the wind (Wind).', fx: 'wind' },
  fireball: { id: 'fireball', name: 'Fireball', sp: 6, target: 'enemy', type: 'fire', stat: 'mag', power: 1.7, desc: 'A ball of flame (Fire).', fx: 'fire' },
  icicle: { id: 'icicle', name: 'Icicle', sp: 6, target: 'enemy', type: 'ice', stat: 'mag', power: 1.7, desc: 'A spike of ice (Ice).', fx: 'ice' },
  lightray: { id: 'lightray', name: 'Lightray', sp: 9, target: 'enemy', type: 'light', stat: 'mag', power: 1.9, desc: 'A ray from the Sacred Lantern (Light).', fx: 'light' },
  blizzard: { id: 'blizzard', name: 'Blizzard', sp: 13, target: 'allEnemies', type: 'ice', stat: 'mag', power: 1.05, desc: 'Snow and wind lash every foe (Ice).', fx: 'ice' },
  lanternglow: { id: 'lanternglow', name: 'Lantern Glory', sp: 16, target: 'allEnemies', type: 'light', stat: 'mag', power: 1.25, desc: 'The Sacred Lantern\'s light sears all darkness (Light).', fx: 'light' },
  // enemy skills
  spore: { id: 'spore', name: 'Toxic Spores', sp: 0, target: 'enemy', stat: 'mag', power: 0.7, status: { id: 'poison', chance: 0.5, turns: 3 }, desc: '', fx: 'poison' },
  bite: { id: 'bite', name: 'Maul', sp: 0, target: 'enemy', stat: 'phys', power: 1.35, desc: '', fx: 'slash' },
  howl: { id: 'howl', name: 'Pack Howl', sp: 0, target: 'self', buff: { id: 'atkUp', turns: 3 }, desc: '', fx: 'buff' },
  ember: { id: 'ember', name: 'Cinder Spit', sp: 0, target: 'enemy', stat: 'mag', power: 1.2, desc: '', fx: 'fire' },
  drain: { id: 'drain', name: 'Soul Drain', sp: 0, target: 'enemy', stat: 'mag', power: 1.1, desc: '', fx: 'dark' },
  quake: { id: 'quake', name: 'Stomp', sp: 0, target: 'allEnemies', stat: 'phys', power: 0.75, desc: '', fx: 'slash' },
  ashstorm: { id: 'ashstorm', name: 'Ashstorm', sp: 0, target: 'allEnemies', stat: 'mag', power: 0.9, status: { id: 'atkDown', chance: 0.4, turns: 2 }, desc: '', fx: 'dark' },
  ashblade: { id: 'ashblade', name: 'Ashen Blade', sp: 0, target: 'enemy', stat: 'phys', power: 1.6, desc: '', fx: 'dark' },
  cinder: { id: 'cinder', name: 'Ember Rain', sp: 0, target: 'allEnemies', stat: 'mag', power: 1.1, desc: '', fx: 'fire' },
};

export type ItemKind = 'consumable' | 'weapon' | 'armor' | 'accessory' | 'key';
export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  price: number;
  desc: string;
  /** consumables */
  heal?: number;
  sp?: number;
  revive?: number;
  cure?: boolean;
  all?: boolean;
  escape?: boolean;
  /** equipment */
  bonus?: Partial<Stats>;
  /** weapon type: only heroes with that weapon can equip it */
  weaponType?: DamageType;
}
const I = (o: ItemDef) => o;
export const ITEMS: Record<string, ItemDef> = {
  ricecake: I({ id: 'ricecake', name: 'Honey Bread', kind: 'consumable', price: 20, heal: 90, desc: 'Restores 90 HP to one ally.' }),
  tea: I({ id: 'tea', name: 'Herbal Tonic', kind: 'consumable', price: 60, heal: 260, desc: 'Restores 260 HP to one ally.' }),
  dew: I({ id: 'dew', name: 'Holy Water', kind: 'consumable', price: 55, sp: 30, desc: 'Restores 30 SP to one ally.' }),
  phoenix: I({ id: 'phoenix', name: 'Phoenix Plume', kind: 'consumable', price: 140, revive: 0.5, desc: 'Revives one ally with 50% HP.' }),
  antidote: I({ id: 'antidote', name: 'Antidote', kind: 'consumable', price: 15, cure: true, desc: 'Cures poison.' }),
  lanternoil: I({ id: 'lanternoil', name: 'Lantern Oil', kind: 'consumable', price: 180, heal: 150, all: true, desc: 'Restores 150 HP to the whole party.' }),
  smoke: I({ id: 'smoke', name: 'Smoke Bomb', kind: 'consumable', price: 40, escape: true, desc: 'A sure escape from battle (not from bosses).' }),
  // weapons
  woodsword: I({ id: 'woodsword', name: 'Oak Sword', kind: 'weapon', weaponType: 'sword', price: 30, bonus: { atk: 4 }, desc: 'Alden\'s practice sword.' }),
  ironsword: I({ id: 'ironsword', name: 'Iron Sword', kind: 'weapon', weaponType: 'sword', price: 240, bonus: { atk: 10 }, desc: 'Iron forged in the village smithy.' }),
  emberblade: I({ id: 'emberblade', name: 'Emberblade', kind: 'weapon', weaponType: 'sword', price: 0, bonus: { atk: 19, mag: 4 }, desc: 'Forged from glowmoss stones; the blade is always warm.' }),
  oakstaff: I({ id: 'oakstaff', name: 'Oak Staff', kind: 'weapon', weaponType: 'staff', price: 30, bonus: { mag: 4, atk: 2 }, desc: 'A carved oak staff.' }),
  willowstaff: I({ id: 'willowstaff', name: 'Silver Willow Staff', kind: 'weapon', weaponType: 'staff', price: 220, bonus: { mag: 10, atk: 4 }, desc: 'Light and supple; it gathers magic well.' }),
  dewstaff: I({ id: 'dewstaff', name: 'Dewdrop Staff', kind: 'weapon', weaponType: 'staff', price: 0, bonus: { mag: 18, atk: 6, sp: 10 }, desc: 'Crowned with a drop of dew that never dries.' }),
  shortbow: I({ id: 'shortbow', name: 'Short Bow', kind: 'weapon', weaponType: 'bow', price: 30, bonus: { atk: 4 }, desc: 'A compact hunting bow.' }),
  huntbow: I({ id: 'huntbow', name: 'Hornbow', kind: 'weapon', weaponType: 'bow', price: 230, bonus: { atk: 10, spd: 2 }, desc: 'A bow made of stag horn.' }),
  windbow: I({ id: 'windbow', name: 'Singing Windbow', kind: 'weapon', weaponType: 'bow', price: 0, bonus: { atk: 18, spd: 4 }, desc: 'Its string hums like wind on the hills.' }),
  primer: I({ id: 'primer', name: 'Primer', kind: 'weapon', weaponType: 'book', price: 30, bonus: { mag: 5 }, desc: 'Vivienne\'s first spellbook.' }),
  starbook: I({ id: 'starbook', name: 'Starfall Tome', kind: 'weapon', weaponType: 'book', price: 280, bonus: { mag: 12 }, desc: 'Its cover glitters like the night sky.' }),
  lanternbook: I({ id: 'lanternbook', name: 'Lamplighter Codex', kind: 'weapon', weaponType: 'book', price: 0, bonus: { mag: 21, sp: 15 }, desc: 'Treasure of the Order of Lamplighters.' }),
  // armor
  cloth: I({ id: 'cloth', name: 'Linen Tunic', kind: 'armor', price: 20, bonus: { def: 3 }, desc: 'A plain linen tunic.' }),
  leather: I({ id: 'leather', name: 'Leather Jerkin', kind: 'armor', price: 150, bonus: { def: 8 }, desc: 'Sturdy tanned leather.' }),
  silkrobe: I({ id: 'silkrobe', name: 'Cloudsilk Robe', kind: 'armor', price: 180, bonus: { def: 6, mag: 4 }, desc: 'Woven of cloud-silk, light as air.' }),
  chain: I({ id: 'chain', name: 'Chainmail', kind: 'armor', price: 380, bonus: { def: 15, spd: -1 }, desc: 'Heavy, but very tough.' }),
  ashguard: I({ id: 'ashguard', name: 'Warden Plate', kind: 'armor', price: 0, bonus: { def: 20, hp: 40 }, desc: 'Ancient armor found in the ruins.' }),
  // accessories
  charm: I({ id: 'charm', name: 'Cloud Charm', kind: 'accessory', price: 120, bonus: { hp: 40 }, desc: '+40 max HP.' }),
  ring: I({ id: 'ring', name: 'Wind Ring', kind: 'accessory', price: 200, bonus: { spd: 5 }, desc: '+5 Speed.' }),
  amulet: I({ id: 'amulet', name: 'Amber Amulet', kind: 'accessory', price: 160, bonus: { def: 5, mag: 3 }, desc: '+5 DEF, +3 MAG.' }),
  fireflycharm: I({ id: 'fireflycharm', name: 'Firefly Charm', kind: 'accessory', price: 0, bonus: { sp: 20, mag: 4 }, desc: '+20 SP, +4 MAG.' }),
  naturalist: I({ id: 'naturalist', name: 'Naturalist\'s Badge', kind: 'accessory', price: 0, bonus: { atk: 3, mag: 3, spd: 2 }, desc: 'Half of the Monster Notes complete. +3 ATK, +3 MAG, +2 SPD.' }),
  monocle: I({ id: 'monocle', name: 'Hunter\'s Monocle', kind: 'accessory', price: 0, bonus: { hp: 30, atk: 6, mag: 6, spd: 4 }, desc: 'Every Monster Notes page complete. +30 HP, +6 ATK, +6 MAG, +4 SPD.' }),
  // key items
  hairpin: I({ id: 'hairpin', name: 'Silver Hairpin', kind: 'key', price: 0, desc: 'The hairpin Old Agnes dropped.' }),
  moss: I({ id: 'moss', name: 'Glowmoss Stone', kind: 'key', price: 0, desc: 'A stone furred with glowing moss. The smith needs these.' }),
  firefly: I({ id: 'firefly', name: 'Firefly Jar', kind: 'key', price: 0, desc: 'A glass jar full of fireflies.' }),
  seal: I({ id: 'seal', name: 'Lantern Seal', kind: 'key', price: 0, desc: 'The seal of the Lamplighters; it opens the sealed ruins.' }),
};

export interface EnemyDef {
  id: string;
  name: string;
  sheet: string;
  size: number;
  stats: Stats;
  shields: number;
  weak: DamageType[];
  xp: number;
  gold: number;
  drops?: [string, number][];
  /** [skill id, weight]; 'attack' = plain attack */
  moves: [string, number][];
  boss?: boolean;
  actions?: number;
}
export const ENEMIES: Record<string, EnemyDef> = {
  dewslime: { id: 'dewslime', name: 'Dew Slime', sheet: 'dewslime', size: 40, stats: { hp: 55, sp: 0, atk: 13, def: 5, mag: 6, spd: 6 }, shields: 2, weak: ['sword', 'fire'], xp: 9, gold: 6, drops: [['ricecake', 0.25]], moves: [['attack', 1]] },
  ashcap: { id: 'ashcap', name: 'Ashcap', sheet: 'ashcap', size: 40, stats: { hp: 75, sp: 0, atk: 14, def: 7, mag: 10, spd: 7 }, shields: 3, weak: ['fire', 'bow'], xp: 12, gold: 8, drops: [['antidote', 0.3]], moves: [['attack', 2], ['spore', 1]] },
  thornwolf: { id: 'thornwolf', name: 'Thornwolf', sheet: 'thornwolf', size: 48, stats: { hp: 120, sp: 0, atk: 21, def: 9, mag: 6, spd: 14 }, shields: 3, weak: ['staff', 'ice'], xp: 22, gold: 12, drops: [['ricecake', 0.3]], moves: [['attack', 3], ['bite', 1]] },
  shadebat: { id: 'shadebat', name: 'Shade Bat', sheet: 'shadebat', size: 40, stats: { hp: 85, sp: 0, atk: 18, def: 6, mag: 14, spd: 18 }, shields: 2, weak: ['bow', 'light'], xp: 18, gold: 10, drops: [['dew', 0.2]], moves: [['attack', 2], ['drain', 1]] },
  emberslime: { id: 'emberslime', name: 'Ember Slime', sheet: 'emberslime', size: 40, stats: { hp: 150, sp: 0, atk: 20, def: 10, mag: 22, spd: 8 }, shields: 3, weak: ['ice', 'staff'], xp: 30, gold: 18, drops: [['tea', 0.2]], moves: [['attack', 1], ['ember', 2]] },
  wisp: { id: 'wisp', name: 'Will-o-Wisp', sheet: 'wisp', size: 40, stats: { hp: 170, sp: 0, atk: 18, def: 12, mag: 28, spd: 16 }, shields: 4, weak: ['light', 'wind'], xp: 42, gold: 22, drops: [['dew', 0.35]], moves: [['drain', 2], ['ember', 1]] },
  sentinel: { id: 'sentinel', name: 'Stone Sentinel', sheet: 'sentinel', size: 48, stats: { hp: 380, sp: 0, atk: 34, def: 24, mag: 10, spd: 6 }, shields: 6, weak: ['staff', 'wind', 'book'], xp: 80, gold: 40, drops: [['tea', 0.4]], moves: [['attack', 2], ['quake', 1]] },
  alphawolf: { id: 'alphawolf', name: 'Grimfang', sheet: 'alphawolf', size: 48, stats: { hp: 1100, sp: 0, atk: 27, def: 13, mag: 10, spd: 16 }, shields: 7, weak: ['fire', 'staff', 'bow'], xp: 260, gold: 160, moves: [['attack', 3], ['bite', 2], ['howl', 1]], boss: true },
  warden: { id: 'warden', name: 'Morcant', sheet: 'warden', size: 96, stats: { hp: 4200, sp: 0, atk: 40, def: 22, mag: 36, spd: 13 }, shields: 10, weak: ['light', 'ice', 'sword', 'bow'], xp: 0, gold: 0, moves: [['attack', 2], ['ashblade', 2], ['ashstorm', 1], ['cinder', 1]], boss: true },
};
/** weaknesses of the Warden in its second phase */
export const WARDEN_PHASE2_WEAK: DamageType[] = ['light', 'wind', 'staff', 'book'];

export const ENCOUNTERS: Record<string, string[][]> = {
  meadow: [['dewslime'], ['dewslime', 'dewslime'], ['dewslime', 'ashcap'], ['ashcap', 'ashcap'], ['dewslime', 'dewslime', 'dewslime']],
  riverside: [['dewslime', 'dewslime'], ['shadebat', 'dewslime'], ['ashcap', 'dewslime']],
  forest: [['thornwolf'], ['thornwolf', 'ashcap'], ['shadebat', 'shadebat'], ['thornwolf', 'shadebat'], ['emberslime', 'ashcap']],
  // after dark (Data/Clock.json nightFrom..nightTo) these replace the region's table
  meadow_night: [['shadebat'], ['shadebat', 'dewslime'], ['wisp'], ['shadebat', 'shadebat']],
  riverside_night: [['shadebat', 'shadebat'], ['wisp', 'dewslime'], ['shadebat', 'ashcap']],
  forest_night: [['wisp'], ['thornwolf', 'shadebat'], ['shadebat', 'shadebat', 'shadebat'], ['wisp', 'thornwolf']],
  ruins: [['wisp', 'wisp'], ['sentinel'], ['emberslime', 'wisp'], ['sentinel', 'wisp'], ['emberslime', 'emberslime', 'wisp']],
};

export const SHOPS: Record<string, string[]> = {
  hilda: ['ricecake', 'tea', 'dew', 'antidote', 'phoenix', 'smoke', 'lanternoil', 'leather', 'silkrobe', 'chain', 'charm', 'amulet'],
  smith: ['ironsword', 'willowstaff', 'huntbow', 'starbook', 'ring'],
};

/** chest id → contents ('gold:N' or item id[:count]) */
export const CHESTS: Record<string, string> = {
  c_village: 'ricecake:3',
  c_meadow1: 'gold:80',
  c_meadow2: 'hairpin',
  c_meadow3: 'moss',
  c_river: 'moss',
  c_forest1: 'windbow',
  c_forest2: 'moss',
  c_forest3: 'firefly',
  c_ruins1: 'dewstaff',
  c_ruins2: 'lanternbook',
  c_ruins3: 'ashguard',
};


export const REGION_MUSIC: Record<number, string> = { 1: 'village', 2: 'field', 3: 'field', 4: 'forest', 5: 'ruins', 6: 'ruins' };
export const REGION_ENCOUNTER: Record<number, string> = { 2: 'riverside', 3: 'meadow', 4: 'forest', 5: 'ruins', 6: 'ruins' };

/** XP needed to go from level `lv` to `lv + 1`. */
export const xpToNext = (lv: number) => Math.round(18 * Math.pow(lv, 1.75) + 12);
export const MAX_LEVEL = 30;
