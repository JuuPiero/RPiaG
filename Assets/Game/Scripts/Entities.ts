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
  @field({ type: 'enum', options: ['meadow', 'riverside', 'forest', 'ruins'] })
  region = 'meadow';
}

/** A story event that runs when the player walks within `radius`. */
export class EventTrigger extends MonoBehaviour {
  eventId = '';
  radius = 5;
}

/** A barrier that blocks the way until the story flag `flag` is set. */
export class Gate extends MonoBehaviour {
  flag = '';
  radius = 3;
}
