import { Camera, GameObject, Material, MeshRenderer, MonoBehaviour, Time, Transform, field, instantiate } from '@pia/core';

export type Facing = 'down' | 'up' | 'left' | 'right';
export type Pose = 'idle' | 'walk' | 'battle' | 'attack' | 'cast' | 'hurt' | 'ko' | 'victory' | 'guard' | 'item' | 'kneel';

/**
 * A pixel-art character drawn on a camera-facing quad (child "Sprite") with the Cloudvale/Pixel Sprite shader:
 * picks the frame of its sheet from the facing / pose / time and writes it into the material's `_Frame`.
 * Sheet layouts: 'character' = 8 x 6 frames of 32 x 40 px (rows down / up / left / right: idle 0-1, walk 2-5;
 * row 4 battle idle 0-1, attack 2-4, cast 5-6, hurt 7; row 5 KO 0, victory 1-2, guard 3, item 4, kneel 6),
 * 'monster' = 4 x 2 frames (idle 0-1, attack 2-3; hurt 4, cast 5).
 *
 * Shadows: the sprite quad faces the camera and doesn't cast (a custom shader's clip() isn't seen by the shadow
 * pass: it would cast its whole quad). A twin quad "ShadowCaster" turned toward the sun casts instead: an invisible
 * built-in Unlit/Cutout material (alpha 0 = never drawn, three's depth material keeps the map + alpha test) showing
 * the same frame through its tiling / offset. Plus the soft contact blob "Shadow" under the feet (smaller and
 * lighter while the sprite hops).
 */
export class PixelActor extends MonoBehaviour {
  @field({ tooltip: 'Sprite sheet id (Assets/Game/Art).' })
  sheet = 'alden';
  @field({ type: 'enum', options: ['character', 'monster'] })
  layout = 'character';
  @field({ type: 'enum', options: ['down', 'up', 'left', 'right'] })
  facing = 'down';
  @field({ tooltip: 'Metres per sheet pixel.' })
  pixelSize = 0.05;
  /** frame size in pixels (monsters: their size) */
  frameW = 32;
  frameH = 40;

  /** sheet id → material (filled by the GameManager) */
  static materials = new Map<string, Material>();

  pose: Pose = 'idle';
  moving = false;
  /** walk cycle speed (1 = walking pace; the field sets it from the actual speed) */
  animRate = 1;
  flash = 0;
  flipX = false;
  tint: [number, number, number, number] = [1, 1, 1, 1];
  /** while > 0, `pose` is shown for that long then returns to `returnPose` */
  private _poseTime = 0;
  private _returnPose: Pose = 'idle';
  private _t = Math.random() * 10;
  /** walk cycle phase in frames: advances with animRate, so a run or a glide to a stop keeps the feet in step */
  private _walk = 0;
  private _renderer: MeshRenderer | null = null;
  private _sprite: Transform | null = null;
  private _mat: Material | null = null;
  private _frameKey = '';
  private _flashKey = -1;
  private _flipKey = -1;
  private _tintKey = '';
  private _appliedSheet = '';
  private _caster: Transform | null = null;
  private _casterRenderer: MeshRenderer | null = null;
  private _casterMat: Material | null = null;
  private _casterYaw = NaN;
  private _casterOn = true;
  private _blob: Transform | null = null;
  private _blobMat: Material | null = null;
  private _blobScale: [number, number, number] = [0.9, 1, 0.55];
  private _blobAlpha = 0.55;
  private _hop = 0;
  private static _sunAt = -10;
  private static _sunYaw = 30;

  /** Yaw (degrees) that turns a quad's face toward the sun (refreshed once a second). */
  static sunYaw(): number {
    if (Time.unscaledTime - PixelActor._sunAt > 1) {
      PixelActor._sunAt = Time.unscaledTime;
      const sun = GameObject.find('Sun');
      if (sun) {
        const f = sun.transform.forward;
        if (Math.abs(f.x) + Math.abs(f.z) > 1e-4) PixelActor._sunYaw = (Math.atan2(-f.x, -f.z) * 180) / Math.PI;
      }
    }
    return PixelActor._sunYaw;
  }

