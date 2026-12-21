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
  /** passive id → level it is learned at (Data.PASSIVES; more come from mastered crests) */
  passives: [string, number][];
  startEquip: { weapon: string; armor: string; accessory: string };
  bio: string;
}

export const HEROES: Record<string, HeroDef> = {
  alden: {
    id: 'alden', name: 'Alden', title: 'Squire', weapon: 'sword',
    base: { hp: 120, sp: 22, atk: 15, def: 12, mag: 6, spd: 10 },
    growth: { hp: 15, sp: 2, atk: 3, def: 2, mag: 1, spd: 1 },
    skills: [['flameslash', 1], ['guardall', 3], ['crossslash', 5], ['dawnblade', 10]],
    passives: [['vigor', 4], ['endure', 12]],
    startEquip: { weapon: 'woodsword', armor: 'cloth', accessory: '' },
    bio: 'Foster son of the village elder and night-keeper of Thornbury\'s lamps. Dreams of being knighted. Hot-headed, good-hearted.',
  },
  mira: {
    id: 'mira', name: 'Mira', title: 'Healer Acolyte', weapon: 'staff',
    base: { hp: 92, sp: 40, atk: 9, def: 9, mag: 14, spd: 11 },
    growth: { hp: 11, sp: 5, atk: 1.5, def: 1.5, mag: 3, spd: 1 },
    skills: [['heal', 1], ['breeze', 1], ['cleanse', 3], ['revive', 6], ['healall', 8]],
    passives: [['meditate', 4], ['statusward', 11]],
    startEquip: { weapon: 'oakstaff', armor: 'cloth', accessory: '' },
    bio: 'Alden\'s childhood friend, a young acolyte of the village chapel. Gentle, but never one to back down.',
  },
  kael: {
    id: 'kael', name: 'Kael', title: 'Wandering Archer', weapon: 'bow',
    base: { hp: 104, sp: 26, atk: 14, def: 10, mag: 8, spd: 15 },
    growth: { hp: 12, sp: 3, atk: 2.8, def: 1.8, mag: 1.2, spd: 1.6 },
    skills: [['poisonarrow', 1], ['arrowrain', 1], ['aim', 4], ['windshot', 7]],
    passives: [['firststrike', 4], ['shieldbreaker', 11]],
    startEquip: { weapon: 'shortbow', armor: 'leather', accessory: '' },
    bio: 'A hunter from the northern mountains who tracked the thornwolf pack all the way down to the Windmere Hills.',
  },
  vivienne: {
    id: 'vivienne', name: 'Vivienne', title: 'Lamplighter Mage', weapon: 'book',
    base: { hp: 86, sp: 50, atk: 7, def: 8, mag: 19, spd: 12 },
    growth: { hp: 10, sp: 6, atk: 1, def: 1.4, mag: 3.4, spd: 1.2 },
    skills: [['fireball', 1], ['icicle', 1], ['lightray', 1], ['blizzard', 6], ['lanternglow', 9]],
    passives: [['focus', 4], ['elementalist', 11]],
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
  /** more buffs on the same targets */
  buffs?: { id: StatusId; turns: number }[];
  /** cures every ailment (Data.AILMENTS), not only poison */
  cureAll?: boolean;
  /** extra shields removed per hit whatever the weakness */
  pierce?: number;
  /** takes one of the target's spoils (or a little gold) */
  steal?: boolean;
  /** every hero hit loses this many BP */
  drainBp?: number;
  /** heals the user by this share of the damage dealt */
  lifesteal?: number;
  desc: string;
  fx: 'slash' | 'fire' | 'ice' | 'light' | 'wind' | 'heal' | 'arrow' | 'buff' | 'dark' | 'poison';
}
export type StatusId =
  | 'poison' | 'atkUp' | 'defUp' | 'atkDown' | 'defDown'
  | 'sleep' | 'blind' | 'silence' | 'burn' | 'frost' | 'stun' | 'webbed'
  | 'taunt' | 'regen' | 'haste';
export const STATUS_NAMES: Record<StatusId, string> = {
  poison: 'Poison', atkUp: 'ATK ↑', defUp: 'DEF ↑', atkDown: 'ATK ↓', defDown: 'DEF ↓',
  sleep: 'Sleep', blind: 'Blind', silence: 'Silence', burn: 'Burn', frost: 'Frost', stun: 'Stun', webbed: 'Webbed',
  taunt: 'Taunt', regen: 'Regen', haste: 'Haste',
};
/** short labels for the battle HUD / enemy tags */
export const STATUS_ICONS: Record<StatusId, string> = {
  poison: '☠', atkUp: '⚔↑', defUp: '⛨↑', atkDown: '⚔↓', defDown: '⛨↓',
  sleep: 'Zz', blind: '◌', silence: '✕', burn: '♨', frost: '❄', stun: '✱', webbed: '#',
  taunt: '!', regen: '✚', haste: '»',
};
/** what Cleanse-all / Remedy cure (bad statuses); poison and burn hurt every turn, sleep breaks when hit */
export const AILMENTS: StatusId[] = ['poison', 'atkDown', 'defDown', 'sleep', 'blind', 'silence', 'burn', 'frost', 'stun', 'webbed'];
/** statuses bosses and mini-bosses shrug off */
export const BOSS_IMMUNE: StatusId[] = ['sleep', 'stun', 'webbed'];
export const STATUS_DESC: Record<StatusId, string> = {
  poison: 'Loses 7% HP each turn.', atkUp: 'Deals 30% more damage.', defUp: 'Takes 35% less damage.', atkDown: 'Deals 25% less damage.', defDown: 'Takes 30% more damage.',
  sleep: 'Skips turns until hit or it wears off.', blind: 'Physical attacks miss half the time.', silence: 'Cannot use skills.',
  burn: 'Loses 6% HP each turn; rain puts it out.', frost: 'Speed −40%; storms make it last longer.', stun: 'Loses the next turn.', webbed: 'Caught in a web: cannot act.',
  taunt: 'Foes aim their single attacks at this hero.', regen: 'Restores 6% HP each turn (a boss: 2%).', haste: 'Speed +40%.',
};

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
  // ---- crest skills (Data.CRESTS)
  shieldbash: { id: 'shieldbash', name: 'Shield Bash', sp: 6, target: 'enemy', type: 'sword', stat: 'phys', power: 1.2, status: { id: 'stun', chance: 0.3, turns: 1 }, desc: 'A crushing bash that may stun (Sword).', fx: 'slash' },
  provoke: { id: 'provoke', name: 'Provoke', sp: 4, target: 'self', buff: { id: 'taunt', turns: 3 }, buffs: [{ id: 'defUp', turns: 3 }], desc: 'Draws every foe\'s single attacks for 3 turns and raises defense.', fx: 'buff' },
  ironwill: { id: 'ironwill', name: 'Iron Will', sp: 8, target: 'self', buff: { id: 'atkUp', turns: 3 }, buffs: [{ id: 'defUp', turns: 3 }], desc: 'Raises your attack and defense for 3 turns.', fx: 'buff' },
  bastion: { id: 'bastion', name: 'Bastion Strike', sp: 16, target: 'enemy', type: 'sword', stat: 'phys', power: 2.4, pierce: 1, desc: 'A guardian\'s mighty blow; breaks 1 extra shield (Sword).', fx: 'slash' },
  quickshot: { id: 'quickshot', name: 'Quickshot', sp: 5, target: 'enemy', type: 'bow', stat: 'phys', power: 0.7, hits: 2, desc: 'Two arrows in a heartbeat (Bow).', fx: 'arrow' },
  blindingdust: { id: 'blindingdust', name: 'Blinding Dust', sp: 7, target: 'allEnemies', status: { id: 'blind', chance: 0.65, turns: 3 }, desc: 'Gritty wind that may blind every foe.', fx: 'wind' },
  tailwind: { id: 'tailwind', name: 'Tailwind', sp: 10, target: 'allAllies', buff: { id: 'haste', turns: 3 }, desc: 'The party moves 40% faster for 3 turns.', fx: 'wind' },
  tempest: { id: 'tempest', name: 'Tempest', sp: 15, target: 'allEnemies', type: 'wind', stat: 'phys', power: 1.1, desc: 'A storm of arrows and wind on every foe (Wind).', fx: 'wind' },
  kindle: { id: 'kindle', name: 'Kindle', sp: 6, target: 'enemy', type: 'fire', stat: 'mag', power: 1.3, status: { id: 'burn', chance: 0.5, turns: 3 }, desc: 'Sets a foe alight; may burn (Fire).', fx: 'fire' },
  smolder: { id: 'smolder', name: 'Smolder', sp: 11, target: 'allEnemies', type: 'fire', stat: 'mag', power: 0.85, status: { id: 'burn', chance: 0.35, turns: 3 }, desc: 'Embers rain on every foe; may burn (Fire).', fx: 'fire' },
  flare: { id: 'flare', name: 'Flare', sp: 14, target: 'enemy', type: 'fire', stat: 'mag', power: 2.4, desc: 'A searing burst of white flame (Fire).', fx: 'fire' },
  inferno: { id: 'inferno', name: 'Inferno', sp: 22, target: 'allEnemies', type: 'fire', stat: 'mag', power: 1.5, desc: 'The battlefield becomes a furnace (Fire).', fx: 'fire' },
  frostbite: { id: 'frostbite', name: 'Frostbite', sp: 6, target: 'enemy', type: 'ice', stat: 'mag', power: 1.3, status: { id: 'frost', chance: 0.5, turns: 3 }, desc: 'Biting cold that may slow a foe (Ice).', fx: 'ice' },
  hail: { id: 'hail', name: 'Hailstorm', sp: 11, target: 'randomEnemies', type: 'ice', stat: 'mag', power: 0.7, hits: 4, desc: 'Four hailstones at random foes (Ice).', fx: 'ice' },
  glacierveil: { id: 'glacierveil', name: 'Glacier Veil', sp: 12, target: 'allAllies', buff: { id: 'defUp', turns: 3 }, desc: 'A veil of ice raises the party\'s defense for 3 turns.', fx: 'ice' },
  whiteout: { id: 'whiteout', name: 'Whiteout', sp: 22, target: 'allEnemies', type: 'ice', stat: 'mag', power: 1.4, status: { id: 'frost', chance: 0.4, turns: 3 }, desc: 'A howling blizzard; may slow every foe (Ice).', fx: 'ice' },
  purify: { id: 'purify', name: 'Purify', sp: 8, target: 'allAllies', cureAll: true, heal: 0.5, desc: 'Cures every ailment of the party and restores a little HP.', fx: 'heal' },
  sanctuary: { id: 'sanctuary', name: 'Sanctuary', sp: 12, target: 'allAllies', buff: { id: 'regen', turns: 4 }, desc: 'The party regains HP every turn for 4 turns.', fx: 'heal' },
  radiance: { id: 'radiance', name: 'Radiance', sp: 16, target: 'allEnemies', type: 'light', stat: 'mag', power: 1.3, status: { id: 'blind', chance: 0.3, turns: 2 }, desc: 'Blinding holy light on every foe (Light).', fx: 'light' },
  dawnchorus: { id: 'dawnchorus', name: 'Dawn Chorus', sp: 26, target: 'allAllies', revive: 0.3, heal: 1.0, desc: 'Raises every fallen ally (30% HP) and heals the party.', fx: 'light' },
  steal: { id: 'steal', name: 'Pilfer', sp: 3, target: 'enemy', type: 'sword', stat: 'phys', power: 0.8, steal: true, desc: 'A quick cut that steals an item or some gold (Sword).', fx: 'slash' },
  sleepdart: { id: 'sleepdart', name: 'Sleep Dart', sp: 6, target: 'enemy', type: 'sword', stat: 'phys', power: 0.5, status: { id: 'sleep', chance: 0.65, turns: 3 }, desc: 'A drugged dart; likely to put a foe to sleep (Sword).', fx: 'poison' },
  silencestrike: { id: 'silencestrike', name: 'Hush Strike', sp: 8, target: 'enemy', type: 'sword', stat: 'phys', power: 1.1, status: { id: 'silence', chance: 0.6, turns: 3 }, desc: 'A strike to the throat; may silence (Sword).', fx: 'slash' },
  shadowrend: { id: 'shadowrend', name: 'Shadowrend', sp: 18, target: 'enemy', type: 'sword', stat: 'phys', power: 1.4, hits: 2, pierce: 1, desc: 'Two cuts from the shadows; breaks 1 extra shield each (Sword).', fx: 'dark' },
  // ---- ultimates: the end of each hero's personal story (Story/Quests.json; learned through the ink `learn` external)
  sunsunder: { id: 'sunsunder', name: 'Sunsunder', sp: 30, target: 'enemy', type: 'light', stat: 'phys', power: 3.4, pierce: 2, desc: 'The Oathblade\'s answer: a cut of noon light that breaks 2 extra shields (Light).', fx: 'light' },
  tidevow: { id: 'tidevow', name: 'Vow of the Tide', sp: 30, target: 'allAllies', heal: 2.6, cureAll: true, buffs: [{ id: 'regen', turns: 4 }, { id: 'defUp', turns: 3 }], desc: 'Heals and cures the whole party, then keeps mending it (4 turns) and raises its defense.', fx: 'heal' },
  skypiercer: { id: 'skypiercer', name: 'Skypiercer', sp: 28, target: 'randomEnemies', type: 'bow', stat: 'phys', power: 0.95, hits: 5, pierce: 1, desc: 'Five arrows that fall like a storm from above; each breaks 1 extra shield (Bow).', fx: 'arrow' },
  starfall: { id: 'starfall', name: 'Starfall Lantern', sp: 34, target: 'allEnemies', type: 'light', stat: 'mag', power: 1.9, pierce: 1, desc: 'The lighthouse\'s flame, called down as falling stars on every foe (Light).', fx: 'light' },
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
  slam: { id: 'slam', name: 'Slam', sp: 0, target: 'enemy', stat: 'phys', power: 1.1, status: { id: 'stun', chance: 0.25, turns: 1 }, desc: '', fx: 'slash' },
  dive: { id: 'dive', name: 'Diving Talons', sp: 0, target: 'enemy', stat: 'phys', power: 1.3, desc: '', fx: 'wind' },
  spark: { id: 'spark', name: 'Static Spark', sp: 0, target: 'enemy', stat: 'mag', power: 1.2, status: { id: 'stun', chance: 0.2, turns: 1 }, desc: '', fx: 'light' },
  pinch: { id: 'pinch', name: 'Iron Pincer', sp: 0, target: 'enemy', stat: 'phys', power: 1.4, status: { id: 'defDown', chance: 0.3, turns: 2 }, desc: '', fx: 'slash' },
  lullaby: { id: 'lullaby', name: 'Croaking Lullaby', sp: 0, target: 'allEnemies', status: { id: 'sleep', chance: 0.35, turns: 2 }, desc: '', fx: 'poison' },
  venomfang: { id: 'venomfang', name: 'Venom Fang', sp: 0, target: 'enemy', stat: 'phys', power: 1.0, status: { id: 'poison', chance: 0.6, turns: 3 }, desc: '', fx: 'poison' },
  thornlash: { id: 'thornlash', name: 'Thorn Lash', sp: 0, target: 'allEnemies', stat: 'phys', power: 0.7, desc: '', fx: 'slash' },
  hex: { id: 'hex', name: 'Hushing Hex', sp: 0, target: 'enemy', stat: 'mag', power: 0.6, status: { id: 'silence', chance: 0.5, turns: 3 }, desc: '', fx: 'dark' },
  chillspore: { id: 'chillspore', name: 'Chill Spores', sp: 0, target: 'enemy', stat: 'mag', power: 0.8, status: { id: 'frost', chance: 0.5, turns: 3 }, desc: '', fx: 'ice' },
  chill: { id: 'chill', name: 'Rime Touch', sp: 0, target: 'enemy', stat: 'mag', power: 1.1, status: { id: 'frost', chance: 0.35, turns: 3 }, desc: '', fx: 'ice' },
  flamebreath: { id: 'flamebreath', name: 'Flame Breath', sp: 0, target: 'enemy', stat: 'mag', power: 1.1, status: { id: 'burn', chance: 0.4, turns: 3 }, desc: '', fx: 'fire' },
  shieldwall: { id: 'shieldwall', name: 'Shield Wall', sp: 0, target: 'self', buff: { id: 'defUp', turns: 3 }, desc: '', fx: 'buff' },
  blinddust: { id: 'blinddust', name: 'Wing Dust', sp: 0, target: 'enemy', stat: 'mag', power: 0.5, status: { id: 'blind', chance: 0.5, turns: 3 }, desc: '', fx: 'wind' },
  whirlpool: { id: 'whirlpool', name: 'Whirlpool', sp: 0, target: 'allEnemies', stat: 'mag', power: 0.8, status: { id: 'frost', chance: 0.2, turns: 2 }, desc: '', fx: 'ice' },
  featherstorm: { id: 'featherstorm', name: 'Feather Storm', sp: 0, target: 'allEnemies', stat: 'mag', power: 0.6, drainBp: 1, desc: '', fx: 'wind' },
  webshot: { id: 'webshot', name: 'Silk Snare', sp: 0, target: 'enemy', stat: 'phys', power: 0.5, status: { id: 'webbed', chance: 0.8, turns: 2 }, desc: '', fx: 'poison' },
  // charged moves: announced one turn ahead (EnemyDef.charge); a Break before they land cancels them
  landslide: { id: 'landslide', name: 'Landslide', sp: 0, target: 'allEnemies', stat: 'phys', power: 1.7, desc: '', fx: 'slash' },
  cleave: { id: 'cleave', name: 'Ashen Cleave', sp: 0, target: 'enemy', stat: 'phys', power: 2.6, desc: '', fx: 'dark' },
  tidalcrash: { id: 'tidalcrash', name: 'Tidal Crash', sp: 0, target: 'allEnemies', stat: 'mag', power: 1.6, desc: '', fx: 'ice' },
  skyfall: { id: 'skyfall', name: 'Skyfall Dive', sp: 0, target: 'enemy', stat: 'phys', power: 2.4, status: { id: 'stun', chance: 0.6, turns: 1 }, desc: '', fx: 'wind' },
  venomburst: { id: 'venomburst', name: 'Venom Burst', sp: 0, target: 'allEnemies', stat: 'mag', power: 1.3, status: { id: 'poison', chance: 0.6, turns: 4 }, desc: '', fx: 'poison' },
  eclipse: { id: 'eclipse', name: 'Eclipse Blade', sp: 0, target: 'allEnemies', stat: 'phys', power: 1.6, desc: '', fx: 'dark' },
  brinespit: { id: 'brinespit', name: 'Brine Spit', sp: 0, target: 'enemy', stat: 'mag', power: 1.1, status: { id: 'defDown', chance: 0.35, turns: 2 }, desc: '', fx: 'ice' },
  sting: { id: 'sting', name: 'Glowing Sting', sp: 0, target: 'enemy', stat: 'mag', power: 0.9, status: { id: 'sleep', chance: 0.2, turns: 2 }, desc: '', fx: 'light' },
  anchor: { id: 'anchor', name: 'Drowned Anchor', sp: 0, target: 'enemy', stat: 'phys', power: 1.5, status: { id: 'frost', chance: 0.3, turns: 2 }, desc: '', fx: 'slash' },
  frostfang: { id: 'frostfang', name: 'Frost Fang', sp: 0, target: 'enemy', stat: 'phys', power: 1.3, status: { id: 'frost', chance: 0.35, turns: 2 }, desc: '', fx: 'ice' },
  icebreath: { id: 'icebreath', name: 'Frozen Breath', sp: 0, target: 'allEnemies', stat: 'mag', power: 0.9, status: { id: 'frost', chance: 0.3, turns: 2 }, desc: '', fx: 'ice' },
  gravechill: { id: 'gravechill', name: 'Grave Chill', sp: 0, target: 'allEnemies', stat: 'mag', power: 0.8, status: { id: 'atkDown', chance: 0.3, turns: 2 }, desc: '', fx: 'dark' },
  moonblade: { id: 'moonblade', name: 'Moonlit Blade', sp: 0, target: 'enemy', stat: 'phys', power: 1.6, status: { id: 'blind', chance: 0.3, turns: 2 }, desc: '', fx: 'dark' },
  bloom: { id: 'bloom', name: 'Thaw Bloom', sp: 0, target: 'self', buff: { id: 'regen', turns: 3 }, desc: '', fx: 'heal' },
  scorch: { id: 'scorch', name: 'Midsummer Glare', sp: 0, target: 'allEnemies', stat: 'mag', power: 1.1, status: { id: 'burn', chance: 0.35, turns: 3 }, desc: '', fx: 'fire' },
  leaffall: { id: 'leaffall', name: 'Falling Leaves', sp: 0, target: 'randomEnemies', stat: 'phys', power: 0.6, hits: 4, desc: '', fx: 'wind' },
  deepwinter: { id: 'deepwinter', name: 'Deep Winter', sp: 0, target: 'allEnemies', stat: 'mag', power: 1.0, status: { id: 'frost', chance: 0.4, turns: 3 }, desc: '', fx: 'ice' },
  // charged moves (phase 4)
  avalanche: { id: 'avalanche', name: 'Avalanche', sp: 0, target: 'allEnemies', stat: 'phys', power: 1.8, status: { id: 'frost', chance: 0.3, turns: 2 }, desc: '', fx: 'ice' },
  glacialroar: { id: 'glacialroar', name: 'Glacial Roar', sp: 0, target: 'allEnemies', stat: 'mag', power: 1.7, status: { id: 'frost', chance: 0.5, turns: 3 }, desc: '', fx: 'ice' },
  moonfall: { id: 'moonfall', name: 'Moonfall', sp: 0, target: 'allEnemies', stat: 'phys', power: 1.7, desc: '', fx: 'dark' },
  yearsend: { id: 'yearsend', name: 'The Year\'s End', sp: 0, target: 'allEnemies', stat: 'mag', power: 2.2, drainBp: 1, desc: '', fx: 'dark' },
  ashnova: { id: 'ashnova', name: 'Ash Nova', sp: 0, target: 'allEnemies', stat: 'mag', power: 1.9, desc: '', fx: 'fire' },
};

