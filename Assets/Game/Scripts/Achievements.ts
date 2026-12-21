// Achievements (Story/Achievements.json): each one unlocks when all its conditions hold — the condition language of
// the data files (`flag:x`, `step:main>=3`, `done:vow`, `member:mira`) plus `stat:<name><op><n>` counters computed
// from the save (statOf). Unlocks belong to the player, not to a save slot: they are kept in PlayerPrefs, so a
// New Game or another slot never loses them. Desktop / mobile builds can mirror them to a platform later
// (`onUnlock`).
import { PlayerPrefs } from '@pia/core';
import { ENEMIES } from './Data';
import type { SaveData } from './State';
import type { StatId } from './StorySpec';

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  /** an emoji / glyph shown in the popup and the list */
  icon: string;
  /** every condition must hold */
  when: string[];
  /** shown as ??? until unlocked (story spoilers) */
  hidden?: boolean;
}
export interface AchievementsFile {
  achievements: AchievementDef[];
}

/** A counter of the save for `stat:` conditions. */
export function statOf(d: SaveData, id: StatId): number {
  const flags = d.flags;
  const prefixed = (p: string) => {
    let n = 0;
    for (const k in flags) if (k.startsWith(p) && flags[k] > 0) n++;
    return n;
  };
  switch (id) {
    case 'kills': {
      let n = 0;
      for (const k in flags) if (k.startsWith('kills:')) n += flags[k];
      return n;
    }
    case 'kinds': return prefixed('kills:');
    case 'notes': {
      let n = 0;
      for (const [eid, e] of Object.entries(ENEMIES)) if ((flags[`kills:${eid}`] ?? 0) > 0 && e.weak.every((t) => (flags[`weak:${eid}:${t}`] ?? 0) > 0)) n++;
      return n;
    }
    case 'chests': return d.chests.length;
    case 'crests': return d.crests?.length ?? 0;
    case 'shrines': return d.shrines?.length ?? 0;
    case 'fish': {
      let n = 0;
      for (const [k, f] of Object.entries(d.fish ?? {})) if (k !== 'oldboot') n += f.n;
      return n;
    }
    case 'fish_kinds': return Object.keys(d.fish ?? {}).filter((k) => k !== 'oldboot').length;
    case 'level': return Math.max(0, ...d.party.map((m) => m.level), ...(d.bench ?? []).map((m) => m.level));
    case 'gold': return d.gold;
    case 'quests': return Object.entries(d.quests).filter(([k, q]) => k !== 'main' && q.done).length;
    case 'ultimates': return d.party.reduce((n, m) => n + (m.learned?.length ?? 0), 0);
    case 'lairs': return prefixed('lair:');
    case 'forge': return Math.max(0, ...Object.values(d.forge ?? {}));
    case 'ngplus': return d.ngPlus ?? 0;
    case 'days': return d.day ?? 0;
  }
}

const PREFS_KEY = 'cloudvale.achievements';

export class AchievementBook {
  /** unlock times (ms since 1970) by id */
  readonly unlocked: Record<string, number>;
  /** called once per new unlock (the popup; a platform's achievements later) */
  onUnlock: ((a: AchievementDef) => void) | null = null;

  constructor(readonly defs: AchievementDef[], private cond: (c: string) => boolean) {
    let saved: Record<string, number> = {};
    try {
      saved = JSON.parse(PlayerPrefs.getString(PREFS_KEY, '{}')) ?? {};
    } catch {
      /* broken: start over */
    }
    this.unlocked = saved;
  }

  get count() {
    return this.defs.filter((a) => this.unlocked[a.id]).length;
  }

  /** Unlocks every achievement whose conditions now hold (call after battles, events, in the field now and then). */
  check() {
    let changed = false;
    for (const a of this.defs) {
      if (this.unlocked[a.id] || !a.when.every((c) => this.cond(c))) continue;
      this.unlocked[a.id] = Date.now();
      changed = true;
      this.onUnlock?.(a);
    }
    if (changed) {
      PlayerPrefs.setString(PREFS_KEY, JSON.stringify(this.unlocked));
      PlayerPrefs.save();
    }
  }
}
