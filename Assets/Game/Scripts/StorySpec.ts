// The story data contract shared by the game (StoryRunner) and the checker (Tools~/story.mjs): the ink EXTERNAL
// functions, the stage commands ("> name args :: text"), line parsing, the translation keys and the condition
// mini-language of Cast.json / World.json. Plain TypeScript, no engine imports (bundled for Node by the checker).

/** ink EXTERNAL functions: name → [parameter kinds, lookahead-safe (= a pure query)]. */
export const EXTERNALS: Record<string, [string[], boolean]> = {
  flag: [['flag'], true],
  count: [['item'], true],
  gold: [[], true],
  member: [['hero'], true],
  step: [['quest'], true],
  done: [['quest'], true],
  progress: [['quest'], true],
  hour: [[], true],
  is_night: [[], true],
  weather: [[], true],
  season: [[], true],
  day: [[], true],
  year: [[], true],
  festival: [[], true],
  caught: [['item'], true],
  fish_kinds: [[], true],
  meal: [[], true],
  set_flag: [['flag', 'num'], false],
  give: [['item', 'num'], false],
  give_quiet: [['item', 'num'], false],
  take: [['item', 'num'], false],
  give_gold: [['num'], false],
  take_gold: [['num'], false],
  heal_all: [[], false],
  start_quest: [['quest'], false],
  set_step: [['quest', 'num'], false],
  finish_quest: [['quest'], false],
  learn: [['hero', 'skill'], false],
  ng_plus: [[], true],
};

export type ArgKind = 'num' | 'shot' | 'target' | 'tag' | 'tagOrAll' | 'sheet' | 'enemies' | 'hero' | 'shop' | 'place' | 'facing' | 'pose' | 'sfx' | 'music' | 'fx' | 'region' | 'onoff';

/** Stage commands: required args, optional args, whether `:: text` is expected, free option words. */
export interface CommandSpec { args: ArgKind[]; opt?: ArgKind[]; text?: boolean; options?: string[] }

export const COMMANDS: Record<string, CommandSpec> = {
  wait: { args: ['num'] }, // seconds
  fade: { args: ['num', 'num'] }, // to alpha, seconds
  banner: { args: ['region'] }, // region name banner
  face: { args: ['target', 'facing'] },
  pose: { args: ['target', 'pose'] },
  play: { args: ['target', 'pose', 'num'] }, // a pose for some seconds, then idle
  tint: { args: ['target', 'num', 'num', 'num'] },
  spawn: { args: ['tag', 'sheet', 'num', 'target', 'num', 'num'], options: ['flip'] }, // tag sheet size at dx dz
  despawn: { args: ['tagOrAll'] },
  frame: { args: ['target', 'num', 'num'], opt: ['num', 'num'] }, // camera: target distance pitch [dx dz]
  follow: { args: [] }, // camera back on the leader
  // cutscene shots: close / wide / low / high / over (over the shoulder) / orbit / pan [seconds] [yaw°]
  camera: { args: ['shot', 'target'], opt: ['num', 'num'] },
  shake: { args: ['num'] },
  sfx: { args: ['sfx'] },
  music: { args: ['music'] },
  fx: { args: ['fx', 'target'], opt: ['num', 'num'] }, // kind at target [dy dz]
  battle: { args: ['enemies'], text: true, options: ['boss', 'noescape', 'music='] },
  join: { args: ['hero'] },
  shop: { args: ['shop'], text: true },
  walk: { args: ['target', 'num', 'num'], opt: ['num'] }, // relative dx dz [speed]
  world: { args: [] }, // re-apply the saved world state (gates, NPCs, chests)
  lantern: { args: ['onoff'] },
  teleport: { args: ['place', 'num', 'num', 'facing'] },
  toast: { args: [], text: true },
  sleep: { args: [] }, // fade out, the clock runs to the morning (Clock.json wakeHour), fade in
  credits: { args: [] },
  save_prompt: { args: [] },
  forge: { args: [], text: true }, // Gorm's forge: temper weapons, forge new gear
  cook: { args: [], text: true }, // Bram's kitchen: meals
  fishlog: { args: [] }, // the Fishing Log
  title: { args: [] },
};