// ---------------------------------------------------------------- passives
export interface PassiveDef { id: string; name: string; desc: string }
export const PASSIVES: Record<string, PassiveDef> = {
  vigor: { id: 'vigor', name: 'Vigor', desc: '+10% max HP.' },
  focus: { id: 'focus', name: 'Deep Focus', desc: '+15% max SP.' },
  endure: { id: 'endure', name: 'Last Stand', desc: 'Once per battle, survive a fatal blow with 1 HP.' },
  meditate: { id: 'meditate', name: 'Meditation', desc: 'Restores 4% SP at the start of each turn.' },
  statusward: { id: 'statusward', name: 'Steadfast', desc: 'Halves the chance of being afflicted by ailments.' },
  firststrike: { id: 'firststrike', name: 'First Strike', desc: 'Acts first in the opening round.' },
  shieldbreaker: { id: 'shieldbreaker', name: 'Shieldbreaker', desc: 'Weakness hits have a 25% chance to break an extra shield.' },
  elementalist: { id: 'elementalist', name: 'Elementalist', desc: '+15% Fire, Ice, Light and Wind damage.' },
  counter: { id: 'counter', name: 'Counter', desc: '30% chance to strike back when hit by a physical attack.' },
  evasion: { id: 'evasion', name: 'Fleetfoot', desc: '15% chance to dodge physical attacks.' },
  weakhunter: { id: 'weakhunter', name: 'Weakness Hunter', desc: '+20% damage when striking a weakness.' },
  bpsaver: { id: 'bpsaver', name: 'BP Saver', desc: '30% chance that a Boost costs no BP.' },
  regen: { id: 'regen', name: 'Lantern Warmth', desc: 'Restores 4% HP at the start of each turn.' },
  nightowl: { id: 'nightowl', name: 'Night Owl', desc: '+20% damage after dark.' },
};
/** passive slots by level: 1 at level 1, then 8, 15 and 22 */
export const passiveSlots = (level: number) => 1 + (level >= 8 ? 1 : 0) + (level >= 15 ? 1 : 0) + (level >= 22 ? 1 : 0);