  awake() {
    this._sprite = this.transform.find('Sprite');
    this._renderer = this._sprite?.getComponent(MeshRenderer) ?? null;
    this._blob = this.transform.find('Shadow');
    if (this._blob) {
      const sc = this._blob.localScale;
      this._blobScale = [sc.x, sc.y, sc.z];
    }
    if (this._sprite && !this._caster) {
      const go = instantiate(this._sprite.gameObject, this.transform);
      go.name = 'ShadowCaster';
      this._caster = go.transform;
      this._casterRenderer = go.getComponent(MeshRenderer);
      const m = Material.create('Unlit/Cutout');
      m.setColor('_Color', [1, 1, 1, 0]);
      m.setFloat('_Cutoff', 0.5);
      this._casterMat = m;
      if (this._casterRenderer) {
        this._casterRenderer.sharedMaterial = m;
        this._casterRenderer.castShadows = true;
        this._casterRenderer.receiveShadows = false;
      }
    }
  }

  /** The blob's resting size (spawned monsters scale it to their size). */
  setBlobScale(x: number, z: number) {
    this._blobScale = [x, 1, z];
    this._blob?.setLocalScale(x, 1, z);
  }

  start() {
    this.setSheet(this.sheet, this.layout, this.frameW, this.frameH);
  }

  /** Changes the sheet (template clones become anyone). */
  setSheet(sheet: string, layout = this.layout, frameW = this.frameW, frameH = this.frameH) {
    this.sheet = sheet;
    this.layout = layout;
    this.frameW = frameW;
    this.frameH = frameH;
    if (!this._renderer) this.awake();
    const shared = PixelActor.materials.get(sheet);
    if (this._renderer && shared && this._appliedSheet !== sheet) {
      this._renderer.sharedMaterial = shared;
      this._mat = this._renderer.material;
      this._appliedSheet = sheet;
      this._frameKey = '';
      this._flashKey = -1;
      this._flipKey = -1;
      this._tintKey = '';
    } else if (this._renderer && !this._mat) this._mat = this._renderer.material;
    if (this._sprite) this._sprite.setLocalScale(frameW * this.pixelSize, frameH * this.pixelSize, 1);
    if (this._caster) this._caster.setLocalScale(frameW * this.pixelSize, frameH * this.pixelSize, 1);
    const tex = shared?.getTexture('_MainTex') ?? this._renderer?.sharedMaterial?.getTexture('_MainTex');
    if (this._casterMat && tex) this._casterMat.setTexture('_MainTex', tex);
  }

  /** Plays a pose once for `seconds`, then goes back to `then`. */
  play(pose: Pose, seconds: number, then: Pose = this._poseTime > 0 ? this._returnPose : this.pose) {
    this._returnPose = then;
    this.pose = pose;
    this._poseTime = seconds;
    this._t = 0;
  }

  setFlashColor(c: number[]) {
    if (!this._mat) this.start();
    this._mat?.setColor('_FlashColor', c);
  }

  setPose(pose: Pose) {
    this.pose = pose;
    this._poseTime = 0;
  }

