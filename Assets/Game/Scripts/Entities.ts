// Marker components placed by the world generator; the GameManager finds them and runs their behaviour.
import { MonoBehaviour, field } from '@pia/core';

/** A villager / story character: talks when the player presses Space next to them. */
export class Npc extends MonoBehaviour {
  npcId = '';
  @field({ tooltip: 'Wander radius around the start point (0 = stands still).' })
  wander = 0;
}

/** A treasure chest (contents in Data.CHESTS). */
export class Chest extends MonoBehaviour {
  chestId = '';
}

/** A lantern shrine: save the game and rest (full heal). */
export class SavePoint extends MonoBehaviour {
  shrineId = '';
  label = '';
}

/** Where a wandering monster appears (encounter table of `region`). */
export class EnemySpawn extends MonoBehaviour {
  spawnId = '';
  @field({ type: 'enum', options: ['meadow', 'riverside', 'forest', 'ruins', 'coast', 'isle', 'frostroad', 'frostlake', 'summit', 'undercroft', 'deep'] })
  region = 'meadow';
}

/** A Lantern Crest shrine: finding it gives the party the crest (Data.CRESTS) to wear as a secondary job. */
export class CrestShrine extends MonoBehaviour {
  crestId = '';
}

/** The lair of a mini-boss (Data.LAIRS / ENEMIES): it waits here until defeated (flag `lair:<enemyId>`). */
export class BossLair extends MonoBehaviour {
  enemyId = '';
}

/** A story event that runs when the player walks within `radius`. */
export class EventTrigger extends MonoBehaviour {
  eventId = '';
  radius = 5;
}

/** A barrier that blocks the way until the story flag `flag` is set (`night`: open only at night). */
export class Gate extends MonoBehaviour {
  flag = '';
  radius = 3;
  @field({ tooltip: 'Open only at night (the Moon Door of the Undercroft).' })
  night = false;
}

/** A way to another area or place: interacting travels to `to` (Places.json "travel"), if `requires` holds. */
export class TravelPoint extends MonoBehaviour {
  to = '';
  label = '';
  @field({ tooltip: 'Condition (Quests.json style: member:x, flag:x, step:q>=n, done:q); empty = always open.' })
  requires = '';
  @field({ tooltip: 'Shown when the condition does not hold.' })
  lock = '';
}

/** A plaque / note: interacting runs the ink knot. */
export class Lore extends MonoBehaviour {
  knot = '';
  label = 'Read';
}

/** One switch of a puzzle (Undercroft braziers / mirrors): interacting toggles / turns it. */
export class PuzzleSwitch extends MonoBehaviour {
  puzzle = '';
  index = 0;
}

/** Active only while the story flag is set (`show` = false: hidden while it is set). */
export class FlagObject extends MonoBehaviour {
  flag = '';
  show = true;
}

/** A place to fish (Data.FISH): `river` = the Silvermere's banks, `deep` = the pools beside the bridge. */
export class FishingSpot extends MonoBehaviour {
  @field({ type: 'enum', options: ['river', 'deep', 'sea', 'ice'] })
  kind = 'river';
}
