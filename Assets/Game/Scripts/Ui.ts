// The whole UI of Cloudvale over one UIDocument (Game.html / Game.css): HUD, dialogue box, keyboard + mouse
// lists (every menu is a list), banners, toasts, fades, the title screen, battle widgets and the credits.
// Modal widgets are a stack: only the top one reads the input. Async API: `await ui.say(...)`, `await ui.list(...)`.
import { Camera, Screen, Time, Vector3 } from '@pia/core';
import type { UIDocument } from 'com.pia.ui-toolkit';
import { Sfx } from './Audio';
import { type ActionId, controls } from './Controls';

export interface ListItem {
  label: string;
  right?: string;
  desc?: string;
  disabled?: boolean;
  portrait?: string;
  tag?: string;
}
export interface ListOpts {
  title?: string;
  items: ListItem[];
  x: number;
  y: number;
  width?: number;
  cancel?: boolean;
  index?: number;
  /** which corner (x, y) is: 'tl' (default), 'tr', 'bl', 'br', 'c' (centre) */
  anchor?: 'tl' | 'tr' | 'bl' | 'br' | 'c';
  showDesc?: boolean;
  onMove?: (i: number) => void;
  /** left / right on an item (settings sliders, battle boost); return true to redraw */
  onSide?: (i: number, dir: number) => boolean;
  parent?: HTMLElement;
  rows?: number;
  /** keep the list on screen (inactive) while it isn't on top */
  className?: string;
}

/** Input actions (Controls.ts: keyboard + gamepad, rebindable). */
export const keyDown = (k: ActionId) => controls().down(k);
export const keyHeld = (k: ActionId) => controls().held(k);

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
/** *word* → emphasis */
const rich = (s: string) => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');

interface Modal {
  input(): void;
  el: HTMLElement;
  close(): void;
}

