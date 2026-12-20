import { MonoBehaviour, field } from '@pia/core';

/** Marks the player object; the GameManager moves it (walk / run speeds in m/s). */
export class PlayerController extends MonoBehaviour {
  @field({ min: 0 }) walkSpeed = 4.4;
  @field({ min: 0 }) runSpeed = 7.2;
}