// ---------------------------------------------------------------- Lantern Crests (secondary jobs)
export interface CrestDef {
  id: string;
  name: string;
  /** the job it teaches */
  job: string;
  /** a second weapon type for Attack */
  weapon: DamageType;
  /** [skill id, total JP needed] (the first one is learned at once) */
  skills: [string, number][];
  /** learned when the crest is mastered (all of its JP) */
  passive: string;
  masterJp: number;
  /** stat bonus while equipped */
  bonus: Partial<Stats>;
  /** UI colour (hex) */
  color: string;
  desc: string;
}
const CREST_JP: number[] = [0, 40, 110, 220];
const crest = (o: Omit<CrestDef, 'skills' | 'masterJp'> & { skills: string[] }): CrestDef => ({ ...o, skills: o.skills.map((s, i) => [s, CREST_JP[i]]), masterJp: 350 });
export const CRESTS: Record<string, CrestDef> = {
  bulwark: crest({ id: 'bulwark', name: 'Crest of the Bulwark', job: 'Guardian', weapon: 'sword', skills: ['shieldbash', 'provoke', 'ironwill', 'bastion'], passive: 'counter', bonus: { hp: 30, def: 4 }, color: '#d8b060', desc: 'The oath of the castle guard: stand in front, strike back.' }),
  frost: crest({ id: 'frost', name: 'Crest of the Frost', job: 'Rimeweaver', weapon: 'staff', skills: ['frostbite', 'hail', 'glacierveil', 'whiteout'], passive: 'bpsaver', bonus: { mag: 4, sp: 10 }, color: '#8ad0ff', desc: 'Winter\'s patience: slow the foe, shield the friend.' }),
  gale: crest({ id: 'gale', name: 'Crest of the Gale', job: 'Windrunner', weapon: 'bow', skills: ['quickshot', 'blindingdust', 'tailwind', 'tempest'], passive: 'evasion', bonus: { spd: 4, atk: 2 }, color: '#9ae0a0', desc: 'Run with the hill wind and never be where the blow lands.' }),
  shade: crest({ id: 'shade', name: 'Crest of the Shade', job: 'Nightblade', weapon: 'sword', skills: ['steal', 'sleepdart', 'silencestrike', 'shadowrend'], passive: 'nightowl', bonus: { spd: 3, atk: 3 }, color: '#a890d8', desc: 'The lamplighters\' night watch: quiet hands, quick knives.' }),
  ember: crest({ id: 'ember', name: 'Crest of the Ember', job: 'Pyromancer', weapon: 'book', skills: ['kindle', 'smolder', 'flare', 'inferno'], passive: 'weakhunter', bonus: { mag: 5 }, color: '#ff9a50', desc: 'The first flame of the Lamplighters, kept in the castle forge.' }),
  dawn: crest({ id: 'dawn', name: 'Crest of the Dawn', job: 'Lightbearer', weapon: 'book', skills: ['purify', 'sanctuary', 'radiance', 'dawnchorus'], passive: 'regen', bonus: { mag: 3, def: 2, sp: 8 }, color: '#fff0a0', desc: 'Morning after the longest night: mend, cleanse, rise.' }),
};

// ---------------------------------------------------------------- Lantern Link (duo attacks)
export interface LinkDef {
  id: string;
  name: string;
  /** the two heroes (either may start it) */
  pair: [string, string];
  target: 'enemy' | 'allEnemies';
  type: DamageType;
  /** power on the sum of both heroes' ATK (phys) / MAG (mag) / their best of each (mixed) */
  stat: 'phys' | 'mag' | 'mixed';
  power: number;
  pierce: number;
  /** party heal (share of each max HP) after the hit */
  healParty?: number;
  cureParty?: boolean;
  buffParty?: { id: StatusId; turns: number };
  status?: { id: StatusId; chance: number; turns: number };
  desc: string;
  fx: SkillDef['fx'];
}
export const LINKS: LinkDef[] = [
  { id: 'sanctified', name: 'Sanctified Blade', pair: ['alden', 'mira'], target: 'enemy', type: 'light', stat: 'mixed', power: 2.0, pierce: 2, healParty: 0.2, desc: 'Mira blesses Alden\'s blade: a holy cut (Light) that heals the party.', fx: 'light' },
  { id: 'falcon', name: 'Falcon Charge', pair: ['alden', 'kael'], target: 'allEnemies', type: 'sword', stat: 'phys', power: 1.15, pierce: 1, desc: 'Kael\'s arrows open the way for Alden\'s charge through every foe (Sword).', fx: 'slash' },
  { id: 'lanterninferno', name: 'Lantern Inferno', pair: ['alden', 'vivienne'], target: 'allEnemies', type: 'fire', stat: 'mixed', power: 1.2, pierce: 1, status: { id: 'burn', chance: 0.5, turns: 3 }, desc: 'Vivienne sets Alden\'s sweep alight: fire on every foe.', fx: 'fire' },
  { id: 'galemercy', name: 'Gale of Mercy', pair: ['mira', 'kael'], target: 'allEnemies', type: 'wind', stat: 'mixed', power: 0.95, pierce: 1, healParty: 0.3, cureParty: true, desc: 'A healing wind for friends, a cutting one for foes (Wind).', fx: 'wind' },
  { id: 'starlit', name: 'Starlit Requiem', pair: ['mira', 'vivienne'], target: 'allEnemies', type: 'light', stat: 'mag', power: 1.1, pierce: 1, buffParty: { id: 'defUp', turns: 3 }, desc: 'Two voices, one hymn of starlight (Light); raises the party\'s defense.', fx: 'light' },
  { id: 'frostfire', name: 'Frostfire Volley', pair: ['kael', 'vivienne'], target: 'enemy', type: 'ice', stat: 'mixed', power: 2.3, pierce: 2, status: { id: 'frost', chance: 0.7, turns: 3 }, desc: 'Vivienne frosts Kael\'s arrowheads: one piercing shot (Ice).', fx: 'ice' },
];
export const linkOf = (a: string, b: string) => LINKS.find((l) => (l.pair[0] === a && l.pair[1] === b) || (l.pair[0] === b && l.pair[1] === a)) ?? null;

