// The on screen pad for a phone: a stick that comes up under the left thumb, buttons under the right one, and, if a game wants it, a view turned by dragging anywhere else. Each finger does one job.
import { padScale, STICK_R, stickVector } from './padlayout.ts';
import { installPadStyle, padButton, type PadButton } from './padview.ts';

export interface PadHooks {
  press(id: string): void;
  release?(id: string): void;
  // Pixels dragged since the last call.
  look?(dx: number, dy: number): void;
  // The stick moved, or let go.
  stick?(x: number, y: number): void;
}

type Job = { kind: 'stick' } | { kind: 'look' } | { kind: 'button'; id: string; turns: boolean };
interface Finger { job: Job; x0: number; y0: number; x: number; y: number }

/** Which finger does what, with no page behind it. */
export class PadFingers {
  private readonly fingers = new Map<number, Finger>();
  private readonly hooks: PadHooks;

  constructor(hooks: PadHooks) {
    this.hooks = hooks;
  }

  down(finger: number, job: Job, x: number, y: number): boolean {
    if (this.fingers.has(finger) || (job.kind === 'stick' && this.thumb)) return false;
    this.fingers.set(finger, { job, x0: x, y0: y, x, y });
    if (job.kind === 'button') this.hooks.press(job.id);
    return true;
  }

  move(finger: number, x: number, y: number, radius = STICK_R): void {
    const f = this.fingers.get(finger);
    if (!f) return;
    const dx = x - f.x;
    const dy = y - f.y;
    f.x = x;
    f.y = y;
    if (f.job.kind === 'stick') this.hooks.stick?.(...stickVector(x - f.x0, y - f.y0, radius));
    else if (f.job.kind === 'look' || f.job.turns) this.hooks.look?.(dx, dy);
  }

  up(finger: number): void {
    const f = this.fingers.get(finger);
    if (!f) return;
    this.fingers.delete(finger);
    if (f.job.kind === 'stick') this.hooks.stick?.(0, 0);
    else if (f.job.kind === 'button') this.hooks.release?.(f.job.id);
  }

  upAll(): void {
    for (const finger of [...this.fingers.keys()]) this.up(finger);
  }

  get thumb(): Finger | null {
    for (const f of this.fingers.values()) if (f.job.kind === 'stick') return f;
    return null;
  }
}

export class ControlPad {
  readonly root = document.createElement('div');
  private readonly fingers: PadFingers;
  private readonly buttons = new Map<string, HTMLElement>();
  private readonly lit = new Map<number, HTMLElement>();
  private readonly rest = document.createElement('div');
  private readonly ring = document.createElement('div');
  private readonly knob = document.createElement('div');

  constructor(specs: readonly PadButton[], hooks: PadHooks, parent: HTMLElement = document.body) {
    installPadStyle();
    this.fingers = new PadFingers(hooks);
    this.root.className = 'sp-pad';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', 'Controls');
    if (hooks.look) this.root.append(this.area('look'));
    if (hooks.stick) this.buildStick();
    for (const spec of specs) {
      const e = padButton(spec);
      this.buttons.set(spec.id, e);
      this.root.append(e);
      e.addEventListener('pointerdown', (ev) => this.take(ev, { kind: 'button', id: spec.id, turns: spec.turns ?? false }, e));
    }
    parent.append(this.root);
    addEventListener('pointermove', (e) => this.drag(e));
    addEventListener('pointerup', (e) => this.drop(e.pointerId));
    addEventListener('pointercancel', (e) => this.drop(e.pointerId));
    addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  private area(kind: 'stick' | 'look'): HTMLElement {
    const e = document.createElement('div');
    e.className = kind === 'stick' ? 'sp-zone' : 'sp-look';
    e.addEventListener('pointerdown', (ev) => this.take(ev, { kind }));
    return e;
  }

  private buildStick(): void {
    this.rest.className = 'sp-rest';
    this.rest.append(Object.assign(document.createElement('div'), { className: 'sp-knob' }));
    this.ring.className = 'sp-stick';
    this.ring.style.display = 'none';
    this.knob.className = 'sp-knob';
    this.ring.append(this.knob);
    this.root.append(this.area('stick'), this.rest, this.ring);
  }

  private take(e: PointerEvent, job: Job, button?: HTMLElement): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    if (!this.fingers.down(e.pointerId, job, e.clientX, e.clientY)) return;
    button?.classList.add('on');
    if (button) this.lit.set(e.pointerId, button);
    this.draw();
  }

  private drag(e: PointerEvent): void {
    this.fingers.move(e.pointerId, e.clientX, e.clientY, STICK_R * padScale(innerWidth, innerHeight));
    this.draw();
  }

  private drop(finger: number): void {
    this.fingers.up(finger);
    this.lit.get(finger)?.classList.remove('on');
    this.lit.delete(finger);
    this.draw();
  }

  private draw(): void {
    const f = this.fingers.thumb;
    this.rest.style.display = f ? 'none' : '';
    this.ring.style.display = f ? '' : 'none';
    if (!f) return;
    const r = STICK_R * padScale(innerWidth, innerHeight);
    const k = Math.min(1, r / Math.max(1, Math.hypot(f.x - f.x0, f.y - f.y0)));
    this.ring.style.left = `${f.x0}px`;
    this.ring.style.top = `${f.y0}px`;
    this.knob.style.transform = `translate(${(f.x - f.x0) * k}px,${(f.y - f.y0) * k}px)`;
  }

  show(on: boolean): void {
    if (this.root.hidden === !on) return;
    this.root.hidden = !on;
    if (!on) this.releaseAll();
  }

  button(id: string): HTMLElement {
    const e = this.buttons.get(id);
    if (!e) throw new Error(`the pad has no ${id} button`);
    return e;
  }

  /** How far a button has recharged, from 0 to 1. */
  charge(id: string, k: number): void {
    const e = this.button(id);
    e.classList.toggle('wait', k < 1);
    e.style.setProperty('--c', k.toFixed(2));
  }

  releaseAll(): void {
    this.fingers.upAll();
    for (const e of this.lit.values()) e.classList.remove('on');
    this.lit.clear();
    this.draw();
  }
}
