// Touch controls for phones and tablets: a stick (the left part of the screen: it appears where the thumb lands) and
// a few buttons drawn in the UI document. They drive a virtual Gamepad of com.pia.inputsystem — the same kind of
// shared device its OnScreenStick / OnScreenButton use — so every action bound to the gamepad works unchanged
// (Controls.ts). Pushing the stick to its rim runs. Menus and dialogue are tapped directly (Ui.ts lists / dialog).
import { Gamepad, type InputControl, InputSystem } from 'com.pia.inputsystem';

/** Which buttons a mode shows (the stick shows in the field only). */
type TouchMode = 'field' | 'battle' | 'other' | 'none';

interface ButtonDef {
  id: string;
  /** the gamepad control it presses */
  control: string;
  label: string;
  modes: TouchMode[];
}

const BUTTONS: ButtonDef[] = [
  { id: 'ok', control: 'buttonSouth', label: 'A', modes: ['field', 'battle', 'other'] },
  { id: 'back', control: 'buttonEast', label: 'B', modes: ['field', 'battle', 'other'] },
  { id: 'menu', control: 'start', label: '☰', modes: ['field'] },
  { id: 'map', control: 'select', label: 'Map', modes: ['field'] },
  { id: 'auto', control: 'leftShoulder', label: 'Auto', modes: ['battle'] },
  { id: 'speed', control: 'rightShoulder', label: '»', modes: ['battle'] },
  // Boost: fewer / more BP on the chosen command (left / right on a battle list)
  { id: 'bpless', control: 'dpad/left', label: '−BP', modes: ['battle'] },
  { id: 'bpmore', control: 'dpad/right', label: '+BP', modes: ['battle'] },
];

/** The stick's travel in panel pixels (the UI panel is 1280 x 720, scaled to the screen). */
const RANGE = 64;
/** Past this deflection the party runs (the run button is held). */
const RUN_AT = 0.92;

export class TouchControls {
  /** the virtual gamepad (null while the controls are off) */
  device: Gamepad | null = null;
  private root: HTMLElement;
  private zone: HTMLElement;
  private base: HTMLElement;
  private knob: HTMLElement;
  private buttons = new Map<string, HTMLElement>();
  private finger = -1;
  private ox = 0;
  private oy = 0;
  private mode: TouchMode | '' = '';
  /** game frames (update calls) and the frame each button went down: taps are held 2 frames */
  private frame = 0;
  private pressedAt = new Map<string, number>();
  private releases = new Set<string>();
  private running = false;