/** material = forging / cooking ingredients and fish (sold, not used) */
export type ItemKind = 'consumable' | 'weapon' | 'armor' | 'accessory' | 'key' | 'material';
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
  /** cures every ailment (Data.AILMENTS) */
  cureAll?: boolean;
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
  remedy: I({ id: 'remedy', name: 'Lamplight Remedy', kind: 'consumable', price: 70, cureAll: true, heal: 40, desc: 'Cures every ailment and restores 40 HP.' }),
  lanternoil: I({ id: 'lanternoil', name: 'Lantern Oil', kind: 'consumable', price: 180, heal: 150, all: true, desc: 'Restores 150 HP to the whole party.' }),
  smoke: I({ id: 'smoke', name: 'Smoke Bomb', kind: 'consumable', price: 40, escape: true, desc: 'A sure escape from battle (not from bosses).' }),
  // weapons
  woodsword: I({ id: 'woodsword', name: 'Oak Sword', kind: 'weapon', weaponType: 'sword', price: 30, bonus: { atk: 4 }, desc: 'Alden\'s practice sword.' }),
  ironsword: I({ id: 'ironsword', name: 'Iron Sword', kind: 'weapon', weaponType: 'sword', price: 240, bonus: { atk: 10 }, desc: 'Iron forged in the village smithy.' }),
  hollowblade: I({ id: 'hollowblade', name: 'Hollowhelm\'s Oath', kind: 'weapon', weaponType: 'sword', price: 0, bonus: { atk: 23, spd: 2 }, desc: 'The blade of a knight who kept his watch for three hundred years.' }),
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
  silkmantle: I({ id: 'silkmantle', name: 'Weaver\'s Mantle', kind: 'armor', price: 0, bonus: { def: 16, mag: 8 }, desc: 'Spider silk finer than any loom\'s, tougher than mail.' }),
  ashguard: I({ id: 'ashguard', name: 'Warden Plate', kind: 'armor', price: 0, bonus: { def: 20, hp: 40 }, desc: 'Ancient armor found in the ruins.' }),
  // accessories
  charm: I({ id: 'charm', name: 'Cloud Charm', kind: 'accessory', price: 120, bonus: { hp: 40 }, desc: '+40 max HP.' }),
  ring: I({ id: 'ring', name: 'Wind Ring', kind: 'accessory', price: 200, bonus: { spd: 5 }, desc: '+5 Speed.' }),
  amulet: I({ id: 'amulet', name: 'Amber Amulet', kind: 'accessory', price: 160, bonus: { def: 5, mag: 3 }, desc: '+5 DEF, +3 MAG.' }),
  fireflycharm: I({ id: 'fireflycharm', name: 'Firefly Charm', kind: 'accessory', price: 0, bonus: { sp: 20, mag: 4 }, desc: '+20 SP, +4 MAG.' }),
  naturalist: I({ id: 'naturalist', name: 'Naturalist\'s Badge', kind: 'accessory', price: 0, bonus: { atk: 3, mag: 3, spd: 2 }, desc: 'Half of the Monster Notes complete. +3 ATK, +3 MAG, +2 SPD.' }),
  silverscale: I({ id: 'silverscale', name: 'Silverscale Charm', kind: 'accessory', price: 0, bonus: { def: 6, mag: 6, sp: 20 }, desc: 'A scale of Old Silvergill, cool as the river. +6 DEF, +6 MAG, +20 SP.' }),
  galefeather: I({ id: 'galefeather', name: 'Galecrest Plume', kind: 'accessory', price: 0, bonus: { spd: 8, atk: 4 }, desc: 'Light as the hill wind. +8 SPD, +4 ATK.' }),
  monocle: I({ id: 'monocle', name: 'Hunter\'s Monocle', kind: 'accessory', price: 0, bonus: { hp: 30, atk: 6, mag: 6, spd: 4 }, desc: 'Every Monster Notes page complete. +30 HP, +6 ATK, +6 MAG, +4 SPD.' }),
  // key items
  hairpin: I({ id: 'hairpin', name: 'Silver Hairpin', kind: 'key', price: 0, desc: 'The hairpin Old Agnes dropped.' }),
  moss: I({ id: 'moss', name: 'Glowmoss Stone', kind: 'key', price: 0, desc: 'A stone furred with glowing moss. The smith needs these.' }),
  firefly: I({ id: 'firefly', name: 'Firefly Jar', kind: 'key', price: 0, desc: 'A glass jar full of fireflies.' }),
  seal: I({ id: 'seal', name: 'Lantern Seal', kind: 'key', price: 0, desc: 'The seal of the Lamplighters; it opens the sealed ruins.' }),
  // ---- v1.3: forging materials (dropped by monsters; Gorm forges with them, Bram cooks the herbs)
  slimegel: I({ id: 'slimegel', name: 'Slime Gel', kind: 'material', price: 8, desc: 'Cool, wobbly gel. Gorm tempers blades in it.' }),
  shell: I({ id: 'shell', name: 'Hard Shell', kind: 'material', price: 14, desc: 'A beetle or crab shell, hard as horn.' }),
  pelt: I({ id: 'pelt', name: 'Wolf Pelt', kind: 'material', price: 16, desc: 'Thick grey fur for grips and cloaks.' }),
  feather: I({ id: 'feather', name: 'Hawk Feather', kind: 'material', price: 14, desc: 'A long flight feather that hums in the wind.' }),
  duskwing: I({ id: 'duskwing', name: 'Dusk Wing', kind: 'material', price: 18, desc: 'A leathery bat wing, light and tough.' }),
  herb: I({ id: 'herb', name: 'Wild Herbs', kind: 'material', price: 6, desc: 'Fragrant leaves and caps. Bram cooks with them.' }),
  wispmote: I({ id: 'wispmote', name: 'Wisp Mote', kind: 'material', price: 30, desc: 'A spark of a will-o-wisp that never quite goes out.' }),
  ironore: I({ id: 'ironore', name: 'Old Iron', kind: 'material', price: 34, desc: 'Iron from a fallen sentinel, still sound.' }),
  emberstone: I({ id: 'emberstone', name: 'Ember Stone', kind: 'material', price: 40, desc: 'A stone that glows like forge coals.' }),
  heartwood: I({ id: 'heartwood', name: 'Heartwood', kind: 'material', price: 45, desc: 'The living core of a moss golem.' }),
  // ---- v1.3: fish (Silvermere; Fishing.ts, FISH below)
  minnow: I({ id: 'minnow', name: 'Silver Minnow', kind: 'material', price: 6, desc: 'Small and quick. Good in a stew.' }),
  perch: I({ id: 'perch', name: 'River Perch', kind: 'material', price: 14, desc: 'Striped and spiny, sweet when fried.' }),
  trout: I({ id: 'trout', name: 'Rainbow Trout', kind: 'material', price: 22, desc: 'It shimmers in every colour of a rainbow.' }),
  pike: I({ id: 'pike', name: 'Old Pike', kind: 'material', price: 40, desc: 'A long-jawed hunter of the dawn and dusk shallows.' }),
  eel: I({ id: 'eel', name: 'Night Eel', kind: 'material', price: 34, desc: 'It only bites after dark.' }),
  stormwhisker: I({ id: 'stormwhisker', name: 'Stormwhisker', kind: 'material', price: 48, desc: 'A catfish that rises in heavy rain.' }),
  carp: I({ id: 'carp', name: 'Golden Carp', kind: 'material', price: 60, desc: 'Fat, golden and lucky - or so the anglers say.' }),
  frostchar: I({ id: 'frostchar', name: 'Frostscale Char', kind: 'material', price: 55, desc: 'Found under the winter ice of the deep pool.' }),
  moonfin: I({ id: 'moonfin', name: 'Moonfin', kind: 'material', price: 90, desc: 'Its fins glow faintly, like moonlight on water.' }),
  oldboot: I({ id: 'oldboot', name: 'Old Boot', kind: 'material', price: 1, desc: 'Not a fish.' }),
  // ---- v1.3: forged equipment (Gorm, FORGE_RECIPES)
  shellbreaker: I({ id: 'shellbreaker', name: 'Shellbreaker', kind: 'weapon', weaponType: 'sword', price: 0, bonus: { atk: 15, def: 2 }, desc: 'A heavy blade with a shell-plated guard.' }),
  galestring: I({ id: 'galestring', name: 'Gale-string Bow', kind: 'weapon', weaponType: 'bow', price: 0, bonus: { atk: 15, spd: 3 }, desc: 'Fletched with hawk feathers; arrows ride the wind.' }),
  wispwood: I({ id: 'wispwood', name: 'Wispwood Staff', kind: 'weapon', weaponType: 'staff', price: 0, bonus: { mag: 15, atk: 5, sp: 5 }, desc: 'A little wisp light lives in its crook.' }),
  emberscript: I({ id: 'emberscript', name: 'Emberscript', kind: 'weapon', weaponType: 'book', price: 0, bonus: { mag: 17 }, desc: 'Its letters are written in ember ink and never cool.' }),
  peltcloak: I({ id: 'peltcloak', name: 'Wolfpelt Cloak', kind: 'armor', price: 0, bonus: { def: 11, spd: 1 }, desc: 'Warm, light, and smells only a little of wolf.' }),
  heartguard: I({ id: 'heartguard', name: 'Heartwood Guard', kind: 'accessory', price: 0, bonus: { hp: 50, def: 4 }, desc: 'A charm of living wood. +50 HP, +4 DEF.' }),
  // ---- v1.3: the Lantern Festival (end of autumn)
  candyapple: I({ id: 'candyapple', name: 'Candied Apple', kind: 'consumable', price: 30, heal: 140, cure: true, desc: 'A festival treat: restores 140 HP and cures poison.' }),
  festivalcharm: I({ id: 'festivalcharm', name: 'Festival Lantern', kind: 'accessory', price: 400, bonus: { hp: 20, sp: 10, atk: 2, mag: 2, spd: 2 }, desc: 'A paper lantern charm from the festival stalls. A little of everything.' }),
  skylantern: I({ id: 'skylantern', name: 'Sky Lantern', kind: 'consumable', price: 90, sp: 40, all: true, desc: 'Its warm light restores 40 SP to the whole party.' }),
  luckyhook: I({ id: 'luckyhook', name: 'Wendel\'s Lucky Hook', kind: 'accessory', price: 0, bonus: { spd: 4, atk: 2 }, desc: 'Old Wendel\'s brass hook, worn smooth. +4 SPD, +2 ATK.' }),
  // ---- phase 4: Saltmere, Frostpeak, the Undercroft
  seasalt: I({ id: 'seasalt', name: 'Sea Salt', kind: 'material', price: 10, desc: 'Coarse grey salt from the Saltmere pans. Cooks and smiths both want it.' }),
  seascale: I({ id: 'seascale', name: 'Serpent Scale', kind: 'material', price: 38, desc: 'A blue-green scale that never quite dries.' }),
  frostpelt: I({ id: 'frostpelt', name: 'Frost Pelt', kind: 'material', price: 36, desc: 'White fur of a pass wolf, warm as a hearth.' }),
  iceheart: I({ id: 'iceheart', name: 'Ice Heart', kind: 'material', price: 60, desc: 'The core of a glacier golem; it does not melt in the hand.' }),
  graveiron: I({ id: 'graveiron', name: 'Oath Iron', kind: 'material', price: 55, desc: 'Iron from the arms of the Order\'s sworn dead.' }),
  pearl: I({ id: 'pearl', name: 'Brine Pearl', kind: 'material', price: 80, desc: 'A pearl the colour of a winter sea.' }),
  // sea / ice fish
  herring: I({ id: 'herring', name: 'Silver Herring', kind: 'material', price: 8, desc: 'The fish every Saltmere table knows.' }),
  mackerel: I({ id: 'mackerel', name: 'Tiger Mackerel', kind: 'material', price: 18, desc: 'Striped and fast, best grilled with salt.' }),
  seabream: I({ id: 'seabream', name: 'Red Sea Bream', kind: 'material', price: 34, desc: 'A festive fish with a rosy sheen.' }),
  lanternfish: I({ id: 'lanternfish', name: 'Lanternfish', kind: 'material', price: 52, desc: 'A little light swims in its forehead. Only at night.' }),
  stormcod: I({ id: 'stormcod', name: 'Storm Cod', kind: 'material', price: 46, desc: 'Big, grey and stubborn; it bites when the sea is rough.' }),
  kingcrab: I({ id: 'kingcrab', name: 'Tide King Crab', kind: 'material', price: 70, desc: 'Not a fish either, but nobody complains.' }),
  icegrayling: I({ id: 'icegrayling', name: 'Ice Grayling', kind: 'material', price: 30, desc: 'Its sail-like fin shines like frost.' }),
  snowtrout: I({ id: 'snowtrout', name: 'Snow Trout', kind: 'material', price: 44, desc: 'Pale and sweet, caught through the lake ice.' }),
  mirrorpike: I({ id: 'mirrorpike', name: 'Mirror Pike', kind: 'material', price: 95, desc: 'Its scales reflect like the frozen lake itself.' }),
  // shops / chests
  sailorsale: I({ id: 'sailorsale', name: 'Sailor\'s Grog', kind: 'consumable', price: 110, heal: 320, cure: true, desc: 'Restores 320 HP and cures poison. Not for the young.' }),
  warmbroth: I({ id: 'warmbroth', name: 'Lodge Broth', kind: 'consumable', price: 95, sp: 60, desc: 'Restores 60 SP to one ally.' }),
  elixir: I({ id: 'elixir', name: 'Lamplighter\'s Elixir', kind: 'consumable', price: 600, heal: 9999, sp: 999, desc: 'Fully restores one ally\'s HP and SP.' }),
  cutlass: I({ id: 'cutlass', name: 'Harbour Cutlass', kind: 'weapon', weaponType: 'sword', price: 520, bonus: { atk: 17, spd: 2 }, desc: 'A sailor\'s blade, light and quick.' }),
  coralstaff: I({ id: 'coralstaff', name: 'Coral Staff', kind: 'weapon', weaponType: 'staff', price: 500, bonus: { mag: 16, atk: 5 }, desc: 'Red coral bound in silver.' }),
  whalebow: I({ id: 'whalebow', name: 'Whalebone Bow', kind: 'weapon', weaponType: 'bow', price: 510, bonus: { atk: 16, spd: 3 }, desc: 'Strung with sinew; it never warps in the damp.' }),
  tidebook: I({ id: 'tidebook', name: 'Book of Tides', kind: 'weapon', weaponType: 'book', price: 560, bonus: { mag: 18, sp: 5 }, desc: 'A sea-chart that is also a spellbook.' }),
  oilskin: I({ id: 'oilskin', name: 'Oilskin Coat', kind: 'armor', price: 460, bonus: { def: 16, hp: 20 }, desc: 'Waxed sailcloth over a padded coat.' }),
  furcoat: I({ id: 'furcoat', name: 'Frostfur Coat', kind: 'armor', price: 720, bonus: { def: 21, hp: 40 }, desc: 'Three pelts deep. The pass cannot reach you in it.' }),
  icepick: I({ id: 'icepick', name: 'Climber\'s Charm', kind: 'accessory', price: 480, bonus: { atk: 5, def: 5 }, desc: 'A tiny brass ice pick on a cord. +5 ATK, +5 DEF.' }),
  shellring: I({ id: 'shellring', name: 'Shell Ring', kind: 'accessory', price: 380, bonus: { mag: 6, sp: 15 }, desc: '+6 MAG, +15 SP.' }),
  oathblade: I({ id: 'oathblade', name: 'The Oathblade', kind: 'weapon', weaponType: 'sword', price: 0, bonus: { atk: 30, def: 4, spd: 2 }, desc: 'The sword the Order gave its first knight. It answers to a sworn hand.' }),
  tidebloomstaff: I({ id: 'tidebloomstaff', name: 'Tidebloom Staff', kind: 'weapon', weaponType: 'staff', price: 0, bonus: { mag: 27, atk: 8, sp: 20 }, desc: 'A staff that flowers at high tide.' }),
  skybow: I({ id: 'skybow', name: 'Wyrmcrown Bow', kind: 'weapon', weaponType: 'bow', price: 0, bonus: { atk: 28, spd: 6 }, desc: 'Cut from the crown of the Rimewyrm\'s peak; ice lives in its string.' }),
  starlantern: I({ id: 'starlantern', name: 'Lighthouse Codex', kind: 'weapon', weaponType: 'book', price: 0, bonus: { mag: 30, sp: 25 }, desc: 'Ysolde\'s logbook of the lighthouse, written in light.' }),
  moonmail: I({ id: 'moonmail', name: 'Moonlit Mail', kind: 'armor', price: 0, bonus: { def: 27, mag: 6, hp: 50 }, desc: 'The Keeper\'s armor, silver as the night it guarded.' }),
  seasonsheart: I({ id: 'seasonsheart', name: 'Heart of Seasons', kind: 'accessory', price: 0, bonus: { hp: 80, sp: 30, atk: 8, def: 8, mag: 8, spd: 6 }, desc: 'What was left of the Hollow Season: all four seasons at once.' }),
  tidebloom: I({ id: 'tidebloom', name: 'Tidebloom', kind: 'key', price: 0, desc: 'A sea flower that only opens at low tide. It cures brine fever.' }),
  lens: I({ id: 'lens', name: 'Lighthouse Lens', kind: 'key', price: 0, desc: 'A piece of the lighthouse\'s great lens.' }),
  bottle: I({ id: 'bottle', name: 'Message in a Bottle', kind: 'key', price: 0, desc: 'A sealed bottle with a rolled letter inside.' }),
  bell: I({ id: 'bell', name: 'Chapel Bell Clapper', kind: 'key', price: 0, desc: 'A heavy bronze clapper, green with salt.' }),
  letter: I({ id: 'letter', name: 'Sealed Letter', kind: 'key', price: 0, desc: 'A letter sealed with blue wax.' }),
  wyrmscale: I({ id: 'wyrmscale', name: 'Rimewyrm Scale', kind: 'key', price: 0, desc: 'Proof that the Rimewyrm has fallen.' }),
  wishcharm: I({ id: 'wishcharm', name: 'Wish Lantern Charm', kind: 'accessory', price: 0, bonus: { sp: 25, mag: 4 }, desc: 'Paper and gold leaf from a lantern that flew true. +25 SP, +4 MAG.' }),
};

/**
 * Upgrading a weapon at Gorm's forge (+1 .. +5): the cost of each level and what every level adds
 * (Life.forgeBonus: +10 % of each positive stat of the weapon per level, at least +1).
 */
