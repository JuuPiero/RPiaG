// Every game input as Input System actions (com.pia.inputsystem): keyboard + gamepad bindings for menus, walking,
// running, the map, battle speed / auto. The player can rebind the first keyboard key and the first gamepad button of
// each action (Settings ▸ Controls); overrides are saved as Unity's JSON in PlayerPrefs. Hints on screen follow the
// device used last ('kb' or 'pad').
import { PlayerPrefs, Vector2 } from '@pia/core';
import { Gamepad, InputActionMap, type InputAction, type InputControl, type InputDevice } from 'com.pia.inputsystem';

export type ActionId = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'menu' | 'run' | 'map' | 'speed' | 'auto';

interface ActionDef {
  id: ActionId;
  label: string;
  keys: string[];
  pad: string[];
  /** shown in Settings ▸ Controls (directions are fixed to arrows / WASD + d-pad / stick, but rebindable too) */
  rebind: boolean;
}

const DEFS: ActionDef[] = [
  { id: 'up', label: 'Up', keys: ['upArrow', 'w'], pad: ['dpad/up', 'leftStick/up'], rebind: true },
  { id: 'down', label: 'Down', keys: ['downArrow', 's'], pad: ['dpad/down', 'leftStick/down'], rebind: true },
  { id: 'left', label: 'Left', keys: ['leftArrow', 'a'], pad: ['dpad/left', 'leftStick/left'], rebind: true },
  { id: 'right', label: 'Right', keys: ['rightArrow', 'd'], pad: ['dpad/right', 'leftStick/right'], rebind: true },
  { id: 'ok', label: 'Confirm / Talk', keys: ['space', 'enter', 'z', 'numpadEnter'], pad: ['buttonSouth'], rebind: true },
  { id: 'back', label: 'Cancel', keys: ['escape', 'x', 'backspace'], pad: ['buttonEast'], rebind: true },
  { id: 'menu', label: 'Menu', keys: ['tab'], pad: ['start', 'buttonNorth'], rebind: true },
  { id: 'run', label: 'Run', keys: ['leftShift', 'rightShift'], pad: ['buttonWest', 'rightTrigger'], rebind: true },
  { id: 'map', label: 'Map', keys: ['m'], pad: ['select'], rebind: true },
  { id: 'speed', label: 'Battle Speed', keys: ['f'], pad: ['rightShoulder'], rebind: true },
  { id: 'auto', label: 'Auto-Battle', keys: ['r'], pad: ['leftShoulder'], rebind: true },
];

const PAD_NAMES: Record<string, string> = {
  buttonSouth: 'A', buttonEast: 'B', buttonWest: 'X', buttonNorth: 'Y', start: 'Start', select: 'Select',
  leftShoulder: 'LB', rightShoulder: 'RB', leftTrigger: 'LT', rightTrigger: 'RT', leftStickPress: 'L3', rightStickPress: 'R3',
  'dpad/up': 'D-Pad ↑', 'dpad/down': 'D-Pad ↓', 'dpad/left': 'D-Pad ←', 'dpad/right': 'D-Pad →',
  'leftStick/up': 'Stick ↑', 'leftStick/down': 'Stick ↓', 'leftStick/left': 'Stick ←', 'leftStick/right': 'Stick →',
};

const KEY_NAMES: Record<string, string> = {
  'Up Arrow': '↑', 'Down Arrow': '↓', 'Left Arrow': '←', 'Right Arrow': '→', Escape: 'Esc', 'Left Shift': 'Shift', 'Right Shift': 'Shift',
  'Left Control': 'Ctrl', 'Right Control': 'Ctrl', 'Left Alt': 'Alt', 'Right Alt': 'Alt', 'Numpad Enter': 'Enter',
};

/** Hint names while the touch controls are used (Touch.ts buttons). */
const TOUCH_NAMES: Partial<Record<ActionId, string>> = { ok: 'A', back: 'B', menu: '☰', map: 'Map', run: 'Stick to the rim', speed: '»', auto: 'Auto' };

const PREFS_KEY = 'cloudvale.bindings';

class ControlsImpl {
  readonly map = new InputActionMap('Cloudvale');
  private actions = new Map<ActionId, InputAction>();
  private stick!: InputAction;
  private readonly stickValue = new Vector2(0, 0);
  /** the device the player used last: hints follow it */
  scheme: 'kb' | 'pad' | 'touch' = 'kb';
  /** the touch controls' virtual gamepad (Touch.ts): its input switches the hints to 'touch' */
  touchDevice: InputDevice | null = null;
  /** bumped whenever bindings or the scheme change (hint texts redraw) */
  version = 0;
  private rebinding = false;

  constructor() {
    for (const d of DEFS) {
      const a = this.map.addAction(d.id, { type: 'Button' });
      for (const k of d.keys) a.addBinding(`<Keyboard>/${k}`, { groups: 'Keyboard' });
      for (const p of d.pad) a.addBinding(`<Gamepad>/${p}`, { groups: 'Gamepad' });
      this.actions.set(d.id, a);
    }
    this.stick = this.map.addAction('stick', { type: 'Value', expectedControlType: 'Vector2' });
    this.stick.addBinding('<Gamepad>/leftStick', { groups: 'Gamepad' });
    const saved = PlayerPrefs.getString(PREFS_KEY, '');
    if (saved) {
      try {
        this.map.loadBindingOverridesFromJson(saved);
      } catch {
        /* old / broken overrides: defaults */
      }
    }
    this.map.enable();
  }