export const FACINGS = ['up', 'down', 'left', 'right'];
/**
 * Cutscene camera shots (`> camera <shot> <target> [seconds] [yaw]`): distance m, pitch °, default yaw °. `pan` keeps the
 * current distance / pitch and only moves; `orbit` turns 360° around the target over the seconds (default 8).
 */
export const SHOTS: Record<string, { dist: number; pitch: number; yaw: number }> = {
  close: { dist: 7, pitch: 16, yaw: 0 },
  medium: { dist: 12, pitch: 26, yaw: 0 },
  wide: { dist: 34, pitch: 46, yaw: 0 },
  low: { dist: 11, pitch: 8, yaw: 20 },
  high: { dist: 26, pitch: 70, yaw: 0 },
  over: { dist: 8, pitch: 22, yaw: 150 },
  orbit: { dist: 14, pitch: 24, yaw: 360 },
  pan: { dist: 0, pitch: 0, yaw: 0 },
};
export const POSES = ['idle', 'walk', 'battle', 'attack', 'cast', 'hurt', 'ko', 'victory', 'guard', 'item', 'kneel'];
export const SFX = ['cursor', 'confirm', 'cancel', 'hit', 'crit', 'break', 'heal', 'magic', 'chest', 'levelup', 'save', 'coin', 'miss', 'buzz', 'encounter', 'step', 'boost', 'ko', 'fire', 'ice', 'wind', 'light', 'door'];
export const MUSIC = ['title', 'village', 'field', 'forest', 'ruins', 'hills', 'emberhold', 'harbour', 'coast', 'frost', 'summit', 'crypt', 'deep', 'battle', 'boss', 'boss2', 'victory', 'ending', 'none', 'region'];
export const FX_KINDS = ['sparkle', 'light', 'ash', 'hit', 'fire', 'ice', 'heal', 'dark', 'wind', 'levelup', 'poison', 'break', 'dust'];

export interface Command { name: string; args: string[]; options: string[]; text: string }

export type Line =
  | { kind: 'command'; cmd: Command }
  | { kind: 'say'; speaker: string; text: string }
  | { kind: 'narration'; text: string };

/** Splits an ink output line. Speaker ids are lower case (`elder: ...`); "Tip: ..." is narration. */
export function parseLine(raw: string): Line | null {
  const line = raw.trim();
  if (!line) return null;
  if (line.startsWith('>')) {
    const [head, ...rest] = line.slice(1).split('::');
    const words = head.trim().split(/\s+/).filter(Boolean);
    const name = words.shift() ?? '';
    const spec = COMMANDS[name];
    const options: string[] = [];
    const args: string[] = [];
    for (const w of words) {
      if (spec?.options?.some((o) => (o.endsWith('=') ? w.startsWith(o) : w === o))) options.push(w);
      else args.push(w);
    }
    return { kind: 'command', cmd: { name, args, options, text: rest.join('::').trim() } };
  }
  const m = /^([a-z][a-z0-9_]*):\s+(.+)$/.exec(line);
  if (m) return { kind: 'say', speaker: m[1], text: m[2] };
  return { kind: 'narration', text: line };
}

/** Problems of a command against the spec (names are checked by the caller through `known`). */
export function checkCommand(cmd: Command, known: (kind: ArgKind, value: string) => boolean): string[] {
  const spec = COMMANDS[cmd.name];
  if (!spec) return [`unknown command '${cmd.name}'`];
  const errs: string[] = [];
  const max = spec.args.length + (spec.opt?.length ?? 0);
  if (cmd.args.length < spec.args.length || cmd.args.length > max) errs.push(`'${cmd.name}' takes ${spec.args.length}${max > spec.args.length ? `-${max}` : ''} arguments, got ${cmd.args.length}`);
  const kinds = [...spec.args, ...(spec.opt ?? [])];
  cmd.args.forEach((a, i) => {
    const k = kinds[i];
    if (!k) return;
    if (k === 'num' ? !Number.isFinite(Number(a)) : !known(k, a)) errs.push(`'${cmd.name}': bad ${k} '${a}'`);
  });
  if (spec.text && !cmd.text) errs.push(`'${cmd.name}' needs ':: text'`);
  if (!spec.text && cmd.text) errs.push(`'${cmd.name}' takes no text`);
  for (const o of cmd.options) if (o.startsWith('music=') && !known('music', o.slice(6))) errs.push(`bad music '${o}'`);
  return errs;
}