export const FORGE_LEVELS: { gold: number; items: Record<string, number> }[] = [
  { gold: 80, items: { slimegel: 2 } },
  { gold: 160, items: { shell: 2, pelt: 1 } },
  { gold: 300, items: { feather: 2, duskwing: 2 } },
  { gold: 500, items: { ironore: 2, emberstone: 1 } },
  { gold: 800, items: { wispmote: 2, ironore: 2, emberstone: 2 } },
];
export const MAX_FORGE = FORGE_LEVELS.length;
/** New equipment Gorm forges from materials. */
export const FORGE_RECIPES: { id: string; gold: number; items: Record<string, number> }[] = [
  { id: 'shellbreaker', gold: 200, items: { shell: 3, ironore: 1 } },
  { id: 'galestring', gold: 200, items: { feather: 4, pelt: 1 } },
  { id: 'wispwood', gold: 220, items: { wispmote: 2, herb: 3 } },
  { id: 'emberscript', gold: 250, items: { emberstone: 2, duskwing: 2 } },
  { id: 'peltcloak', gold: 120, items: { pelt: 3, slimegel: 1 } },
  { id: 'heartguard', gold: 260, items: { heartwood: 1, herb: 2 } },
];

/**
 * Meals Bram cooks at the Golden Goose: a buff for the next `battles` battles (stat multipliers, an extra passive,
 * more EXP). learn: 'start' = known from the start, a fish id = learned by catching it, 'flag' = flag recipe_<id>.
 */
export interface MealDef {
  id: string;
  name: string;
  items: Record<string, number>;
  gold: number;
  battles: number;
  stats?: Partial<Record<StatKey, number>>;
  passive?: string;
  xp?: number;
  learn: 'start' | 'flag' | string;
  desc: string;
}
export const MEALS: Record<string, MealDef> = {
  herbbrew: { id: 'herbbrew', name: 'Herbal Brew', items: { herb: 2 }, gold: 10, battles: 5, passive: 'statusward', learn: 'start', desc: 'Bitter but bracing: halves the chance of ailments.' },
  riverstew: { id: 'riverstew', name: 'Riverside Stew', items: { minnow: 2, herb: 1 }, gold: 15, battles: 5, stats: { def: 0.1 }, passive: 'regen', learn: 'start', desc: 'DEF +10 % and a little HP back every turn.' },
  perchfry: { id: 'perchfry', name: 'Fried Perch', items: { perch: 1, herb: 1 }, gold: 15, battles: 5, stats: { spd: 0.1 }, xp: 0.1, learn: 'perch', desc: 'SPD +10 %, EXP +10 %.' },
  troutpie: { id: 'troutpie', name: 'Trout Pie', items: { trout: 1, herb: 1 }, gold: 20, battles: 5, stats: { atk: 0.1, hp: 0.05 }, learn: 'trout', desc: 'ATK +10 %, max HP +5 %.' },
  pikeroast: { id: 'pikeroast', name: 'Roast Pike', items: { pike: 1, herb: 2 }, gold: 25, battles: 6, stats: { mag: 0.12 }, passive: 'meditate', learn: 'pike', desc: 'MAG +12 % and a little SP back every turn.' },
  eelskewer: { id: 'eelskewer', name: 'Night Eel Skewers', items: { eel: 1 }, gold: 20, battles: 5, stats: { spd: 0.1 }, passive: 'nightowl', learn: 'eel', desc: 'SPD +10 %, and +20 % damage after dark.' },
  stormchowder: { id: 'stormchowder', name: 'Stormwhisker Chowder', items: { stormwhisker: 1, herb: 1 }, gold: 30, battles: 6, stats: { def: 0.08, mag: 0.08 }, passive: 'elementalist', learn: 'stormwhisker', desc: 'DEF / MAG +8 %, Fire / Ice / Light / Wind +15 %.' },
  carpfeast: { id: 'carpfeast', name: 'Golden Carp Feast', items: { carp: 1, herb: 2 }, gold: 40, battles: 6, stats: { hp: 0.08, atk: 0.08, def: 0.08, mag: 0.08, spd: 0.08 }, xp: 0.2, learn: 'carp', desc: 'Every stat +8 %, EXP +20 %.' },
  charbroth: { id: 'charbroth', name: 'Frostscale Broth', items: { frostchar: 1, herb: 1 }, gold: 30, battles: 6, stats: { hp: 0.12, def: 0.06 }, passive: 'endure', learn: 'frostchar', desc: 'Max HP +12 %, DEF +6 %, survive one fatal blow.' },
  moonfinsoup: { id: 'moonfinsoup', name: 'Moonfin Soup', items: { moonfin: 1 }, gold: 40, battles: 8, stats: { sp: 0.2, mag: 0.1 }, passive: 'weakhunter', learn: 'moonfin', desc: 'Max SP +20 %, MAG +10 %, +20 % damage on weaknesses.' },
  harvestpie: { id: 'harvestpie', name: 'Harvest Pie', items: { herb: 3 }, gold: 30, battles: 5, stats: { hp: 0.15 }, xp: 0.1, learn: 'flag', desc: 'The festival favourite: max HP +15 %, EXP +10 %.' },
  // ---- phase 4: sea and ice fish (the Salted Gull's kitchen cooks them too)
  saltherring: { id: 'saltherring', name: 'Salted Herring', items: { herring: 2, seasalt: 1 }, gold: 15, battles: 5, stats: { def: 0.1, sp: 0.1 }, learn: 'herring', desc: 'DEF +10 %, max SP +10 %.' },
  mackerelgrill: { id: 'mackerelgrill', name: 'Grilled Mackerel', items: { mackerel: 1, seasalt: 1 }, gold: 20, battles: 5, stats: { atk: 0.1, spd: 0.08 }, learn: 'mackerel', desc: 'ATK +10 %, SPD +8 %.' },
  breambake: { id: 'breambake', name: 'Salt-baked Bream', items: { seabream: 1, seasalt: 2 }, gold: 30, battles: 6, stats: { hp: 0.1, mag: 0.1 }, xp: 0.1, learn: 'seabream', desc: 'Max HP +10 %, MAG +10 %, EXP +10 %.' },
  lanternchowder: { id: 'lanternchowder', name: 'Lanternfish Chowder', items: { lanternfish: 1, herb: 1 }, gold: 30, battles: 6, stats: { mag: 0.12 }, passive: 'nightowl', learn: 'lanternfish', desc: 'MAG +12 %, and +20 % damage after dark.' },
  codpie: { id: 'codpie', name: 'Stormcod Pie', items: { stormcod: 1, herb: 1 }, gold: 30, battles: 6, stats: { hp: 0.1, def: 0.1 }, passive: 'regen', learn: 'stormcod', desc: 'Max HP / DEF +10 % and a little HP back every turn.' },
  crabboil: { id: 'crabboil', name: 'King Crab Boil', items: { kingcrab: 1, seasalt: 1, herb: 1 }, gold: 50, battles: 8, stats: { hp: 0.1, atk: 0.1, def: 0.1, mag: 0.1, spd: 0.1 }, xp: 0.25, learn: 'kingcrab', desc: 'Every stat +10 %, EXP +25 %.' },
  graylingsoup: { id: 'graylingsoup', name: 'Grayling Soup', items: { icegrayling: 1, herb: 1 }, gold: 20, battles: 5, stats: { def: 0.08 }, passive: 'statusward', learn: 'icegrayling', desc: 'DEF +8 %, halves the chance of ailments.' },
  snowtroutroast: { id: 'snowtroutroast', name: 'Snow Trout Roast', items: { snowtrout: 1, herb: 2 }, gold: 30, battles: 6, stats: { atk: 0.12, hp: 0.06 }, passive: 'firststrike', learn: 'snowtrout', desc: 'ATK +12 %, max HP +6 %, act first in the opening round.' },
  mirrorfeast: { id: 'mirrorfeast', name: 'Mirror Pike Feast', items: { mirrorpike: 1, herb: 2 }, gold: 60, battles: 8, stats: { sp: 0.2, mag: 0.15 }, passive: 'weakhunter', learn: 'mirrorpike', desc: 'Max SP +20 %, MAG +15 %, +20 % damage on weaknesses.' },
  hunterstew: { id: 'hunterstew', name: 'Hunter\'s Stew', items: { pelt: 1, herb: 2 }, gold: 20, battles: 5, stats: { atk: 0.12 }, passive: 'firststrike', learn: 'flag', desc: 'ATK +12 %, act first in the opening round.' },
};

/**
 * Fish of the Silvermere (Life.fishCandidates): where they bite (`river` banks, the `deep` pool under the bridge),
 * when (hours [from, to), wrapping midnight), in which weather / seasons, and how hard they fight (1 - 5).
 */