class ListWidget implements Modal {
  el: HTMLElement;
  index = 0;
  private itemsEl: HTMLElement;
  private descEl: HTMLElement | null = null;
  private top = 0;
  private rows: number;
  constructor(private ui: Ui, public opts: ListOpts, private resolve: (i: number) => void) {
    const el = document.createElement('div');
    el.className = `list ${opts.className ?? ''}`;
    if (opts.width) el.style.width = `${opts.width}px`;
    if (opts.title) {
      const t = document.createElement('div');
      t.className = 'list-title';
      t.textContent = opts.title;
      el.appendChild(t);
    }
    this.itemsEl = document.createElement('div');
    this.itemsEl.className = 'list-items';
    el.appendChild(this.itemsEl);
    if (opts.showDesc) {
      this.descEl = document.createElement('div');
      this.descEl.className = 'list-desc';
      el.appendChild(this.descEl);
    }
    this.el = el;
    this.rows = opts.rows ?? 11;
    this.index = Math.max(0, Math.min(opts.items.length - 1, opts.index ?? 0));
    if (opts.items[this.index]?.disabled) {
      const firstOk = opts.items.findIndex((it) => !it.disabled);
      if (firstOk >= 0 && opts.index === undefined) this.index = firstOk;
    }
    this.place();
    (opts.parent ?? ui.layer).appendChild(el);
    this.render();
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  place() {
    const o = this.opts, s = this.el.style;
    s.left = s.right = s.top = s.bottom = s.transform = '';
    const a = o.anchor ?? 'tl';
    if (a === 'c') {
      s.left = `${o.x}px`;
      s.top = `${o.y}px`;
      s.transform = 'translate(-50%, -50%)';
      return;
    }
    if (a[1] === 'l') s.left = `${o.x}px`;
    else s.right = `${1280 - o.x}px`;
    if (a[0] === 't') s.top = `${o.y}px`;
    else s.bottom = `${720 - o.y}px`;
  }
  setItems(items: ListItem[]) {
    this.opts.items = items;
    this.index = Math.min(this.index, items.length - 1);
    this.render();
  }
  render() {
    const items = this.opts.items;
    if (this.index < this.top) this.top = this.index;
    if (this.index >= this.top + this.rows) this.top = this.index - this.rows + 1;
    this.itemsEl.innerHTML = '';
    if (this.top > 0) this.itemsEl.insertAdjacentHTML('beforeend', '<div class="list-more">▲</div>');
    for (let i = this.top; i < Math.min(items.length, this.top + this.rows); i++) {
      const it = items[i];
      const d = document.createElement('div');
      d.className = `li${i === this.index ? ' sel' : ''}${it.disabled ? ' disabled' : ''}`;
      d.innerHTML = `${it.portrait ? `<i class="pt pt-${it.portrait}"></i>` : ''}${it.tag ? `<span class="tag">${esc(it.tag)}</span>` : ''}<span>${rich(it.label)}</span>${it.right !== undefined ? `<span class="li-right">${rich(it.right)}</span>` : ''}`;
      d.addEventListener('pointerenter', () => {
        if (this.ui.top() !== this || this.index === i) return;
        this.index = i;
        this.moved(false);
      });
      d.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.ui.top() !== this) return;
        this.index = i;
        this.confirm();
      });
      this.itemsEl.appendChild(d);
    }
    if (this.top + this.rows < items.length) this.itemsEl.insertAdjacentHTML('beforeend', '<div class="list-more">▼</div>');
    if (this.descEl) this.descEl.innerHTML = rich(items[this.index]?.desc ?? '');
  }
  private moved(sound = true) {
    if (sound) Sfx.play('cursor');
    this.render();
    this.opts.onMove?.(this.index);
  }
  private confirm() {
    const it = this.opts.items[this.index];
    if (!it || it.disabled) {
      Sfx.play('buzz');
      return;
    }
    Sfx.play('confirm');
    this.ui.pop(this);
    this.resolve(this.index);
  }
  input() {
    const n = this.opts.items.length;
    if (n && this.ui.repeat('up')) {
      this.index = (this.index - 1 + n) % n;
      this.moved();
    } else if (n && this.ui.repeat('down')) {
      this.index = (this.index + 1) % n;
      this.moved();
    } else if (this.opts.onSide && (this.ui.repeat('left') || this.ui.repeat('right'))) {
      if (this.opts.onSide(this.index, keyHeld('left') ? -1 : 1)) this.render();
    } else if (keyDown('ok')) this.confirm();
    else if (keyDown('back') && this.opts.cancel !== false) {
      Sfx.play('cancel');
      this.ui.pop(this);
      this.resolve(-1);
    }
  }
  close() {
    this.el.remove();
  }
}

class DialogWidget implements Modal {
  el: HTMLElement;
  private shown = 0;
  private full = '';
  private t = 0;
  private done = false;
  constructor(private ui: Ui, name: string, portrait: string | null, text: string, private resolve: () => void) {
    this.el = ui.q('#dialog');
    this.el.classList.remove('hidden');
    (this.el.querySelector('.dlg-name') as HTMLElement).textContent = name;
    const pt = this.el.querySelector('.dlg-portrait') as HTMLElement;
    pt.className = `dlg-portrait pt ${portrait ? `pt-${portrait}` : 'none'}`;
    this.full = text;
    this.render();
  }
  private render() {
    const visible = this.full.slice(0, this.shown);
    (this.el.querySelector('.dlg-text') as HTMLElement).innerHTML = rich(visible).replace(/\*[^*]*$/, '');
    (this.el.querySelector('.dlg-next') as HTMLElement).style.visibility = this.done ? 'visible' : 'hidden';
  }
  click() {
    if (this.ui.top() !== this) return;
    this.advance();
  }
  private advance() {
    if (!this.done) {
      this.shown = this.full.length;
      this.done = true;
      this.render();
      return;
    }
    Sfx.play('cursor');
    this.ui.pop(this);
    this.resolve();
  }
  input() {
    if (!this.done) {
      this.t += Time.unscaledDeltaTime * 45 * this.ui.textSpeed;
      const n = Math.min(this.full.length, Math.floor(this.t));
      if (n !== this.shown) {
        this.shown = n;
        if (n >= this.full.length) this.done = true;
        this.render();
      }
    }
    if (keyDown('ok') || (this.done && keyDown('back'))) this.advance();
  }
  close() {
    this.el.classList.add('hidden');
  }
}