  get defs(): readonly ActionDef[] {
    return DEFS;
  }

  action(id: ActionId): InputAction {
    return this.actions.get(id)!;
  }

  down(id: ActionId): boolean {
    if (this.rebinding) return false;
    const a = this.actions.get(id)!;
    if (!a.wasPressedThisFrame()) return false;
    this.noteDevice(a.activeControl);
    return true;
  }

  held(id: ActionId): boolean {
    return !this.rebinding && this.actions.get(id)!.isPressed();
  }

  /** The left stick past its dead zone (zero without a gamepad); read it at once, it is reused. */
  move(): Vector2 {
    if (this.rebinding) return this.stickValue.set(0, 0), this.stickValue;
    this.stick.readValueInto(this.stickValue);
    if (this.stickValue.x * this.stickValue.x + this.stickValue.y * this.stickValue.y > 0.04) this.noteDevice(this.stick.activeControl);
    return this.stickValue;
  }

  private noteDevice(c: InputControl | null) {
    if (c) this.setScheme(c.device === this.touchDevice ? 'touch' : c.device instanceof Gamepad ? 'pad' : 'kb');
  }

  setScheme(s: 'kb' | 'pad' | 'touch') {
    if (s === this.scheme) return;
    this.scheme = s;
    this.version++;
  }

  // ---------------------------------------------------------------- names
  /** Index of the first binding of a group ('Keyboard' / 'Gamepad'). */
  bindingIndex(id: ActionId, group: 'Keyboard' | 'Gamepad'): number {
    const list = this.actions.get(id)!.bindings;
    for (let i = 0; i < list.length; i++) if (list[i].groups.split(';').includes(group)) return i;
    return -1;
  }

  /** The name of the first key / button of an action for a group. */
  name(id: ActionId, group: 'Keyboard' | 'Gamepad'): string {
    const a = this.actions.get(id)!;
    const i = this.bindingIndex(id, group);
    if (i < 0) return '—';
    const path = a.bindings[i].effectivePath;
    if (group === 'Gamepad') {
      const k = path.replace(/^<Gamepad>\//, '');
      return PAD_NAMES[k] ?? a.getBindingDisplayString(i, { short: true });
    }
    const n = a.getBindingDisplayString(i, { short: true }) || '—';
    return KEY_NAMES[n] ?? n;
  }

  /** The key / button to show in a hint, for the device used last. */
  hint(id: ActionId): string {
    if (this.scheme === 'touch') return TOUCH_NAMES[id] ?? this.name(id, 'Gamepad');
    return this.name(id, this.scheme === 'pad' ? 'Gamepad' : 'Keyboard');
  }

  /** "Move" hint: arrows / WASD or the stick. */
  moveHint(): string {
    if (this.scheme === 'pad') return 'Stick / D-Pad';
    if (this.scheme === 'touch') return 'Stick';
    const keys = ['up', 'left', 'down', 'right'].map((d) => this.name(d as ActionId, 'Keyboard')).join('');
    return keys === '↑←↓→' ? 'WASD / ←↑↓→' : keys;
  }

  // ---------------------------------------------------------------- rebinding
  /** Waits for a key (or a gamepad button) for the first binding of `group`; resolves false when cancelled. */
  rebind(id: ActionId, group: 'Keyboard' | 'Gamepad'): Promise<boolean> {
    const a = this.actions.get(id)!;
    const index = this.bindingIndex(id, group);
    if (index < 0) return Promise.resolve(false);
    this.rebinding = true;
    this.map.disable();
    return new Promise((resolve) => {
      const done = (ok: boolean) => {
        this.map.enable();
        // the key that finished the rebinding must not also confirm the menu underneath
        setTimeout(() => (this.rebinding = false), 120);
        if (ok) this.save();
        this.version++;
        resolve(ok);
      };
      const op = a.performInteractiveRebinding(index).withControlsExcluding('<Mouse>').withControlsExcluding('<Touchscreen>');
      // (a device-only path excludes the whole device; Esc cancels, 8 s without input cancels too)
      if (group === 'Keyboard') op.withControlsExcluding('<Gamepad>');
      else op.withControlsExcluding('<Keyboard>');
      op.withCancelingThrough('<Keyboard>/escape')
        .withTimeout(8)
        .onComplete((op) => {
          op.dispose();
          done(true);
        })
        .onCancel((op) => {
          op.dispose();
          done(false);
        })
        .start();
    });
  }

  resetBindings() {
    this.map.removeAllBindingOverrides();
    this.save();
    this.version++;
  }

  private save() {
    PlayerPrefs.setString(PREFS_KEY, this.map.saveBindingOverridesAsJson());
    PlayerPrefs.save();
  }
}

let instance: ControlsImpl | null = null;
/** The game's actions (created on first use, after the Input System is loaded). */
export function controls(): ControlsImpl {
  return (instance ??= new ControlsImpl());
}
export type Controls = ControlsImpl;