/** river banks, the deep pool under the bridge, the Saltmere piers, the holes in the Mirrorfrost ice */
export type FishSpot = 'river' | 'deep' | 'sea' | 'ice';
export interface FishDef {
  id: string;
  spots: FishSpot[];
  weight: number;
  difficulty: number;
  hours?: [number, number];
  weather?: string[];
  seasons?: string[];
  /** length range in cm (the record board at Wendel's) */
  size: [number, number];
}
export const FISH: Record<string, FishDef> = {
  minnow: { id: 'minnow', spots: ['river', 'deep'], weight: 10, difficulty: 1, size: [6, 12] },
  perch: { id: 'perch', spots: ['river'], weight: 7, difficulty: 2, size: [14, 30] },
  trout: { id: 'trout', spots: ['river'], weight: 5, difficulty: 3, hours: [5, 11], size: [24, 55] },
  pike: { id: 'pike', spots: ['river', 'deep'], weight: 3, difficulty: 4, hours: [17, 21], size: [50, 110] },
  eel: { id: 'eel', spots: ['river', 'deep'], weight: 4, difficulty: 3, hours: [20, 5], size: [40, 90] },
  stormwhisker: { id: 'stormwhisker', spots: ['deep'], weight: 6, difficulty: 4, weather: ['rain', 'storm'], size: [45, 100] },
  carp: { id: 'carp', spots: ['deep'], weight: 2, difficulty: 3, hours: [10, 16], weather: ['clear', 'cloudy'], size: [35, 80] },
  frostchar: { id: 'frostchar', spots: ['deep'], weight: 5, difficulty: 4, seasons: ['winter'], size: [30, 70] },
  moonfin: { id: 'moonfin', spots: ['deep'], weight: 1.2, difficulty: 5, hours: [22, 3], weather: ['clear'], seasons: ['autumn', 'winter'], size: [60, 120] },
  herring: { id: 'herring', spots: ['sea'], weight: 10, difficulty: 1, size: [15, 30] },
  mackerel: { id: 'mackerel', spots: ['sea'], weight: 7, difficulty: 2, hours: [5, 19], size: [25, 45] },
  seabream: { id: 'seabream', spots: ['sea'], weight: 4, difficulty: 3, hours: [6, 14], weather: ['clear', 'cloudy'], size: [25, 60] },
  lanternfish: { id: 'lanternfish', spots: ['sea'], weight: 4, difficulty: 4, hours: [20, 4], size: [10, 25] },
  stormcod: { id: 'stormcod', spots: ['sea'], weight: 6, difficulty: 4, weather: ['rain', 'storm', 'mist'], size: [60, 130] },
  kingcrab: { id: 'kingcrab', spots: ['sea'], weight: 1.2, difficulty: 5, hours: [0, 5], seasons: ['autumn', 'winter'], size: [40, 90] },
  icegrayling: { id: 'icegrayling', spots: ['ice'], weight: 10, difficulty: 2, size: [20, 45] },
  snowtrout: { id: 'snowtrout', spots: ['ice'], weight: 6, difficulty: 3, size: [30, 70] },
  mirrorpike: { id: 'mirrorpike', spots: ['ice'], weight: 1.5, difficulty: 5, hours: [21, 4], weather: ['clear', 'snow'], size: [70, 140] },
  oldboot: { id: 'oldboot', spots: ['river', 'deep', 'sea', 'ice'], weight: 1, difficulty: 1, size: [28, 30] },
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
  /** an optional boss guarding a lair in the field (Data.LAIRS) */
  mini?: boolean;
  actions?: number;
  /** JP for the party's crests (default: XP / 3) */
  jp?: number;
  /**
   * A big move announced one turn ahead: the turn it is chosen the foe only gathers its strength (`text`),
   * its next turn unleashes `skill` — unless it was broken in between, which cancels it.
   */
  charge?: { skill: string; chance: number; text: string };
  /**
   * Special rules: submerge = every other turn under water (only Bow, Ice and Wind reach it); stance = changes
   * its weaknesses every 3 rounds (sun / moon, starting with the time of day); tailwind = acts twice when the
   * weather feeds the wind or below half HP.
   */
  mech?: 'submerge' | 'stance' | 'tailwind' | 'seasons';
  stances?: { sun: DamageType[]; moon: DamageType[] };
}
export const ENEMIES: Record<string, EnemyDef> = {
  dewslime: { id: 'dewslime', name: 'Dew Slime', sheet: 'dewslime', size: 40, stats: { hp: 55, sp: 0, atk: 13, def: 5, mag: 6, spd: 6 }, shields: 2, weak: ['sword', 'fire'], xp: 9, gold: 6, drops: [['ricecake', 0.25], ['slimegel', 0.5]], moves: [['attack', 1]] },
  ashcap: { id: 'ashcap', name: 'Ashcap', sheet: 'ashcap', size: 40, stats: { hp: 75, sp: 0, atk: 14, def: 7, mag: 10, spd: 7 }, shields: 3, weak: ['fire', 'bow'], xp: 12, gold: 8, drops: [['antidote', 0.3], ['herb', 0.5]], moves: [['attack', 2], ['spore', 1]] },
  thornwolf: { id: 'thornwolf', name: 'Thornwolf', sheet: 'thornwolf', size: 48, stats: { hp: 120, sp: 0, atk: 21, def: 9, mag: 6, spd: 14 }, shields: 3, weak: ['staff', 'ice'], xp: 22, gold: 12, drops: [['ricecake', 0.3], ['pelt', 0.5]], moves: [['attack', 3], ['bite', 1]] },
  shadebat: { id: 'shadebat', name: 'Shade Bat', sheet: 'shadebat', size: 40, stats: { hp: 85, sp: 0, atk: 18, def: 6, mag: 14, spd: 18 }, shields: 2, weak: ['bow', 'light'], xp: 18, gold: 10, drops: [['dew', 0.2], ['duskwing', 0.5]], moves: [['attack', 2], ['drain', 1]] },
  emberslime: { id: 'emberslime', name: 'Ember Slime', sheet: 'emberslime', size: 40, stats: { hp: 150, sp: 0, atk: 20, def: 10, mag: 22, spd: 8 }, shields: 3, weak: ['ice', 'staff'], xp: 30, gold: 18, drops: [['tea', 0.2], ['emberstone', 0.35]], moves: [['attack', 1], ['ember', 2]] },
  wisp: { id: 'wisp', name: 'Will-o-Wisp', sheet: 'wisp', size: 40, stats: { hp: 170, sp: 0, atk: 18, def: 12, mag: 22, spd: 16 }, shields: 4, weak: ['light', 'wind'], xp: 42, gold: 22, drops: [['dew', 0.35], ['wispmote', 0.35]], moves: [['drain', 2], ['ember', 1]] },
  sentinel: { id: 'sentinel', name: 'Stone Sentinel', sheet: 'sentinel', size: 48, stats: { hp: 380, sp: 0, atk: 34, def: 24, mag: 10, spd: 6 }, shields: 6, weak: ['staff', 'wind', 'book'], xp: 80, gold: 40, drops: [['tea', 0.4], ['ironore', 0.35]], moves: [['attack', 2], ['quake', 1]], charge: { skill: 'landslide', chance: 0.2, text: 'The Stone Sentinel is gathering stone...' } },
  alphawolf: { id: 'alphawolf', name: 'Grimfang', sheet: 'alphawolf', size: 48, stats: { hp: 3250, sp: 0, atk: 43, def: 12, mag: 16, spd: 16 }, shields: 7, weak: ['fire', 'staff', 'bow'], xp: 260, gold: 160, moves: [['attack', 3], ['bite', 2], ['howl', 1]], boss: true },
  warden: { id: 'warden', name: 'Morcant', sheet: 'warden', size: 96, stats: { hp: 9828, sp: 0, atk: 55, def: 22, mag: 50, spd: 13 }, shields: 10, weak: ['light', 'ice', 'sword', 'bow'], xp: 0, gold: 0, moves: [['attack', 2], ['ashblade', 2], ['ashstorm', 1], ['cinder', 1]], boss: true, charge: { skill: 'ashnova', chance: 0.18, text: 'Morcant\'s lantern swells with ash and fire...' } },
  // ---- v1.2: meadow / hills
  thornbeetle: { id: 'thornbeetle', name: 'Thornback Beetle', sheet: 'thornbeetle', size: 40, stats: { hp: 90, sp: 0, atk: 16, def: 12, mag: 4, spd: 5 }, shields: 3, weak: ['staff', 'fire'], xp: 14, gold: 9, drops: [['antidote', 0.3], ['shell', 0.5]], moves: [['attack', 2], ['slam', 1]] },
  galehawk: { id: 'galehawk', name: 'Galehawk', sheet: 'galehawk', size: 40, stats: { hp: 70, sp: 0, atk: 17, def: 6, mag: 8, spd: 19 }, shields: 2, weak: ['bow', 'ice'], xp: 15, gold: 8, drops: [['ricecake', 0.3], ['feather', 0.5]], moves: [['attack', 2], ['dive', 1], ['blinddust', 1]] },
  stormslime: { id: 'stormslime', name: 'Storm Slime', sheet: 'stormslime', size: 40, stats: { hp: 80, sp: 0, atk: 15, def: 6, mag: 16, spd: 9 }, shields: 3, weak: ['sword', 'staff'], xp: 20, gold: 14, drops: [['dew', 0.35], ['slimegel', 0.5]], moves: [['attack', 1], ['spark', 2]] },
  // ---- riverside
  rivercrab: { id: 'rivercrab', name: 'Rivershell Crab', sheet: 'rivercrab', size: 40, stats: { hp: 100, sp: 0, atk: 17, def: 16, mag: 5, spd: 6 }, shields: 4, weak: ['fire', 'staff'], xp: 16, gold: 10, drops: [['ricecake', 0.3], ['shell', 0.5]], moves: [['attack', 2], ['pinch', 1]] },
  bogtoad: { id: 'bogtoad', name: 'Bog Toad', sheet: 'bogtoad', size: 40, stats: { hp: 85, sp: 0, atk: 13, def: 8, mag: 14, spd: 8 }, shields: 3, weak: ['sword', 'ice'], xp: 14, gold: 8, drops: [['remedy', 0.15], ['herb', 0.5]], moves: [['attack', 2], ['lullaby', 1]] },
  reedviper: { id: 'reedviper', name: 'Reed Viper', sheet: 'reedviper', size: 40, stats: { hp: 75, sp: 0, atk: 18, def: 7, mag: 6, spd: 15 }, shields: 2, weak: ['sword', 'ice'], xp: 15, gold: 9, drops: [['antidote', 0.4], ['herb', 0.5]], moves: [['attack', 2], ['venomfang', 1]] },
  // ---- forest
  bramble: { id: 'bramble', name: 'Bramble Sprite', sheet: 'bramble', size: 40, stats: { hp: 130, sp: 0, atk: 19, def: 11, mag: 18, spd: 9 }, shields: 3, weak: ['fire', 'wind'], xp: 26, gold: 14, drops: [['remedy', 0.2], ['herb', 0.5]], moves: [['attack', 1], ['thornlash', 1], ['hex', 1]] },
  duskwolf: { id: 'duskwolf', name: 'Duskfang', sheet: 'duskwolf', size: 48, stats: { hp: 140, sp: 0, atk: 25, def: 10, mag: 6, spd: 17 }, shields: 3, weak: ['light', 'fire'], xp: 28, gold: 14, drops: [['tea', 0.15], ['pelt', 0.5]], moves: [['attack', 3], ['bite', 1]] },
  frostcap: { id: 'frostcap', name: 'Frostcap', sheet: 'frostcap', size: 40, stats: { hp: 110, sp: 0, atk: 15, def: 9, mag: 20, spd: 8 }, shields: 3, weak: ['fire', 'sword'], xp: 24, gold: 12, drops: [['dew', 0.25], ['herb', 0.5]], moves: [['attack', 1], ['chillspore', 2]] },
  mossgolem: { id: 'mossgolem', name: 'Moss Golem', sheet: 'mossgolem', size: 48, stats: { hp: 300, sp: 0, atk: 28, def: 18, mag: 8, spd: 6 }, shields: 5, weak: ['fire', 'bow', 'wind'], xp: 58, gold: 26, drops: [['tea', 0.35], ['heartwood', 0.25]], moves: [['attack', 2], ['slam', 1]], charge: { skill: 'landslide', chance: 0.25, text: 'The Moss Golem gathers stone and root...' } },
  // ---- ruins / castle
  cinderimp: { id: 'cinderimp', name: 'Cinder Imp', sheet: 'cinderimp', size: 40, stats: { hp: 150, sp: 0, atk: 22, def: 10, mag: 30, spd: 18 }, shields: 3, weak: ['ice', 'bow'], xp: 40, gold: 20, drops: [['remedy', 0.2], ['emberstone', 0.35]], moves: [['attack', 1], ['flamebreath', 2]] },
  ashsoldier: { id: 'ashsoldier', name: 'Ashen Soldier', sheet: 'ashsoldier', size: 48, stats: { hp: 260, sp: 0, atk: 33, def: 20, mag: 8, spd: 10 }, shields: 5, weak: ['light', 'staff', 'book'], xp: 60, gold: 30, drops: [['tea', 0.3], ['ironore', 0.35]], moves: [['attack', 2], ['shieldwall', 1], ['slam', 1]], charge: { skill: 'cleave', chance: 0.22, text: 'The Ashen Soldier raises its greatsword high...' } },
  cinderbat: { id: 'cinderbat', name: 'Cinder Bat', sheet: 'cinderbat', size: 40, stats: { hp: 120, sp: 0, atk: 24, def: 8, mag: 22, spd: 22 }, shields: 3, weak: ['ice', 'wind'], xp: 36, gold: 18, drops: [['dew', 0.3], ['duskwing', 0.5]], moves: [['attack', 2], ['drain', 1], ['flamebreath', 1]] },
  frostwisp: { id: 'frostwisp', name: 'Rime Wisp', sheet: 'frostwisp', size: 40, stats: { hp: 180, sp: 0, atk: 16, def: 12, mag: 30, spd: 15 }, shields: 4, weak: ['fire', 'light'], xp: 46, gold: 22, drops: [['dew', 0.35], ['wispmote', 0.35]], moves: [['chill', 2], ['drain', 1]] },
  ironsentinel: { id: 'ironsentinel', name: 'Iron Sentinel', sheet: 'ironsentinel', size: 48, stats: { hp: 480, sp: 0, atk: 38, def: 30, mag: 10, spd: 5 }, shields: 7, weak: ['wind', 'book', 'fire'], xp: 110, gold: 55, drops: [['tea', 0.5], ['ironore', 0.35]], moves: [['attack', 2], ['quake', 1]], charge: { skill: 'landslide', chance: 0.25, text: 'The Iron Sentinel is gathering stone...' } },
  // ---- mini-bosses (Data.LAIRS)
  silvergill: { id: 'silvergill', name: 'Old Silvergill', sheet: 'silvergill', size: 72, stats: { hp: 2470, sp: 0, atk: 48, def: 12, mag: 41, spd: 12 }, shields: 6, weak: ['ice', 'bow', 'staff'], xp: 280, gold: 220, jp: 60, drops: [['silverscale', 1]], moves: [['attack', 2], ['whirlpool', 1], ['bite', 1]], boss: true, mini: true, mech: 'submerge', charge: { skill: 'tidalcrash', chance: 0.25, text: 'The river swells around Old Silvergill...' } },
  galecrest: { id: 'galecrest', name: 'Galecrest Roc', sheet: 'galecrest', size: 72, stats: { hp: 7500, sp: 0, atk: 71, def: 11, mag: 46, spd: 20 }, shields: 6, weak: ['bow', 'ice', 'light'], xp: 300, gold: 240, jp: 60, drops: [['galefeather', 1]], moves: [['attack', 2], ['dive', 1], ['featherstorm', 1]], boss: true, mini: true, mech: 'tailwind', charge: { skill: 'skyfall', chance: 0.22, text: 'Galecrest Roc climbs high into the clouds...' } },
  weaver: { id: 'weaver', name: 'The Weaver Queen', sheet: 'weaver', size: 72, stats: { hp: 9900, sp: 0, atk: 78, def: 14, mag: 60, spd: 14 }, shields: 7, weak: ['fire', 'sword', 'light'], xp: 420, gold: 300, jp: 80, drops: [['silkmantle', 1]], moves: [['attack', 2], ['webshot', 2], ['venomfang', 1]], boss: true, mini: true, charge: { skill: 'venomburst', chance: 0.22, text: 'The Weaver Queen swells with venom...' } },
  // ---- phase 4: Saltmere coast / Brinewatch Isle
  tidecrab: { id: 'tidecrab', name: 'Tidecrab', sheet: 'tidecrab', size: 40, stats: { hp: 150, sp: 0, atk: 22, def: 18, mag: 6, spd: 7 }, shields: 4, weak: ['fire', 'staff'], xp: 34, gold: 20, drops: [['seasalt', 0.5], ['shell', 0.4]], moves: [['attack', 2], ['pinch', 1]] },
  gullwing: { id: 'gullwing', name: 'Gullwing Harrier', sheet: 'gullwing', size: 40, stats: { hp: 100, sp: 0, atk: 22, def: 8, mag: 10, spd: 21 }, shields: 2, weak: ['bow', 'ice'], xp: 30, gold: 16, drops: [['feather', 0.5], ['ricecake', 0.3]], moves: [['attack', 2], ['dive', 1], ['blinddust', 1]] },
  brineslime: { id: 'brineslime', name: 'Brine Slime', sheet: 'brineslime', size: 40, stats: { hp: 130, sp: 0, atk: 18, def: 8, mag: 24, spd: 9 }, shields: 3, weak: ['sword', 'wind'], xp: 32, gold: 18, drops: [['seasalt', 0.5], ['slimegel', 0.4]], moves: [['attack', 1], ['brinespit', 2]] },
  seaserpent: { id: 'seaserpent', name: 'Sea Serpent', sheet: 'seaserpent', size: 48, stats: { hp: 260, sp: 0, atk: 28, def: 12, mag: 24, spd: 14 }, shields: 5, weak: ['ice', 'bow', 'light'], xp: 64, gold: 34, drops: [['seascale', 0.4], ['tea', 0.3]], moves: [['attack', 2], ['bite', 1], ['whirlpool', 1]], charge: { skill: 'tidalcrash', chance: 0.2, text: 'The Sea Serpent rears back, the tide rising with it...' } },
  drownedsailor: { id: 'drownedsailor', name: 'Drowned Sailor', sheet: 'drownedsailor', size: 48, stats: { hp: 220, sp: 0, atk: 30, def: 14, mag: 12, spd: 10 }, shields: 4, weak: ['light', 'fire', 'staff'], xp: 50, gold: 30, drops: [['sailorsale', 0.2], ['ironore', 0.3]], moves: [['attack', 2], ['anchor', 1]] },
  lanternjelly: { id: 'lanternjelly', name: 'Lantern Jelly', sheet: 'lanternjelly', size: 40, stats: { hp: 160, sp: 0, atk: 14, def: 10, mag: 22, spd: 12 }, shields: 3, weak: ['sword', 'wind'], xp: 44, gold: 24, drops: [['dew', 0.35], ['pearl', 0.08]], moves: [['spark', 2], ['sting', 1]] },
  // ---- Frostpeak Pass
  snowwolf: { id: 'snowwolf', name: 'Snowmane Wolf', sheet: 'snowwolf', size: 48, stats: { hp: 190, sp: 0, atk: 31, def: 12, mag: 6, spd: 18 }, shields: 3, weak: ['fire', 'staff'], xp: 52, gold: 24, drops: [['frostpelt', 0.4], ['pelt', 0.4]], moves: [['attack', 3], ['frostfang', 1], ['howl', 1]] },
  frosthawk: { id: 'frosthawk', name: 'Frost Hawk', sheet: 'frosthawk', size: 40, stats: { hp: 130, sp: 0, atk: 27, def: 8, mag: 18, spd: 23 }, shields: 3, weak: ['bow', 'fire'], xp: 46, gold: 22, drops: [['feather', 0.5], ['dew', 0.2]], moves: [['attack', 2], ['dive', 1], ['chill', 1]] },
  glaciergolem: { id: 'glaciergolem', name: 'Glacier Golem', sheet: 'glaciergolem', size: 48, stats: { hp: 460, sp: 0, atk: 38, def: 28, mag: 10, spd: 5 }, shields: 7, weak: ['fire', 'sword', 'book'], xp: 120, gold: 50, drops: [['iceheart', 0.3], ['tea', 0.4]], moves: [['attack', 2], ['quake', 1]], charge: { skill: 'avalanche', chance: 0.22, text: 'The Glacier Golem heaves up a slab of ice...' } },
  icebeetle: { id: 'icebeetle', name: 'Rime Beetle', sheet: 'icebeetle', size: 40, stats: { hp: 170, sp: 0, atk: 26, def: 24, mag: 6, spd: 6 }, shields: 4, weak: ['fire', 'staff'], xp: 42, gold: 20, drops: [['shell', 0.5], ['iceheart', 0.05]], moves: [['attack', 2], ['slam', 1], ['shieldwall', 1]] },
  // ---- the Emberhold Undercroft / the Deep Sanctum
  gravewisp: { id: 'gravewisp', name: 'Grave Wisp', sheet: 'gravewisp', size: 40, stats: { hp: 210, sp: 0, atk: 18, def: 12, mag: 30, spd: 16 }, shields: 4, weak: ['light', 'wind'], xp: 66, gold: 30, drops: [['wispmote', 0.4], ['dew', 0.3]], moves: [['drain', 2], ['hex', 1], ['gravechill', 1]] },
  cryptbat: { id: 'cryptbat', name: 'Crypt Bat', sheet: 'cryptbat', size: 40, stats: { hp: 160, sp: 0, atk: 29, def: 9, mag: 22, spd: 24 }, shields: 3, weak: ['light', 'bow'], xp: 54, gold: 26, drops: [['duskwing', 0.5], ['dew', 0.2]], moves: [['attack', 2], ['drain', 1], ['blinddust', 1]] },
  lostsoldier: { id: 'lostsoldier', name: 'Oathbound Soldier', sheet: 'lostsoldier', size: 48, stats: { hp: 250, sp: 0, atk: 38, def: 22, mag: 8, spd: 10 }, shields: 5, weak: ['light', 'staff', 'fire'], xp: 90, gold: 40, drops: [['graveiron', 0.3], ['tea', 0.3]], moves: [['attack', 2], ['slam', 1], ['shieldwall', 1]], charge: { skill: 'cleave', chance: 0.22, text: 'The Oathbound Soldier raises its sword in salute...' } },
  stonewarden: { id: 'stonewarden', name: 'Stone Warden', sheet: 'stonewarden', size: 48, stats: { hp: 360, sp: 0, atk: 42, def: 26, mag: 12, spd: 5 }, shields: 8, weak: ['wind', 'book', 'staff'], xp: 150, gold: 60, drops: [['graveiron', 0.35], ['ironore', 0.4]], moves: [['attack', 2], ['quake', 1]], charge: { skill: 'landslide', chance: 0.25, text: 'The Stone Warden plants its feet; the vault trembles...' } },
  // ---- mini-bosses of phase 4 (Data.LAIRS)
  brinescale: { id: 'brinescale', name: 'Brinescale', sheet: 'brinescale', size: 72, stats: { hp: 9600, sp: 0, atk: 80, def: 14, mag: 62, spd: 15 }, shields: 7, weak: ['ice', 'bow', 'sword'], xp: 480, gold: 320, jp: 90, drops: [['tidebloom', 1], ['pearl', 1]], moves: [['attack', 2], ['whirlpool', 1], ['brinespit', 1], ['bite', 1]], boss: true, mini: true, mech: 'submerge', charge: { skill: 'tidalcrash', chance: 0.24, text: 'Brinescale coils, and the sea climbs the rocks...' } },
  rimewyrm: { id: 'rimewyrm', name: 'The Rimewyrm', sheet: 'rimewyrm', size: 72, stats: { hp: 18000, sp: 0, atk: 88, def: 18, mag: 70, spd: 16 }, shields: 8, weak: ['fire', 'bow'], xp: 560, gold: 360, jp: 100, drops: [['wyrmscale', 1], ['iceheart', 2]], moves: [['attack', 2], ['frostfang', 1], ['icebreath', 1]], boss: true, mini: true, mech: 'tailwind', charge: { skill: 'glacialroar', chance: 0.22, text: 'The Rimewyrm draws in the whole sky\'s cold...' } },
  keeper: { id: 'keeper', name: 'The Moon Keeper', sheet: 'keeper', size: 72, stats: { hp: 13200, sp: 0, atk: 96, def: 26, mag: 58, spd: 13 }, shields: 9, weak: ['light', 'sword', 'fire'], xp: 680, gold: 420, jp: 110, drops: [['moonmail', 1]], moves: [['attack', 2], ['moonblade', 2], ['gravechill', 1]], boss: true, mini: true, mech: 'stance', stances: { sun: ['light', 'sword', 'fire'], moon: ['ice', 'bow', 'wind'] }, charge: { skill: 'moonfall', chance: 0.22, text: 'The Moon Keeper raises its blade to a moon that is not there...' } },
  // ---- the superboss (post-game, the Deep Sanctum): its weaknesses follow the season it wears (mech 'seasons')
  hollowseason: { id: 'hollowseason', name: 'The Hollow Season', sheet: 'hollowseason', size: 96, stats: { hp: 36000, sp: 0, atk: 100, def: 30, mag: 86, spd: 19 }, shields: 20, weak: ['fire', 'sword'], xp: 3000, gold: 2000, jp: 300, drops: [['seasonsheart', 1]], moves: [['attack', 2], ['bloom', 1], ['scorch', 1], ['leaffall', 1], ['deepwinter', 1]], boss: true, mech: 'seasons', actions: 2, charge: { skill: 'yearsend', chance: 0.16, text: 'The Hollow Season gathers a whole year into one breath...' } },
  hollowhelm: { id: 'hollowhelm', name: 'Sir Hollowhelm', sheet: 'hollowhelm', size: 72, stats: { hp: 9360, sp: 0, atk: 92, def: 24, mag: 40, spd: 11 }, shields: 8, weak: ['light', 'sword', 'wind'], xp: 600, gold: 400, jp: 100, drops: [['hollowblade', 1]], moves: [['attack', 2], ['slam', 1], ['shieldwall', 1]], boss: true, mini: true, mech: 'stance', stances: { sun: ['light', 'sword', 'wind'], moon: ['fire', 'bow', 'book'] }, charge: { skill: 'eclipse', chance: 0.22, text: 'Sir Hollowhelm lifts his blade to the sky...' } },
};
/** the field lairs of the mini-bosses (scene markers BossLair carry the enemy id; region = World.region) */
export const LAIRS: Record<string, { region: number; title: string }> = {
  silvergill: { region: 2, title: 'a deep pool of the Silvermere' },
  galecrest: { region: 3, title: 'a windswept crag of the Windmere Hills' },
  weaver: { region: 4, title: 'the silk-hung hollow of Glimmerwood' },
  hollowhelm: { region: 5, title: 'the old watch post of Emberhold' },
  brinescale: { region: 9, title: 'the tide pools of Brinewatch Isle' },
  rimewyrm: { region: 12, title: 'the stone ring of Wyrmcrown' },
  keeper: { region: 13, title: 'the moonlit vault of the Undercroft' },
  hollowseason: { region: 14, title: 'the heart of the Deep Sanctum' },
};
/**
 * The Hollow Season wears one season at a time (mech 'seasons'): its weaknesses, the move it favours and the next one
 * every 3 rounds. The first comes from the battle's weather (SEASON_OF_WEATHER, else autumn).
 */