export interface TimingOpts {
  title: string;
  /** hint under the bar */
  hint?: string;
  /** catch zone width (fraction of the bar) */
  zone: number;
  /** marker sweeps per second (one sweep = one side to the other) */
  speed: number;
  /** good presses needed / misses allowed */
  hits: number;
  misses: number;
  /** bite phase first: wait this many seconds (random by the caller), then Confirm within `bite` seconds */
  wait?: number;
  bite?: number;
  /** CSS class of the panel (look per game) */
  cls?: string;
}
export interface TimingResult { ok: boolean; hits: number; misses: number; cancelled: boolean; early?: boolean; late?: boolean }

/**
 * A timing game: optionally wait for a bite ("!" - Confirm quickly), then a marker sweeps a bar and Confirm must
 * land inside the catch zone `hits` times before `misses` misses. Esc gives up.
 */
class TimingWidget implements Modal {
  el: HTMLElement;
  private t = 0;
  private phase: 'wait' | 'bite' | 'reel' | 'done' = 'reel';
  private zoneAt = 0.5;
  private hits = 0;
  private misses = 0;
  private marker!: HTMLElement;
  private zoneEl!: HTMLElement;
  private status!: HTMLElement;
  private pips!: HTMLElement;
  constructor(private ui: Ui, private o: TimingOpts, private resolve: (r: TimingResult) => void) {
    this.el = document.createElement('div');
    this.el.className = `timing ${o.cls ?? ''}`;
    this.el.innerHTML = `<div class="tm-title"></div><div class="tm-status"></div><div class="tm-bar"><i class="tm-zone"></i><b class="tm-marker"></b></div><div class="tm-pips"></div><div class="tm-hint"></div>`;
    (this.el.querySelector('.tm-title') as HTMLElement).textContent = o.title;
    (this.el.querySelector('.tm-hint') as HTMLElement).textContent = o.hint ?? '';
    this.marker = this.el.querySelector('.tm-marker') as HTMLElement;
    this.zoneEl = this.el.querySelector('.tm-zone') as HTMLElement;
    this.status = this.el.querySelector('.tm-status') as HTMLElement;
    this.pips = this.el.querySelector('.tm-pips') as HTMLElement;
    ui.layer.appendChild(this.el);
    if (o.wait !== undefined) {
      this.phase = 'wait';
      this.el.classList.add('waiting');
      this.status.textContent = 'Waiting for a bite...';
    } else this.startReel();
    this.renderPips();
  }
  private startReel() {
    this.phase = 'reel';
    this.t = Math.random();
    this.el.classList.remove('waiting', 'biting');
    this.status.textContent = 'Press when the marker is in the zone!';
    this.moveZone();
  }
  private moveZone() {
    const z = this.o.zone;
    this.zoneAt = z / 2 + Math.random() * (1 - z);
    this.zoneEl.style.left = `${(this.zoneAt - z / 2) * 100}%`;
    this.zoneEl.style.width = `${z * 100}%`;
  }
  private renderPips() {
    let h = '';
    for (let i = 0; i < this.o.hits; i++) h += `<span class="pip${i < this.hits ? ' got' : ''}"></span>`;
    for (let i = 0; i < this.o.misses; i++) h += `<span class="pip miss${i < this.misses ? ' lost' : ''}"></span>`;
    this.pips.innerHTML = h;
  }
  private finish(r: Partial<TimingResult>) {
    this.phase = 'done';
    this.ui.pop(this);
    this.resolve({ ok: false, hits: this.hits, misses: this.misses, cancelled: false, ...r });
  }
  input() {
    const dt = Time.unscaledDeltaTime;
    this.t += dt;
    if (keyDown('back')) return this.finish({ cancelled: true });
    if (this.phase === 'wait') {
      if (keyDown('ok')) return this.finish({ early: true });
      if (this.t >= (this.o.wait ?? 0)) {
        this.phase = 'bite';
        this.t = 0;
        this.el.classList.add('biting');
        this.status.textContent = '!';
        Sfx.play('confirm');
      }
      return;
    }
    if (this.phase === 'bite') {
      if (keyDown('ok')) return this.startReel();
      if (this.t > (this.o.bite ?? 0.8)) return this.finish({ late: true });
      return;
    }
    if (this.phase !== 'reel') return;
    // triangle wave 0 → 1 → 0
    const p = (this.t * this.o.speed) % 2;
    const x = p < 1 ? p : 2 - p;
    this.marker.style.left = `${x * 100}%`;
    if (!keyDown('ok')) return;
    if (Math.abs(x - this.zoneAt) <= this.o.zone / 2) {
      this.hits++;
      Sfx.play('hit');
      this.el.classList.remove('flash-miss');
      void this.el.offsetWidth;
      this.el.classList.add('flash-hit');
      if (this.hits >= this.o.hits) return this.finish({ ok: true });
      this.moveZone();
    } else {
      this.misses++;
      Sfx.play('miss');
      this.el.classList.remove('flash-hit');
      void this.el.offsetWidth;
      this.el.classList.add('flash-miss');
      if (this.misses >= this.o.misses) return this.finish({ ok: false });
    }
    this.renderPips();
  }
  close() {
    this.el.remove();
  }
}

