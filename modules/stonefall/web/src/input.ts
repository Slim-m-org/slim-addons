import { flickOf, quickest } from './gesture.ts';
import type { Sample } from './gesture.ts';
import type { Action } from './play.ts';

export const ACTIONS: Action[] = ['left', 'right', 'soft', 'hard', 'cw', 'ccw', 'flip', 'hold', 'target'];
export type Keymap = Record<Action, string[]>;

export const DEFAULT_KEYS: Keymap = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  soft: ['ArrowDown', 'KeyS'],
  hard: ['Space'],
  cw: ['ArrowUp', 'KeyX'],
  ccw: ['KeyZ'],
  flip: ['KeyQ'],
  hold: ['KeyC', 'ShiftLeft'],
  target: ['Tab'],
};

export const ACTION_LABELS: Record<Action, string> = {
  left: 'Move left', right: 'Move right', soft: 'Soft drop', hard: 'Hard drop', cw: 'Rotate right', ccw: 'Rotate left', flip: 'Rotate 180', hold: 'Hold', target: 'Change target',
};

export function keyName(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const names: Record<string, string> = { ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift R', ControlLeft: 'Ctrl', ControlRight: 'Ctrl R', Tab: 'Tab', Enter: 'Enter', Backspace: 'Back' };
  return names[code] ?? code;
}

// Keeps a saved map honest: unknown actions and non-strings are dropped, and a missing action takes its default.
export function cleanKeymap(raw: unknown): Keymap {
  const out: Keymap = {} as Keymap;
  const src = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  for (const a of ACTIONS) {
    const v = src[a];
    const list = Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string' && /^[A-Za-z0-9]{1,16}$/.test(c)).slice(0, 3) : [];
    out[a] = list.length > 0 ? list : [...DEFAULT_KEYS[a]];
  }
  return out;
}

export interface InputHooks {
  press(a: Action, down: boolean): void;
  // Any first key, touch or click, to wake the audio.
  gesture(): void;
  // Menus and dialogs hold the keys while they are up.
  blocked(): boolean;
  menu(): void;
  // Out, watching or practising: Tab belongs to the page so its buttons can be reached.
  tabFree?(): boolean;
  // A tap at page coordinates; true when it landed on something that took it.
  tap(x: number, y: number): boolean;
  // The own board, and the strip around it where a finger counts as playing it.
  board(): { x: number; y: number; w: number; h: number; cell: number; area: { x: number; y: number; w: number; h: number } } | null;
}

const PAD_MAP: Array<[number, Action]> = [[14, 'left'], [15, 'right'], [13, 'soft'], [12, 'hard'], [0, 'cw'], [1, 'ccw'], [2, 'hold'], [3, 'flip'], [4, 'ccw'], [5, 'hold'], [6, 'soft'], [7, 'hard'], [8, 'target']];

interface Touch { id: number; x0: number; y0: number; x: number; y: number; t0: number; moved: boolean; cells: number; soft: boolean; trail: Sample[] }

// Keyboard, controller and touch gestures folded into the same few actions.
export class Input {
  touch = false;
  keyboardUsed = false;
  keys: Keymap = cleanKeymap(null);
  private readonly down = new Set<string>();
  private capture: ((code: string | null) => void) | null = null;
  private pad = new Set<Action>();
  private drag: Touch | null = null;

  constructor(private readonly hooks: InputHooks, host: HTMLElement) {
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (coarse || (navigator.maxTouchPoints > 0 && globalThis.innerWidth < 760) || globalThis.innerWidth < 500) this.markTouch();
    globalThis.addEventListener('keydown', (e) => this.key(e, true));
    globalThis.addEventListener('keyup', (e) => this.key(e, false));
    globalThis.addEventListener('blur', () => this.releaseAll());
    host.addEventListener('pointerdown', (e) => this.pointerDown(e));
    globalThis.addEventListener('pointermove', (e) => this.pointerMove(e));
    globalThis.addEventListener('pointerup', (e) => this.pointerUp(e));
    globalThis.addEventListener('pointercancel', (e) => this.pointerUp(e));
  }

  private markTouch(): void {
    this.touch = true;
    document.body.classList.add('touch');
  }

  // The next key pressed is handed over instead of played; Escape hands over null.
  rebind(cb: (code: string | null) => void): void { this.capture = cb; }

  private actionsOf(code: string): Action[] {
    return ACTIONS.filter((a) => this.keys[a].includes(code));
  }

  private releaseAll(): void {
    for (const code of this.down) for (const a of this.actionsOf(code)) this.hooks.press(a, false);
    this.down.clear();
    for (const a of this.pad) this.hooks.press(a, false);
    this.pad.clear();
  }

  private key(e: KeyboardEvent, on: boolean): void {
    const t = e.target as HTMLElement | null;
    if (on) this.hooks.gesture();
    if (on && e.code !== 'Escape') this.keyboardUsed = true;
    if (this.capture && on) {
      e.preventDefault();
      const cb = this.capture;
      this.capture = null;
      cb(e.code === 'Escape' ? null : e.code);
      return;
    }
    if (on && e.code === 'Escape') {
      this.hooks.menu();
      return;
    }
    const bound = [e.code, ...this.down].some((c) => /^(Control|Alt|Meta|OS)/.test(c) && this.actionsOf(c).length > 0);
    if (on && !bound && (e.ctrlKey || e.metaKey || e.altKey)) return;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (this.hooks.blocked()) {
      if (!on) this.keyUp(e.code);
      return;
    }
    if (t?.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return;
    if (e.code === 'Tab' && this.hooks.tabFree?.()) return;
    const acts = this.actionsOf(e.code);
    if (acts.length === 0) return;
    e.preventDefault();
    if (on) {
      if (this.down.has(e.code)) return;
      this.down.add(e.code);
      for (const a of acts) this.hooks.press(a, true);
    } else this.keyUp(e.code);
  }

  private keyUp(code: string): void {
    if (!this.down.delete(code)) return;
    for (const a of this.actionsOf(code)) this.hooks.press(a, false);
  }

  // Called each frame: turns controller state into presses and releases.
  poll(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const now = new Set<Action>();
    for (const p of pads) {
      if (!p) continue;
      for (const [i, a] of PAD_MAP) if (p.buttons[i]?.pressed) now.add(a);
      const x = p.axes[0] ?? 0;
      const y = p.axes[1] ?? 0;
      if (x < -0.5) now.add('left');
      if (x > 0.5) now.add('right');
      if (y > 0.6) now.add('soft');
      if (p.buttons[9]?.pressed && !this.pad.has('target')) this.hooks.menu();
    }
    if (now.size > 0) this.hooks.gesture();
    const blocked = this.hooks.blocked();
    for (const a of now) if (!this.pad.has(a) && !blocked) this.hooks.press(a, true);
    for (const a of this.pad) if (!now.has(a)) this.hooks.press(a, false);
    this.pad = blocked ? new Set() : now;
  }

  private pointerDown(e: PointerEvent): void {
    this.hooks.gesture();
    if (e.pointerType === 'touch' || e.pointerType === 'pen') this.markTouch();
    if ((e.target as HTMLElement).closest('button, .ui-panel, .ui-overlay, input, select, #pad')) return;
    if (this.hooks.blocked()) return;
    if (this.hooks.tap(e.clientX, e.clientY)) return;
    if (e.pointerType === 'mouse') return;
    const b = this.hooks.board();
    if (!b || this.drag || !within(b.area, e.clientX, e.clientY)) return;
    this.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false, cells: 0, soft: false, trail: [{ t: performance.now(), y: e.clientY }] };
  }

  private pointerMove(e: PointerEvent): void {
    const d = this.drag;
    const b = this.hooks.board();
    if (!d || !b || e.pointerId !== d.id) return;
    d.x = e.clientX;
    d.y = e.clientY;
    const now = performance.now();
    d.trail.push({ t: now, y: d.y });
    while (d.trail.length > 2 && now - d.trail[0].t > 400) d.trail.shift();
    const step = Math.max(14, b.cell * 0.9);
    const dx = d.x - d.x0;
    const dy = d.y - d.y0;
    if (Math.abs(dx) > b.cell * 0.4 || Math.abs(dy) > b.cell * 0.4) d.moved = true;
    const want = Math.trunc(dx / step);
    while (d.cells !== want) {
      const a: Action = want > d.cells ? 'right' : 'left';
      this.hooks.press(a, true);
      this.hooks.press(a, false);
      d.cells += want > d.cells ? 1 : -1;
    }
    const soft = dy > b.cell * 1.2 && Math.abs(dy) > Math.abs(dx);
    if (soft !== d.soft) {
      d.soft = soft;
      this.hooks.press('soft', soft);
    }
  }

  private pointerUp(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    const b = this.hooks.board();
    if (d.soft) this.hooks.press('soft', false);
    if (!b) return;
    const dt = Math.max(1, performance.now() - d.t0);
    const dx = d.x - d.x0;
    const dy = d.y - d.y0;
    const flick = flickOf(dy, dx, b.cell, quickest(d.trail, performance.now()));
    if (!d.moved && dt < 260) this.hooks.press('cw', true);
    else if (flick) this.hooks.press(flick, true);
  }
}

function within(r: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
