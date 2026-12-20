import { MonoBehaviour, Time, Transform, Vector3, field } from '@pia/core';

/**
 * The fixed 3/4 diorama camera: looks north (−z) from above at `pitch` degrees, `distance` metres from what it
 * follows. Battles and cutscenes give it a point to frame instead (`frame`), with its own distance / pitch.
 */
export class CameraRig extends MonoBehaviour {
  @field({ min: 2 }) distance = 19;
  @field({ range: [10, 80] }) pitch = 38;
  yaw = 0;
  @field({ tooltip: 'Height above the target the camera aims at.' }) height = 1;
  @field({ tooltip: 'Follow sharpness (1/s).' }) sharpness = 6;
  @field({ tooltip: 'Look ahead of the followed target (seconds of its velocity).' }) lookAhead = 0.22;

  /** velocity of what is followed (m/s, set by the field each frame): the camera leads it a little */
  readonly velocity = new Vector3();
  private _lead = new Vector3();

  target: Transform | null = null;
  private _framePoint: Vector3 | null = null;
  private _frameDist = 0;
  private _framePitch = 0;
  private _aim = new Vector3();
  private _dist = 19;
  private _pitchNow = 38;
  private _shake = 0;
  private _snapped = false;

  follow(t: Transform | null) {
    this.target = t;
    this._framePoint = null;
  }

  /** Frames a point (battles, cutscenes) until `follow` is called again. */
  frame(p: Vector3, distance = this.distance, pitch = this.pitch) {
    this._framePoint = p.clone();
    this._frameDist = distance;
    this._framePitch = pitch;
  }

  shake(amount = 0.25) {
    this._shake = Math.max(this._shake, amount);
  }

  snap() {
    this._snapped = false;
    this._lead.set(0, 0, 0);
  }

  lateUpdate() {
    const dt = Math.min(Time.unscaledDeltaTime, 0.05);
    let want: Vector3 | null = null, dist = this.distance, pitch = this.pitch;
    if (this._framePoint) {
      want = this._framePoint;
      dist = this._frameDist;
      pitch = this._framePitch;
    } else if (this.target) want = this.target.position;
    if (!want) return;
    // lead the walk a little (eased, so starting / stopping never jerks the view)
    const lk = 1 - Math.exp(-2.2 * dt), lead = this._framePoint ? 0 : this.lookAhead;
    this._lead.x += (this.velocity.x * lead - this._lead.x) * lk;
    this._lead.z += (this.velocity.z * lead - this._lead.z) * lk;
    const k = this._snapped ? 1 - Math.exp(-this.sharpness * dt) : 1;
    this._aim.x += (want.x + this._lead.x - this._aim.x) * k;
    this._aim.y += (want.y + this.height - this._aim.y) * k;
    this._aim.z += (want.z + this._lead.z - this._aim.z) * k;
    this._dist += (dist - this._dist) * (this._snapped ? 1 - Math.exp(-3 * dt) : 1);
    this._pitchNow += (pitch - this._pitchNow) * (this._snapped ? 1 - Math.exp(-3 * dt) : 1);
    this._snapped = true;
    const p = (this._pitchNow * Math.PI) / 180, y = (this.yaw * Math.PI) / 180;
    let sx = 0, sy = 0;
    if (this._shake > 0) {
      this._shake = Math.max(0, this._shake - dt * 1.2);
      sx = (Math.random() - 0.5) * this._shake;
      sy = (Math.random() - 0.5) * this._shake;
    }
    const cx = this._aim.x + Math.sin(y) * Math.cos(p) * this._dist + sx;
    const cy = this._aim.y + Math.sin(p) * this._dist + sy;
    const cz = this._aim.z + Math.cos(y) * Math.cos(p) * this._dist;
    this.transform.position = new Vector3(cx, cy, cz);
    this.transform.setLocalEulerAngles(-this._pitchNow, this.yaw, 0);
  }
}
