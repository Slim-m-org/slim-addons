import type { Controls } from './kart.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export type Nav = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';
export type Action = 'item' | 'respawn' | 'menu' | 'prev' | 'next';

export interface InputHandlers {
  nav(n: Nav): void;
  action(a: Action): void;
}

const DEAD = 0.14;
// Several keys, so a keyboard that cannot report Space with the steering keys still has one that works.
const DRIFT_KEYS = ['Space', 'ShiftLeft', 'ShiftRight', 'KeyK', 'KeyZ'];
const KEY_NAV: Record<string, Nav> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'confirm', Escape: 'back', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'confirm' };
const KEY_ACTION: Record<string, Action> = { KeyE: 'item', KeyX: 'item', ControlLeft: 'item', ControlRight: 'item', KeyR: 'respawn', Escape: 'menu', ArrowLeft: 'prev', ArrowRight: 'next' };

// Keyboard and controller, turned into driving controls while racing and into menu moves while not.
export class Input {
  private readonly keys = new Set<string>();
  private steerKey = 0;
  private mouseDrift = false;
  private padPrev: boolean[] = [];
  private padNav = 0;
  private padNavAt = 0;
  private padActive = false;
  // True while a menu or screen should take the arrow keys.
  menuMode = true;
  // 0.5..1.5: how fast the keyboard steering ramps.
  steerSpeed = 1;
  lastDevice: 'keys' | 'pad' | 'touch' = 'keys';
  // Set by the on screen pad: when present it adds to the keyboard and sets the gas on.
  touch: { left: boolean; right: boolean; brake: boolean; drift: boolean; steer?: number } | null = null;

  constructor(private readonly h: InputHandlers, target: Window) {
    target.addEventListener('keydown', (e) => this.down(e));
    target.addEventListener('keyup', (e) => this.up(e));
    target.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDrift = false;
    });
    target.addEventListener('mousedown', (e) => {
      if (this.onCanvas(e)) this.mouseDrift = true;
    });
    target.addEventListener('mouseup', () => {
      this.mouseDrift = false;
    });
    target.addEventListener('contextmenu', (e) => {
      if (this.onCanvas(e)) e.preventDefault();
    });
  }

  private down(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
    this.lastDevice = 'keys';
    const first = !this.keys.has(e.code);
    this.keys.add(e.code);
    if (e.code === 'Tab' || e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (!first) return;
    if (this.menuMode) {
      const n = KEY_NAV[e.code];
      if (n) this.h.nav(n);
      return;
    }
    const a = KEY_ACTION[e.code];
    if (a) this.h.action(a);
  }

  // A press on the game itself drifts; a press on a button or a menu does not.
  private onCanvas(e: Event): boolean {
    return (e.target as HTMLElement | null)?.tagName === 'CANVAS';
  }

  private up(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  private pad(): Gamepad | null {
    const list = navigator.getGamepads?.() ?? [];
    for (const p of list) if (p && p.connected) return p;
    return null;
  }

  get hasPad(): boolean {
    return this.padActive;
  }

  // Reads the keyboard and controller into driving controls.
  controls(dt: number): Controls {
    const t = this.touch;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || (t?.steer === undefined && !!t?.left);
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || (t?.steer === undefined && !!t?.right);
    const target = (right ? 1 : 0) - (left ? 1 : 0);
    const rate = (target === 0 ? 11 : target * this.steerKey < 0 ? 18 : 7.5) * this.steerSpeed;
    this.steerKey += clamp(target - this.steerKey, -rate * dt, rate * dt);
    let steer = this.steerKey;
    if (t?.steer && Math.abs(t.steer) > Math.abs(steer)) steer = t.steer;
    let throttle = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    let drift = DRIFT_KEYS.some((k) => this.keys.has(k)) || this.mouseDrift || !!t?.drift;
    if (t) throttle = t.brake || throttle < 0 ? -1 : 1;
    const p = this.pad();
    if (p) {
      const ax = p.axes[0] ?? 0;
      const mag = Math.abs(ax);
      const stick = mag < DEAD ? 0 : Math.sign(ax) * Math.pow((mag - DEAD) / (1 - DEAD), 1.35);
      const rt = p.buttons[7]?.value ?? 0;
      const lt = p.buttons[6]?.value ?? 0;
      const padThrottle = rt - lt;
      const padDrift = !!(p.buttons[0]?.pressed || p.buttons[5]?.pressed);
      if (Math.abs(stick) > 0 || Math.abs(padThrottle) > 0.05 || padDrift) this.lastDevice = 'pad';
      if (Math.abs(stick) > Math.abs(steer)) steer = stick;
      if (Math.abs(padThrottle) > Math.abs(throttle) || (t && padThrottle < -0.05)) throttle = padThrottle;
      drift = drift || padDrift;
    }
    return { throttle, steer: clamp(steer, -1, 1), drift };
  }

  // Edge-triggered buttons and menu moves from the controller; call every frame.
  poll(now: number): void {
    const p = this.pad();
    this.padActive = !!p;
    if (!p) {
      this.padPrev = [];
      return;
    }
    const down = (i: number): boolean => !!p.buttons[i]?.pressed;
    const edge = (i: number): boolean => down(i) && !this.padPrev[i];
    const snap = p.buttons.map((b) => b.pressed);
    if (this.menuMode) {
      if (edge(0)) this.pn('confirm');
      if (edge(1)) this.pn('back');
      const ax = p.axes[0] ?? 0;
      const ay = p.axes[1] ?? 0;
      const dir: Nav | null = down(12) || ay < -0.6 ? 'up' : down(13) || ay > 0.6 ? 'down' : down(14) || ax < -0.6 ? 'left' : down(15) || ax > 0.6 ? 'right' : null;
      if (dir) {
        if (now - this.padNavAt > (this.padNav === 0 ? 0 : 280)) {
          this.pn(dir);
          this.padNavAt = now;
          this.padNav++;
        }
      } else this.padNav = 0;
    } else {
      if (edge(2) || edge(1) || edge(4)) this.h.action('item');
      if (edge(3)) this.h.action('respawn');
      if (edge(9)) this.h.action('menu');
      if (edge(14)) this.h.action('prev');
      if (edge(15)) this.h.action('next');
    }
    this.padPrev = snap;
  }

  private pn(n: Nav): void {
    this.lastDevice = 'pad';
    this.h.nav(n);
  }
}