export const BOSS_SEASONS: { id: string; label: string; weak: DamageType[]; move: string; fx: 'light' | 'fire' | 'wind' | 'ice' }[] = [
  { id: 'spring', label: 'Spring', weak: ['fire', 'sword', 'wind'], move: 'bloom', fx: 'light' },
  { id: 'summer', label: 'Summer', weak: ['ice', 'bow', 'staff'], move: 'scorch', fx: 'fire' },
  { id: 'autumn', label: 'Autumn', weak: ['fire', 'wind', 'book'], move: 'leaffall', fx: 'wind' },
  { id: 'winter', label: 'Winter', weak: ['fire', 'light', 'sword'], move: 'deepwinter', fx: 'ice' },
];
export const SEASON_OF_WEATHER: Record<string, number> = { rain: 0, storm: 0, clear: 1, cloudy: 2, mist: 2, ashfall: 2, snow: 3, blizzard: 3 };
/** weaknesses of the Warden in its second phase */
export const WARDEN_PHASE2_WEAK: DamageType[] = ['light', 'wind', 'staff', 'book'];

export const ENCOUNTERS: Record<string, string[][]> = {
  meadow: [['dewslime'], ['dewslime', 'dewslime'], ['dewslime', 'ashcap'], ['ashcap', 'ashcap'], ['dewslime', 'dewslime', 'dewslime'], ['thornbeetle'], ['thornbeetle', 'dewslime'], ['galehawk', 'ashcap']],
  riverside: [['dewslime', 'dewslime'], ['shadebat', 'dewslime'], ['ashcap', 'dewslime'], ['rivercrab'], ['reedviper', 'dewslime'], ['rivercrab', 'reedviper']],
  forest: [['thornwolf'], ['thornwolf', 'ashcap'], ['shadebat', 'shadebat'], ['thornwolf', 'shadebat'], ['emberslime', 'ashcap'], ['bramble', 'ashcap'], ['bramble', 'thornwolf'], ['mossgolem']],
  // after dark (Data/Clock.json nightFrom..nightTo) these replace the region's table
  meadow_night: [['shadebat'], ['shadebat', 'dewslime'], ['wisp'], ['shadebat', 'shadebat'], ['galehawk', 'shadebat']],
  riverside_night: [['shadebat', 'shadebat'], ['wisp', 'dewslime'], ['shadebat', 'ashcap'], ['reedviper', 'shadebat'], ['bogtoad', 'wisp']],
  forest_night: [['wisp'], ['thornwolf', 'shadebat'], ['shadebat', 'shadebat', 'shadebat'], ['wisp', 'shadebat'], ['duskwolf'], ['duskwolf', 'shadebat'], ['duskwolf', 'duskwolf']],
  ruins: [['wisp', 'wisp'], ['sentinel'], ['emberslime', 'wisp'], ['sentinel', 'wisp'], ['emberslime', 'emberslime', 'wisp'], ['cinderimp', 'wisp'], ['ashsoldier'], ['cinderbat', 'cinderimp'], ['ironsentinel'], ['ashsoldier', 'cinderbat']],
  // weather: half of the battles come from these while the weather holds (Data/Weather.json state ids)
  meadow_storm: [['stormslime'], ['stormslime', 'stormslime'], ['stormslime', 'galehawk']],
  riverside_storm: [['stormslime', 'dewslime'], ['stormslime', 'reedviper']],
  meadow_rain: [['bogtoad'], ['bogtoad', 'dewslime']],
  riverside_rain: [['bogtoad', 'bogtoad'], ['bogtoad', 'rivercrab']],
  forest_mist: [['frostcap', 'ashcap'], ['frostcap', 'frostcap'], ['frostcap', 'thornwolf']],
  forest_rain: [['frostcap', 'bramble']],
  ruins_mist: [['frostwisp'], ['frostwisp', 'wisp']],
  ruins_ashfall: [['cinderbat', 'cinderbat'], ['cinderimp', 'cinderimp'], ['cinderbat', 'emberslime']],
  // ---- phase 4
  coast: [['tidecrab'], ['tidecrab', 'brineslime'], ['gullwing', 'gullwing'], ['brineslime', 'brineslime'], ['gullwing', 'tidecrab'], ['seaserpent'], ['brineslime', 'gullwing', 'tidecrab']],
  coast_night: [['drownedsailor'], ['drownedsailor', 'brineslime'], ['lanternjelly', 'lanternjelly'], ['drownedsailor', 'lanternjelly'], ['tidecrab', 'lanternjelly']],
  coast_storm: [['seaserpent', 'brineslime'], ['seaserpent'], ['gullwing', 'gullwing', 'gullwing']],
  coast_mist: [['drownedsailor', 'drownedsailor'], ['drownedsailor', 'tidecrab']],
  isle: [['seaserpent', 'tidecrab'], ['tidecrab', 'tidecrab', 'brineslime'], ['gullwing', 'seaserpent'], ['lanternjelly', 'tidecrab'], ['seaserpent', 'brineslime']],
  isle_night: [['lanternjelly', 'lanternjelly', 'lanternjelly'], ['drownedsailor', 'lanternjelly'], ['drownedsailor', 'drownedsailor'], ['seaserpent', 'lanternjelly']],
  isle_storm: [['seaserpent', 'seaserpent'], ['seaserpent', 'gullwing']],
  frostroad: [['snowwolf'], ['snowwolf', 'snowwolf'], ['frosthawk', 'snowwolf'], ['icebeetle', 'frosthawk'], ['icebeetle', 'icebeetle'], ['frosthawk', 'frosthawk']],
  frostroad_night: [['snowwolf', 'snowwolf', 'snowwolf'], ['snowwolf', 'frostwisp'], ['frostwisp', 'frostwisp']],
  frostroad_blizzard: [['glaciergolem'], ['snowwolf', 'snowwolf'], ['frostwisp', 'snowwolf']],
  frostlake: [['icebeetle', 'frosthawk'], ['frostwisp', 'icebeetle'], ['glaciergolem'], ['frosthawk', 'frosthawk', 'icebeetle'], ['snowwolf', 'frostwisp']],
  frostlake_night: [['frostwisp', 'frostwisp'], ['frostwisp', 'snowwolf', 'snowwolf'], ['glaciergolem', 'frostwisp']],
  frostlake_blizzard: [['glaciergolem', 'icebeetle'], ['frostwisp', 'frostwisp', 'frostwisp']],
  summit: [['glaciergolem'], ['glaciergolem', 'frosthawk'], ['snowwolf', 'snowwolf', 'frosthawk'], ['icebeetle', 'snowwolf', 'frosthawk']],
  summit_blizzard: [['glaciergolem', 'snowwolf'], ['glaciergolem', 'frostwisp']],
  undercroft: [['gravewisp'], ['cryptbat', 'cryptbat'], ['lostsoldier'], ['gravewisp', 'cryptbat'], ['lostsoldier', 'gravewisp'], ['stonewarden'], ['cryptbat', 'cryptbat', 'gravewisp']],
  undercroft_night: [['lostsoldier', 'lostsoldier'], ['gravewisp', 'gravewisp'], ['stonewarden', 'cryptbat']],
  deep: [['stonewarden', 'lostsoldier'], ['gravewisp', 'gravewisp', 'cryptbat'], ['lostsoldier', 'lostsoldier', 'gravewisp'], ['glaciergolem', 'gravewisp'], ['seaserpent', 'drownedsailor'], ['stonewarden', 'stonewarden']],
};
/** The table a battle is drawn from: night replaces the region's, the weather's table wins half of the time. */
/** True when `enemy` can appear at spawns of `region` (any time of day, any weather). */
export function livesIn(region: string, enemy: string): boolean {
  for (const k in ENCOUNTERS) if ((k === region || k.startsWith(`${region}_`)) && ENCOUNTERS[k].some((g) => g.includes(enemy))) return true;
  return false;
}