  constructor(parent: HTMLElement, before: Element | null, private scale: () => number) {
    const root = document.createElement('div');
    root.id = 'touch';
    root.className = 'hidden';
    this.root = root;
    this.zone = this.el('div', 't-zone', root);
    this.base = this.el('div', 't-base hidden', this.zone);
    this.knob = this.el('div', 't-knob', this.base);
    for (const b of BUTTONS) {
      const e = this.el('div', `t-btn t-${b.id}`, root);
      e.textContent = b.label;
      this.buttons.set(b.id, e);
      e.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        e.setPointerCapture(ev.pointerId);
        e.classList.add('down');
        this.pressedAt.set(b.control, this.frame);
        this.releases.delete(b.control);
        this.send(b.control, 1);
      });
      const up = () => {
        if (!e.classList.contains('down')) return;
        e.classList.remove('down');
        // a quick tap: the button stays down until the game has run 2 frames, or press and release land in one
        // Input System update and the press is never seen (slow frames on phones)
        if (this.frame - (this.pressedAt.get(b.control) ?? -9) >= 2) this.send(b.control, 0);
        else this.releases.add(b.control);
      };
      e.addEventListener('pointerup', up);
      e.addEventListener('pointercancel', up);
      e.addEventListener('lostpointercapture', up);
    }
    this.zone.addEventListener('pointerdown', (ev) => {
      if (this.finger >= 0) return;
      ev.preventDefault();
      this.finger = ev.pointerId;
      this.zone.setPointerCapture(ev.pointerId);
      const r = this.zone.getBoundingClientRect(), s = this.scale();
      this.ox = (ev.clientX - r.left) / s;
      this.oy = (ev.clientY - r.top) / s;
      this.base.style.left = `${this.ox}px`;
      this.base.style.top = `${this.oy}px`;
      this.base.classList.remove('hidden');
      this.knob.style.transform = '';
    });
    this.zone.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== this.finger) return;
      const r = this.zone.getBoundingClientRect(), s = this.scale();
      let dx = (ev.clientX - r.left) / s - this.ox, dy = (ev.clientY - r.top) / s - this.oy;
      const d = Math.hypot(dx, dy);
      if (d > RANGE) (dx *= RANGE / d), (dy *= RANGE / d);
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.stick(dx / RANGE, -dy / RANGE);
    });
    const release = (ev: PointerEvent) => {
      if (ev.pointerId !== this.finger) return;
      this.finger = -1;
      this.base.classList.add('hidden');
      this.stick(0, 0);
    };
    this.zone.addEventListener('pointerup', release);
    this.zone.addEventListener('pointercancel', release);
    // above the HUD, below the battle widgets, lists, the dialogue box and the title menu (they take their own taps)
    parent.insertBefore(root, before);
  }

  private el(tag: string, cls: string, parent: HTMLElement) {
    const e = document.createElement(tag);
    e.className = cls;
    parent.appendChild(e);
    return e;
  }

  get enabled() {
    return this.device !== null;
  }

  /** Turns the controls on (adds the virtual gamepad) or off. */
  setEnabled(on: boolean) {
    if (on === this.enabled) return;
    if (on) this.device = InputSystem.addDevice(Gamepad, 'Touch Controls');
    else {
      InputSystem.removeDevice(this.device!);
      this.device = null;
      this.finger = -1;
      this.base.classList.add('hidden');
    }
    this.root.classList.toggle('hidden', !on);
    this.mode = '';
  }

  /** Shows the buttons of the game's mode (called every frame). */
  update(gameMode: string) {
    if (!this.device) return;
    this.frame++;
    for (const c of this.releases) {
      if (this.frame - (this.pressedAt.get(c) ?? 0) < 2) continue;
      this.releases.delete(c);
      this.send(c, 0);
    }
    const m: TouchMode = gameMode === 'field' ? 'field' : gameMode === 'battle' ? 'battle' : gameMode === 'title' ? 'none' : 'other';
    if (m === this.mode) return;
    this.mode = m;
    this.root.className = `m-${m}`;
    if (m === 'none') this.root.classList.add('hidden');
    this.zone.classList.toggle('hidden', m !== 'field');
    if (m !== 'field' && this.finger >= 0) {
      this.finger = -1;
      this.base.classList.add('hidden');
      this.stick(0, 0);
    }
    for (const b of BUTTONS) this.buttons.get(b.id)!.classList.toggle('hidden', !b.modes.includes(m));
  }

  private control(path: string): InputControl | null {
    return this.device?.getChildControl(path) ?? null;
  }

  private send(path: string, v: number) {
    const c = this.control(path);
    if (c) InputSystem.queueStateEvent(c, v);
  }

  private stick(x: number, y: number) {
    const c = this.device?.leftStick;
    if (!c) return;
    InputSystem.queueVector2(c, x, y);
    const run = Math.hypot(x, y) >= RUN_AT;
    if (run !== this.running) {
      this.running = run;
      this.send('rightTrigger', run ? 1 : 0);
    }
  }
}

/** True on a touch screen without a fine pointer (phones, tablets): the 'Auto' setting turns the controls on there. */
export function touchScreen(): boolean {
  try {
    return (navigator.maxTouchPoints ?? 0) > 0 && matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}
