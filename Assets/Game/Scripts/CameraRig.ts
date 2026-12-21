import { MonoBehaviour, Time, Transform, Vector3, field } from '@pia/core';

/**
 * The fixed 3/4 diorama camera: looks north (−z) from above at `pitch` degrees, `distance` metres from what it
 * follows. Battles and cutscenes give it a point to frame instead (`frame`), with its own distance / pitch; cutscene
 * shots (`shot`: ink `> camera`) also turn it around the point (yaw) and move over a set time with an ease in-out.
 */
/** An angle in −180..180°. */
const wrapYaw = (y: number) => ((((y + 180) % 360) + 360) % 360) - 180;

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
  /** the yaw the camera turns to (cutscene shots; 0 = looking north) */
  private _yawWant = 0;
  /** a timed move (shot with seconds > 0): where it started, how far along */
  private _tween: { t: number; dur: number; ax: number; ay: number; az: number; dist: number; pitch: number; yaw: number } | null = null;

  follow(t: Transform | null) {
    this.target = t;
    this._framePoint = null;
    this._yawWant = 0;
    this._tween = null;
    this.yaw = wrapYaw(this.yaw);
  }

  /**
   * A cutscene shot: frames `p` from `distance` m at `pitch`°, turned `yaw`° around it, getting there in `seconds`
   * (eased in and out; 0 = the usual soft follow).
   */
  shot(p: Vector3, distance: number, pitch: number, yaw: number, seconds: number) {
    // (an orbit ends at 360°: start from the same direction in −180..180 so the next shot doesn't spin back)
    this.yaw = wrapYaw(this.yaw);
    if (seconds > 0) this._tween = { t: 0, dur: seconds, ax: this._aim.x, ay: this._aim.y, az: this._aim.z, dist: this._dist, pitch: this._pitchNow, yaw: this.yaw };
    else this._tween = null;
    this.frame(p, distance, pitch);
    this._yawWant = yaw;
  }

  /** Frames a point (battles, cutscenes) until `follow` is called again. */
  frame(p: Vector3, distance = this.distance, pitch = this.pitch) {
    this._framePoint = p.clone();
    this._frameDist = distance;
    this._framePitch = pitch;
  }

  /** a point is framed (battles, cutscenes) instead of following */
  get framing() {
    return this._framePoint !== null;
  }

  /** the framing distance / pitch now (pan shots keep them) */
  get frameDistance() {
    return this._dist;
  }
  get framePitch() {
    return this._pitchNow;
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
    const tw = this._snapped ? this._tween : null;
    if (tw) {
      // a timed shot: smoothstep from where the camera was
      tw.t += dt;
      const u = Math.min(1, tw.t / tw.dur), s = u * u * (3 - 2 * u);
      this._aim.x = tw.ax + (want.x - tw.ax) * s;
      this._aim.y = tw.ay + (want.y + this.height - tw.ay) * s;
      this._aim.z = tw.az + (want.z - tw.az) * s;
      this._dist = tw.dist + (dist - tw.dist) * s;
      this._pitchNow = tw.pitch + (pitch - tw.pitch) * s;
      this.yaw = tw.yaw + (this._yawWant - tw.yaw) * s;
      if (u >= 1) this._tween = null;
    } else {
      const k = this._snapped ? 1 - Math.exp(-this.sharpness * dt) : 1;
      this._aim.x += (want.x + this._lead.x - this._aim.x) * k;
      this._aim.y += (want.y + this.height - this._aim.y) * k;
      this._aim.z += (want.z + this._lead.z - this._aim.z) * k;
      const k3 = this._snapped ? 1 - Math.exp(-3 * dt) : 1;
      this._dist += (dist - this._dist) * k3;
      this._pitchNow += (pitch - this._pitchNow) * k3;
      this.yaw += (this._yawWant - this.yaw) * k3;
    }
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
