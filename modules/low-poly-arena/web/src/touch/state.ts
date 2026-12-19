import { stick } from '../gamepad.ts';

export type ButtonName = 'fire' | 'aim' | 'jump' | 'crouch' | 'reload' | 'swap' | 'melee' | 'grenade' | 'use' | 'zip';

// What a finger landed on: the stick area, the look area, a button, or a reward card or streak chip.
export type Target =
  | { zone: 'stick' }
  | { zone: 'look' }
  | { zone: 'button'; button: ButtonName }
  | { zone: 'pick'; n: number }
  | { zone: 'streak'; n: number };

export interface TouchFrame {
  fwd: number;
  side: number;
  sprint: boolean;
  // Pixels dragged since the last frame, right and down positive.
  lookX: number;
  lookY: number;
  fire: boolean;
  aim: boolean;
  jump: boolean;
  crouch: boolean;
  reload: boolean;
  swap: boolean;
  melee: boolean;
  grenade: boolean;
  use: boolean;
  zip: boolean;
  // 1 to 3 when a reward card was tapped, else 0.
  pick: number;
  // 0 to 2 when a streak chip was tapped, else -1.
  streak: number;
}

export const STICK_RADIUS = 58;
const STICK_DEAD = 0.14;
// A push this far out of the full radius is a sprint.
export const SPRINT_AT = 0.92;

// A tap on these is reported for at least this long: the host samples input less often than a page draws, and a one-frame press can fall between two samples.
export const TAP_HOLD_MS = 120;
const TAP_HELD = new Set<ButtonName>(['fire', 'aim', 'jump', 'crouch', 'grenade', 'use', 'zip']);

interface Finger {
  target: Target;
  x0: number;
  y0: number;
  x: number;
  y: number;
}

// Which finger does what. Every pointer id is its own finger, so a thumb on the stick, a thumb dragging the view and a
// third finger on a button do not disturb each other.
export class TouchState {
  private readonly fingers = new Map<number, Finger>();
  private lookX = 0;
  private lookY = 0;
  // A button that was pressed, and until when its press is still reported.
  private readonly pulses = new Map<ButtonName, { until: number; seen: boolean }>();
  private pick = 0;
  private streak = -1;

  // False when the finger is not taken: a second stick finger, or one already tracked.
  press(id: number, target: Target, x: number, y: number, now = 0): boolean {
    if (this.fingers.has(id)) return false;
    if (target.zone === 'stick' && this.stickFinger() !== null) return false;
    this.fingers.set(id, { target, x0: x, y0: y, x, y });
    if (target.zone === 'button') this.pulses.set(target.button, { until: now + (TAP_HELD.has(target.button) ? TAP_HOLD_MS : 0), seen: false });
    if (target.zone === 'pick') this.pick = target.n;
    if (target.zone === 'streak') this.streak = target.n;
    return true;
  }

  // The fire button turns the view too, so a finger that fires can keep aiming without lifting.
  drag(id: number, x: number, y: number): void {
    const f = this.fingers.get(id);
    if (!f) return;
    const t = f.target;
    if (t.zone === 'look' || (t.zone === 'button' && t.button === 'fire')) {
      this.lookX += x - f.x;
      this.lookY += y - f.y;
    }
    f.x = x;
    f.y = y;
  }

  release(id: number): void {
    this.fingers.delete(id);
  }

  releaseAll(): void {
    this.fingers.clear();
    this.pulses.clear();
    this.lookX = 0;
    this.lookY = 0;
    this.pick = 0;
    this.streak = -1;
  }

  // The match is not on screen or the player is dead: nothing may stay held.
  gate(playing: boolean, alive: boolean): void {
    if (!playing || !alive) this.releaseAll();
  }

  get count(): number {
    return this.fingers.size;
  }

  private stickFinger(): Finger | null {
    for (const f of this.fingers.values()) if (f.target.zone === 'stick') return f;
    return null;
  }

  // Where the floating stick sits and how far the thumb has moved from it, for drawing.
  stickView(): { x: number; y: number; dx: number; dy: number } | null {
    const f = this.stickFinger();
    if (!f) return null;
    const k = Math.min(1, STICK_RADIUS / Math.max(1e-6, Math.hypot(f.x - f.x0, f.y - f.y0)));
    return { x: f.x0, y: f.y0, dx: (f.x - f.x0) * k, dy: (f.y - f.y0) * k };
  }

  private held(b: ButtonName): boolean {
    for (const f of this.fingers.values()) if (f.target.zone === 'button' && f.target.button === b) return true;
    return false;
  }

  // Reads the state for one game frame. A tap shorter than a frame still counts once.
  frame(now = 0): TouchFrame {
    const tapped = (b: ButtonName): boolean => {
      const p = this.pulses.get(b);
      return p !== undefined && (!p.seen || now < p.until);
    };
    const on = (b: ButtonName): boolean => this.held(b) || tapped(b);
    const s = this.stickFinger();
    let fwd = 0;
    let side = 0;
    let sprint = false;
    if (s) {
      const [sx, sy] = stick((s.x - s.x0) / STICK_RADIUS, (s.y - s.y0) / STICK_RADIUS, STICK_DEAD);
      side = sx;
      fwd = -sy;
      sprint = Math.hypot((s.x - s.x0) / STICK_RADIUS, (s.y - s.y0) / STICK_RADIUS) >= SPRINT_AT && fwd > 0;
    }
    // Swap and reload happen once per press, however long the thumb stays down.
    const out: TouchFrame = {
      fwd, side, sprint, lookX: this.lookX, lookY: this.lookY,
      fire: on('fire'), aim: on('aim'), jump: on('jump'), crouch: on('crouch'), reload: tapped('reload'),
      swap: tapped('swap'), melee: on('melee'), grenade: on('grenade'), use: on('use'), zip: on('zip'),
      pick: this.pick, streak: this.streak,
    };
    this.lookX = 0;
    this.lookY = 0;
    for (const [b, p] of this.pulses) {
      p.seen = true;
      if (now >= p.until) this.pulses.delete(b);
    }
    this.pick = 0;
    this.streak = -1;
    return out;
  }
}