export class Ui {
  doc: UIDocument;
  layer!: HTMLElement;
  textSpeed = 1;
  private stack: Modal[] = [];
  private held: Record<string, number> = {};
  private hudKey = '';
  private fadeEl!: HTMLElement;
  private dialog: DialogWidget | null = null;
  ready: Promise<void>;

  constructor(doc: UIDocument) {
    this.doc = doc;
    this.ready = doc.ready.then(() => {
      this.layer = this.q('#layer');
      this.fadeEl = this.q('#fade');
      this.q('#dialog').addEventListener('click', () => this.dialog?.click());
    });
  }

  q<T extends HTMLElement = HTMLElement>(sel: string): T {
    return this.doc.q(sel) as T;
  }

  get busy() {
    return this.stack.length > 0;
  }
  top() {
    return this.stack[this.stack.length - 1] ?? null;
  }
  pop(m: Modal) {
    const i = this.stack.indexOf(m);
    if (i >= 0) this.stack.splice(i, 1);
    m.close();
    const t = this.top();
    if (t instanceof ListWidget) t.el.classList.remove('inactive');
  }
  private push(m: Modal) {
    const t = this.top();
    if (t instanceof ListWidget) t.el.classList.add('inactive');
    this.stack.push(m);
  }
  /** Closes every open list / dialog (resolving them as cancelled). */
  closeAll() {
    while (this.stack.length) {
      const m = this.stack.pop()!;
      m.close();
    }
  }

  /** Key with auto-repeat (navigation). */
  repeat(k: 'up' | 'down' | 'left' | 'right') {
    if (keyDown(k)) {
      this.held[k] = 0.32;
      return true;
    }
    if (keyHeld(k)) {
      this.held[k] = (this.held[k] ?? 0.32) - Time.unscaledDeltaTime;
      if (this.held[k] <= 0) {
        this.held[k] = 0.075;
        return true;
      }
    }
    return false;
  }

  /** Runs the top modal's input; call every frame. */
  update() {
    const t = this.top();
    if (t) t.input();
  }

  // ---------------------------------------------------------------- dialogue + lists
  say(name: string, portrait: string | null, text: string): Promise<void> {
    return new Promise((resolve) => {
      const w = new DialogWidget(this, name, portrait, text, () => {
        if (this.dialog === w) this.dialog = null;
        resolve();
      });
      this.dialog = w;
      this.push(w);
    });
  }

  /** A timing game (fishing, the festival lanterns): see TimingWidget. */
  timing(opts: TimingOpts): Promise<TimingResult> {
    return new Promise((resolve) => this.push(new TimingWidget(this, opts, resolve)));
  }

  list(opts: ListOpts): Promise<number> {
    return new Promise((resolve) => {
      const w = new ListWidget(this, opts, resolve);
      this.push(w);
      opts.onMove?.(w.index);
    });
  }

  /** A list that stays open for `setItems` updates; returns the widget too. */
  listHandle(opts: ListOpts): { done: Promise<number>; widget: ListWidget } {
    let widget!: ListWidget;
    const done = new Promise<number>((resolve) => {
      widget = new ListWidget(this, opts, resolve);
      this.push(widget);
    });
    opts.onMove?.(widget.index);
    return { done, widget };
  }