  lateUpdate() {
    const dt = Time.deltaTime;
    this._t += dt;
    if (this.moving || this.pose === 'walk') this._walk = (this._walk + dt * 8 * this.animRate) % 4;
    if (this._poseTime > 0) {
      this._poseTime -= dt;
      if (this._poseTime <= 0) {
        this.pose = this._returnPose;
        this._t = 0;
      }
    }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3);
    const cam = Camera.main;
    if (cam && this._sprite) this._sprite.rotation = cam.transform.rotation;
    // a little hop while cheering; the contact blob shrinks and fades with the height
    const hop = this.pose === 'victory' ? Math.abs(Math.sin(this._t * 7)) * 0.22 : 0;
    if (hop !== this._hop) {
      this._hop = hop;
      this._sprite?.setLocalPosition(0, hop, 0);
      this._caster?.setLocalPosition(0, hop, 0);
      if (this._blob) {
        const k = 1 / (1 + hop * 2.2);
        this._blob.setLocalScale(this._blobScale[0] * k, 1, this._blobScale[2] * k);
        const r = this._blob.getComponent(MeshRenderer);
        if (r && !this._blobMat) {
          this._blobMat = r.material;
          this._blobAlpha = this._blobMat?.getColor('_Color').a ?? 0.55;
        }
        if (this._blobMat) {
          const c = this._blobMat.getColor('_Color');
          this._blobMat.setColor('_Color', [c.r, c.g, c.b, this._blobAlpha * k * k]);
        }
      }
    }
    if (this._caster) {
      const yaw = PixelActor.sunYaw();
      if (yaw !== this._casterYaw) {
        this._casterYaw = yaw;
        this._caster.setLocalEulerAngles(0, yaw, 0);
      }
      const on = this.tint[3] > 0.35;
      if (on !== this._casterOn && this._casterRenderer) {
        this._casterOn = on;
        this._casterRenderer.enabled = on;
      }
    }
    this._applyFrame();
  }

  private _frame(): [number, number] {
    const t = this._t;
    if (this.layout === 'monster') {
      switch (this.pose) {
        case 'attack':
          return [t < 0.18 ? 2 : 3, 0];
        case 'hurt':
        case 'ko':
          return [0, 1];
        case 'cast':
          return [1, 1];
        default:
          return [Math.floor(t * 2.6) % 2, 0];
      }
    }
    const row = { down: 0, up: 1, left: 2, right: 3 }[this.facing as Facing] ?? 0;
    switch (this.pose) {
      case 'walk':
        return [2 + (Math.floor(this._walk) % 4), row];
      case 'battle':
        return [Math.floor(t * 2.2) % 2, 4];
      case 'attack':
        return [2 + Math.min(2, Math.floor(t / 0.09)), 4];
      case 'cast':
        return [5 + (Math.floor(t * 5) % 2), 4];
      case 'hurt':
        return [7, 4];
      case 'ko':
        return [0, 5];
      case 'victory':
        return [1 + (Math.floor(t * 3) % 2), 5];
      case 'guard':
        return [3, 5];
      case 'item':
        return [4, 5];
      case 'kneel':
        return [6, 5];
      default:
        return [this.moving ? 2 + (Math.floor(this._walk) % 4) : Math.floor(t * 1.6) % 2, row];
    }
  }

  private _applyFrame() {
    const m = this._mat;
    if (!m) return;
    const [c, r] = this._frame();
    const cols = this.layout === 'monster' ? 4 : 8, rows = this.layout === 'monster' ? 2 : 6;
    const key = `${c},${r}`;
    if (key !== this._frameKey) {
      this._frameKey = key;
      // the importer's uv v goes up from the image bottom; inset half a texel against bleeding
      const iw = cols * this.frameW, ih = rows * this.frameH;
      const u = c / cols + 0.05 / iw, v = 1 - (r + 1) / rows + 0.05 / ih;
      const w = 1 / cols - 0.1 / iw, h = 1 / rows - 0.1 / ih;
      m.setVector('_Frame', [u, v, w, h]);
      // the caster shows the same frame (mirrored like the sprite) through the texture's tiling / offset
      this._casterMat?.setTextureScaleOffset('_MainTex', this.flipX ? [-w, h, u + w, v] : [w, h, u, v]);
    }
    const fl = Math.round(this.flash * 40) / 40;
    if (fl !== this._flashKey) {
      this._flashKey = fl;
      m.setFloat('_Flash', fl);
    }
    const flip = this.flipX ? 1 : 0;
    if (flip !== this._flipKey) {
      if (this._flipKey !== -1) this._frameKey = ''; // re-mirror the caster next frame
      this._flipKey = flip;
      m.setFloat('_FlipX', flip);
    }
    const tk = this.tint.join(',');
    if (tk !== this._tintKey) {
      this._tintKey = tk;
      m.setColor('_Color', this.tint);
    }
  }
}