export function encounterTable(region: string, night: boolean, weather: string, roll: number): string[][] {
  const w = ENCOUNTERS[`${region}_${weather}`];
  if (w && roll < 0.5) return w;
  return (night && ENCOUNTERS[`${region}_night`]) || ENCOUNTERS[region];
}

export const SHOPS: Record<string, string[]> = {
  festival: ['candyapple', 'skylantern', 'festivalcharm', 'phoenix', 'remedy'],
  hilda: ['ricecake', 'tea', 'dew', 'antidote', 'remedy', 'phoenix', 'smoke', 'lanternoil', 'leather', 'silkrobe', 'chain', 'charm', 'amulet'],
  smith: ['ironsword', 'willowstaff', 'huntbow', 'starbook', 'ring'],
  // Oskar's Wares (Saltmere) and Brann's counter at Frosthollow Lodge
  saltmere: ['tea', 'dew', 'remedy', 'phoenix', 'lanternoil', 'sailorsale', 'smoke', 'cutlass', 'coralstaff', 'whalebow', 'tidebook', 'oilskin', 'shellring'],
  lodge: ['tea', 'warmbroth', 'remedy', 'phoenix', 'lanternoil', 'skylantern', 'furcoat', 'icepick', 'elixir'],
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
  // ---- phase 4
  c_salt1: 'sailorsale:2',
  c_salt2: 'bell',
  c_salt3: 'lens',
  c_isle1: 'bottle',
  c_tidebloom: 'tidebloomstaff',
  c_frost1: 'warmbroth:3',
  c_frost2: 'gold:600',
  c_frost3: 'lens',
  c_frost4: 'skybow',
  c_uc1: 'elixir',
  c_uc2: 'graveiron:3',
  c_uc3: 'lens',
  c_oathblade: 'oathblade',
  c_deep: 'elixir:3',
};


export const REGION_MUSIC: Record<number, string> = { 1: 'village', 2: 'field', 3: 'hills', 4: 'forest', 5: 'ruins', 6: 'emberhold', 7: 'harbour', 8: 'coast', 9: 'coast', 10: 'frost', 11: 'frost', 12: 'summit', 13: 'crypt', 14: 'deep' };
export const REGION_ENCOUNTER: Record<number, string> = { 2: 'riverside', 3: 'meadow', 4: 'forest', 5: 'ruins', 6: 'ruins', 8: 'coast', 9: 'isle', 10: 'frostroad', 11: 'frostlake', 12: 'summit', 13: 'undercroft', 14: 'deep' };
/**
 * Field foes grow with the region they are met in: the tables are shared (the meadow's slimes meet the Lv 1 pair of
 * a new game in the Windmere Hills, the forest's bats a Lv 4 trio in Glimmerwood). Bosses and mini-bosses keep their
 * own numbers. Tuned with Tools~/battle-sim.mjs along the main road (its PROGRESS table: the party on arrival).
 */
export const REGION_SCALE: Record<number, { hp: number; atk: number; def: number; xp: number; gold: number }> = {
  1: { hp: 0.65, atk: 0.65, def: 0.85, xp: 1.2, gold: 1 },
  2: { hp: 1.15, atk: 1.05, def: 1, xp: 1.15, gold: 1 },
  // the first field battles of a new game (Alden + Mira, Lv 1): until 2026-12 these were 5 / 3 / 2.2, tuned for a Lv 6 party of four;
  // regions 1-4 aim at ~97 % wins with little HP lost (an easy start), later regions at the 90 % target
  3: { hp: 0.65, atk: 0.65, def: 0.85, xp: 1.4, gold: 1.3 },
  4: { hp: 1.9, atk: 1.25, def: 1.25, xp: 1.35, gold: 1.3 },
  5: { hp: 2.6, atk: 1.55, def: 1.5, xp: 1.2, gold: 1.2 },
  6: { hp: 3.7, atk: 1.95, def: 1.75, xp: 1.2, gold: 1.2 },
  // phase 4 (Saltmere, Frostpeak, the Undercroft: Lv 11-15 · the Deep Sanctum: post-game, Lv 24)
  7: { hp: 8, atk: 2.8, def: 2.3, xp: 1.2, gold: 1.2 },
  8: { hp: 8, atk: 2.8, def: 2.3, xp: 1.2, gold: 1.2 },
  9: { hp: 7.5, atk: 2.6, def: 2.3, xp: 1.25, gold: 1.25 },
  10: { hp: 7.5, atk: 2.5, def: 2.3, xp: 1.25, gold: 1.25 },
  11: { hp: 7.5, atk: 2.5, def: 2.3, xp: 1.3, gold: 1.3 },
  12: { hp: 8, atk: 2.6, def: 2.4, xp: 1.3, gold: 1.3 },
  13: { hp: 7.5, atk: 2.5, def: 2.3, xp: 1.3, gold: 1.3 },
  14: { hp: 11, atk: 3.4, def: 3, xp: 2, gold: 2 },
};

/** XP needed to go from level `lv` to `lv + 1`. */
export const xpToNext = (lv: number) => Math.round(18 * Math.pow(lv, 1.75) + 12);
export const MAX_LEVEL = 30;