  /** Dialogue choices under the dialogue box. */
  choose(options: string[], cancelIndex = -1): Promise<number> {
    return this.list({ items: options.map((label) => ({ label })), x: 1090, y: 560, anchor: 'br', cancel: cancelIndex >= 0 }).then((i) => (i < 0 ? cancelIndex : i));
  }

  /** A side panel of HTML (status, quests...). */
  info(html: string, x: number, y: number, width: number, anchor: 'tl' | 'tr' = 'tl'): HTMLElement {
    const el = document.createElement('div');
    el.className = 'info';
    el.style.width = `${width}px`;
    el.style.top = `${y}px`;
    if (anchor === 'tl') el.style.left = `${x}px`;
    else el.style.right = `${1280 - x}px`;
    el.innerHTML = html;
    this.layer.appendChild(el);
    return el;
  }

  // ---------------------------------------------------------------- feedback
  banner(text: string, sub = '') {
    const b = this.q('#banner');
    b.classList.add('hidden');
    void b.offsetWidth;
    (b.querySelector('.banner-text') as HTMLElement).textContent = text;
    (b.querySelector('.banner-sub') as HTMLElement).textContent = sub;
    b.classList.remove('hidden');
    b.style.animation = 'none';
    void b.offsetWidth;
    b.style.animation = '';
  }

  /** The gold "Achievement unlocked" card (top right, a few seconds). */
  achievement(icon: string, name: string, desc: string) {
    const t = document.createElement('div');
    t.className = 'ach-pop';
    t.innerHTML = `<div class="ach-icon">${esc(icon)}</div><div><div class="ach-head">Achievement Unlocked</div><div class="ach-name">${esc(name)}</div><div class="ach-desc">${esc(desc)}</div></div>`;
    const box = this.q('#popups');
    // several at once stack downwards
    t.style.top = `${140 + box.querySelectorAll('.ach-pop').length * 92}px`;
    box.appendChild(t);
    Sfx.play('chest');
    setTimeout(() => t.remove(), 5200);
  }

  toast(html: string) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = html;
    const box = this.q('#toasts');
    box.appendChild(t);
    setTimeout(() => t.remove(), 2900);
    while (box.children.length > 4) box.firstElementChild?.remove();
  }

  fade(to: number, seconds = 0.4): Promise<void> {
    this.fadeEl.style.transition = `opacity ${seconds}s`;
    this.fadeEl.style.opacity = String(to);
    return new Promise((r) => setTimeout(r, seconds * 1000 + 30));
  }

  show(sel: string, on: boolean) {
    this.q(sel).classList.toggle('hidden', !on);
  }

  /** World point → panel pixels (null when behind the camera). */
  toPanel(p: Vector3): [number, number] | null {
    const cam = Camera.main;
    if (!cam) return null;
    const s = cam.worldToScreenPoint(p);
    if (s.z < 0) return null;
    const scale = this.doc.panelSize.scale || 1;
    return [s.x / scale, (Screen.height - s.y) / scale];
  }

  popup(p: Vector3, text: string, cls = '') {
    const xy = this.toPanel(p);
    if (!xy) return;
    const el = document.createElement('div');
    el.className = `pop ${cls}`;
    el.textContent = text;
    el.style.left = `${xy[0] + (Math.random() - 0.5) * 24}px`;
    el.style.top = `${xy[1]}px`;
    this.q('#popups').appendChild(el);
    setTimeout(() => el.remove(), 1150);
  }

  // ---------------------------------------------------------------- HUD
  hud(key: string, build: () => void) {
    if (key === this.hudKey) return;
    this.hudKey = key;
    build();
  }
  invalidateHud() {
    this.hudKey = '';
  }

  // ---------------------------------------------------------------- the ending
  credits(html: string): Promise<void> {
    const e = this.q('#ending');
    (e.querySelector('.ending-scroll') as HTMLElement).innerHTML = html;
    e.classList.remove('hidden');
    return new Promise((r) => setTimeout(r, 46000));
  }
}

export { esc, rich };
