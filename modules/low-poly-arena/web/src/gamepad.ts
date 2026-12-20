import type { ViewEnt } from './interp.ts';

export interface PadButton { pressed: boolean; value: number }
export interface PadLike { id: string; connected: boolean; axes: readonly number[]; buttons: readonly PadButton[] }
export type PadReader = () => ArrayLike<PadLike | null>;
export type PadKind = 'xbox' | 'playstation' | 'switch' | 'generic';

// Button numbers on the browser's standard layout.
const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const;

export const DEAD_ZONE = 0.16;
// The sensitivity at which a full push turns at TURN_RATE; the slider moves it from there.
export const DEFAULT_SENS = 3;
// Turn speed at full stick, in radians a second, before sensitivity and zoom.
const TURN_RATE = 3.4;
const TRIGGER_AT = 0.35;
// The slowdown near an enemy, and how close to the crosshair one must be for it.
const FRICTION = 0.5;
const FRICTION_CONE = 0.09;
const FRICTION_RANGE = 45;
const HINT_SHOW_MS = 12000;

// A stick with a circular dead zone, rescaled so that it leaves the zone smoothly from zero.
export function stick(x: number, y: number, dead = DEAD_ZONE): [number, number] {
  const m = Math.hypot(x, y);
  if (m <= dead || !Number.isFinite(m)) return [0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead)) / m;
  return [x * k, y * k];
}

// Small pushes turn slowly for fine aim, and a full push turns fast.
export function lookCurve(m: number): number {
  return m * (0.35 + 0.65 * m);
}

export function kindOf(id: string): PadKind {
  const s = id.toLowerCase();
  if (/(045e|xbox|x-box|xinput)/.test(s)) return 'xbox';
  if (/(054c|dualshock|dualsense|playstation|wireless controller)/.test(s)) return 'playstation';
  if (/(057e|nintendo|joy-con|pro controller)/.test(s)) return 'switch';
  return 'generic';
}

interface Names { a: string; b: string; x: string; y: string; lb: string; rb: string; lt: string; rt: string; menu: string; view: string }

const NAMES: Record<PadKind, Names> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', menu: 'Menu', view: 'View' },
  generic: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', menu: 'Menu', view: 'View' },
  playstation: { a: 'Cross', b: 'Circle', x: 'Square', y: 'Triangle', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', menu: 'Options', view: 'Share' },
  switch: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', menu: '+', view: '-' },
};

export function hintLines(kind: PadKind): string[] {
  const n = NAMES[kind];
  return [
    `Fire ${n.rt}   Aim ${n.lt}   Jump ${n.a}   Crouch ${n.b}   Reload ${n.x}   Weapon ${n.y}`,
    `Grenade ${n.lb} (hold)   Zipline ${n.rb}   Sprint left stick (press)   Melee right stick (press)   Scores ${n.view}   Pause ${n.menu}`,
  ];
}

export function startHint(kind: PadKind): string {
  return `Press ${NAMES[kind].menu} to play`;
}

// How close an enemy is to the middle of the view, from 0 (none) to 1 (dead centre); used to slow the aim a little.
export function aimFriction(views: ReadonlyArray<Pick<ViewEnt, 'alive' | 'watching' | 'x' | 'y' | 'z'>>, eye: [number, number, number], yaw: number, pitch: number): number {
  let best = 0;
  const fx = -Math.sin(yaw) * Math.cos(pitch);
  const fy = Math.sin(pitch);
  const fz = -Math.cos(yaw) * Math.cos(pitch);
  for (const v of views) {
    if (!v.alive || v.watching) continue;
    const dx = v.x - eye[0];
    const dy = v.y + 1.1 - eye[1];
    const dz = v.z - eye[2];
    const d = Math.hypot(dx, dy, dz);
    if (d < 1 || d > FRICTION_RANGE) continue;
    const angle = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dy * fy + dz * fz) / d)));
    // A person is wider on screen close up, so the cone is wider too.
    const cone = FRICTION_CONE * (1 + 6 / d);
    if (angle < cone) best = Math.max(best, 1 - angle / cone);
  }
  return best;
}

export interface PadFrame {
  active: boolean;
  fwd: number;
  side: number;
  dyaw: number;
  dpitch: number;
  fire: boolean;
  aim: boolean;
  jump: boolean;
  crouch: boolean;
  sprint: boolean;
  grenade: boolean;
  use: boolean;
  score: boolean;
  reload: boolean;
  zip: boolean;
  melee: boolean;
  switchToggle: boolean;
  inspect: boolean;
  streak: number;
}

const IDLE: PadFrame = { active: false, fwd: 0, side: 0, dyaw: 0, dpitch: 0, fire: false, aim: false, jump: false, crouch: false, sprint: false, grenade: false, use: false, score: false, reload: false, zip: false, melee: false, switchToggle: false, inspect: false, streak: -1 };