/** Translation key of an English text: every number becomes {0}, {1}... in order. */
export function translationKey(text: string): { key: string; values: string[] } {
  const values: string[] = [];
  const key = text.replace(/\d+(\.\d+)?/g, (m) => `{${values.push(m) - 1}}`);
  return { key, values };
}

/** Fills {n} placeholders. */
export function fillPlaceholders(text: string, values: string[]) {
  return text.replace(/\{(\d+)\}/g, (m, i) => values[Number(i)] ?? m);
}

/** Counters of the save for `stat:` conditions (Achievements.ts statOf). */
export const STATS = ['kills', 'kinds', 'notes', 'chests', 'crests', 'shrines', 'fish', 'fish_kinds', 'level', 'gold', 'quests', 'ultimates', 'lairs', 'forge', 'ngplus', 'days'] as const;
export type StatId = (typeof STATS)[number];

/**
 * A condition of the data files: `member:mira`, `flag:seal_broken`, `step:main>=2`, `done:moss`, `stat:fish>=10`
 * (STATS), `!` = not.
 */
export interface Cond { not: boolean; kind: 'member' | 'flag' | 'step' | 'done' | 'stat'; id: string; op: string; value: number }

export function parseCond(s: string): Cond | null {
  const m = /^(!?)(member|flag|step|done|stat):([a-z0-9_:]+)(?:(>=|<=|==|>|<)(-?\d+))?$/.exec(s.trim());
  if (!m) return null;
  return { not: m[1] === '!', kind: m[2] as Cond['kind'], id: m[3], op: m[4] ?? '', value: Number(m[5] ?? 0) };
}

export function compare(a: number, op: string, b: number) {
  switch (op) {
    case '>=': return a >= b;
    case '<=': return a <= b;
    case '==': return a === b;
    case '>': return a > b;
    case '<': return a < b;
    default: return a > 0;
  }
}

// ---- data file shapes
export interface QuestObjective { collect?: string; defeat?: string; count: number }
/**
 * Where a step leads (the quest guide trail): `npc:<npcId>`, `chest:<chestId>` (skipped once opened),
 * `trigger:<eventId>`, `shrine:<shrineId>`, `place:<Places.json name>`, `monster:<enemyId>` (the nearest
 * wandering monster whose group has it, else the nearest spawn it lives at), `fishing:<river|deep|sea|ice>` (the
 * nearest fishing spot of that kind; Old Wendel while the party has no rod). A list = the nearest one still valid, all of
 * one kind (several chests); a step that must go somewhere first gets a step of its own (a collect objective).
 */
export type QuestTarget = string | string[];
export interface QuestStepDef { text: string; objective?: QuestObjective; target?: QuestTarget }
export interface QuestDef {
  title: string;
  main?: boolean;
  giver?: string;
  requires?: { quest: string; step: number };
  steps: QuestStepDef[];
  doneText?: string;
  rewards?: { gold?: number; items?: Record<string, number> };
}
export interface QuestsFile { flags: Record<string, string>; quests: Record<string, QuestDef> }
export interface CastFile { speakers: Record<string, { name: string; portrait?: string }>; npcs: Record<string, { hideWhen?: string }> }
export interface CreditLine { title?: string; heading?: string; text?: string }
export interface WorldFile {
  valley: string;
  regions: Record<string, { name: string; kind: string }>;
  blockers: { id: string; place: string; offset?: [number, number]; radius: number; while: string }[];
  credits: CreditLine[];
}