function browserPads(): ArrayLike<PadLike | null> {
  return navigator.getGamepads?.() ?? [];
}

// Reads the first connected controller. A page that is not allowed to see controllers just never has one.
export class Gamepad {
  // Slows the aim a little near an enemy; switched off with the View button and the right stick pressed together.
  assist = true;
  kind: PadKind = 'generic';
  // Called when the menu button goes down.
  onStart: (() => void) | null = null;
  // How near an enemy is to the middle of the view now, 0 to 1.
  friction: () => number = () => 0;
  // Radians of turn for a stick pushed fully, as the owner's sensitivity and zoom see it.
  lookScale: () => number = () => 1;
  private blocked = false;
  private prev: boolean[] = [];
  private sprintLatch = false;
  private lastUsedAt = -1e9;
  private usingPad = false;

  constructor(private readonly read: PadReader = browserPads, private readonly now: () => number = () => performance.now()) {}

  get connected(): boolean {
    return this.first() !== null;
  }

  // True while the last thing the player touched was the controller.
  get inUse(): boolean {
    return this.usingPad;
  }

  keyboardUsed(): void {
    this.usingPad = false;
  }

  private first(): PadLike | null {
    if (this.blocked) return null;
    try {
      const list = this.read();
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p && p.connected && p.buttons.length >= 10 && p.axes.length >= 4) return p;
      }
    } catch {
      this.blocked = true;
    }
    return null;
  }

  private down(p: PadLike, i: number): boolean {
    const b = p.buttons[i];
    return b !== undefined && (b.pressed || b.value > TRIGGER_AT);
  }

  poll(dt: number): PadFrame {
    const p = this.first();
    if (!p) {
      this.prev = [];
      this.usingPad = false;
      return IDLE;
    }
    this.kind = kindOf(p.id);
    const held = p.buttons.map((_, i) => this.down(p, i));
    const edge = (i: number): boolean => held[i] === true && this.prev[i] !== true;
    const [mx, my] = stick(p.axes[0] ?? 0, p.axes[1] ?? 0);
    const [lx, ly] = stick(p.axes[2] ?? 0, p.axes[3] ?? 0);
    const touched = held.some(Boolean) || mx !== 0 || my !== 0 || lx !== 0 || ly !== 0;
    if (touched) {
      this.usingPad = true;
      this.lastUsedAt = this.now();
    }
    if (edge(B.menu)) this.onStart?.();
    if (held[B.view] && edge(B.r3)) this.assist = !this.assist;
    if (edge(B.l3) && !held[B.view]) this.sprintLatch = !this.sprintLatch;
    if (mx === 0 && my === 0) this.sprintLatch = false;
    const slow = this.assist ? 1 - FRICTION * this.friction() : 1;
    const turn = TURN_RATE * this.lookScale() * slow * dt;
    const lm = Math.hypot(lx, ly);
    const shape = lm > 0 ? lookCurve(lm) / lm : 0;
    const streak = edge(B.up) ? 0 : edge(B.left) ? 1 : edge(B.right) ? 2 : -1;
    const frame: PadFrame = {
      active: true,
      fwd: -my,
      side: mx,
      dyaw: -lx * shape * turn,
      dpitch: -ly * shape * turn,
      fire: held[B.rt] === true,
      aim: held[B.lt] === true,
      jump: held[B.a] === true,
      crouch: held[B.b] === true,
      sprint: this.sprintLatch,
      grenade: held[B.lb] === true,
      use: held[B.down] === true,
      score: held[B.view] === true && !held[B.r3],
      reload: edge(B.x),
      zip: edge(B.rb),
      melee: !held[B.view] && edge(B.r3),
      switchToggle: edge(B.y),
      inspect: held[B.view] === true && edge(B.l3),
      streak,
    };
    this.prev = held;
    return frame;
  }

  // The hint to show now, or null when the keyboard is what the player is using.
  hint(paused: boolean): string[] | null {
    if (!this.connected) return null;
    if (paused) return [startHint(this.kind)];
    if (!this.usingPad || this.now() - this.lastUsedAt > HINT_SHOW_MS) return null;
    return [...hintLines(this.kind), `Aim slowdown near enemies: ${this.assist ? 'on' : 'off'} (${NAMES[this.kind].view} + right stick press)`];
  }
}

// A quiet line of text along the bottom that names the buttons of the controller in use.
export class PadHints {
  private readonly el: HTMLElement;
  private shown = '';

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);padding:6px 12px;border-radius:6px;background:rgba(0,0,0,.5);color:#fff;font-size:12px;line-height:1.5;text-align:center;pointer-events:none;z-index:5;white-space:pre-line;display:none';
    parent.appendChild(this.el);
  }

  update(lines: string[] | null): void {
    const text = lines ? lines.join('\n') : '';
    if (text === this.shown) return;
    this.shown = text;
    this.el.textContent = text;
    this.el.style.display = text ? 'block' : 'none';
  }
}
