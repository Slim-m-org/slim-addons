import * as C from './consts.ts';
import { clamp, lerpAngle, mulberry32, round1 } from './util.ts';

export const EV_BUMP = 1;
export const EV_DASH = 2;
export const EV_SINK = 3;
export const EV_PICK = 4;
export const EV_PAD = 5;
export const EV_LAUNCH = 6;

export type Ev = number[];

export interface Boat {
  slot: number;
  x: number; y: number; vx: number; vy: number; ang: number;
  alive: boolean;
  sink: number;
  heavy: number; magnet: number; item: number;
  dashCd: number; dashT: number; padCd: number;
  hitBy: number; hitAge: number;
}

export interface Pickup { id: number; kind: number; x: number; y: number; age: number }
export interface Pad { id: number; x: number; y: number; owner: number; age: number }
export interface Input { mx: number; my: number; dash: boolean; use: boolean }

export const NEUTRAL: Input = { mx: 0, my: 0, dash: false, use: false };

export function newBoat(slot: number, x: number, y: number, ang: number): Boat {
  return { slot, x, y, vx: 0, vy: 0, ang, alive: true, sink: 0, heavy: 0, magnet: 0, item: 0, dashCd: 0, dashT: 0, padCd: 0, hitBy: -1, hitAge: 99 };
}

export const radiusOf = (b: Boat): number => (b.heavy > 0 ? C.HEAVY_R : C.BOAT_R);
export const massOf = (b: Boat): number => (b.heavy > 0 ? C.HEAVY_MASS : C.MASS);

export function ringAt(t: number): number {
  if (t <= C.SHRINK_DELAY) return C.R0;
  const a = t - C.SHRINK_DELAY;
  if (a < C.SHRINK_TIME) return C.R0 + (C.R_MIN - C.R0) * (a / C.SHRINK_TIME);
  const b = a - C.SHRINK_TIME;
  if (b < C.FINAL_TIME) return C.R_MIN + (C.R_END - C.R_MIN) * (b / C.FINAL_TIME);
  const c = b - C.FINAL_TIME;
  return Math.max(0, C.R_END * (1 - c / C.COLLAPSE_TIME));
}

export class Sim {
  boats: Array<Boat | null> = Array.from({ length: C.MAX_PLAYERS }, () => null);
  pickups: Pickup[] = [];
  pads: Pad[] = [];
  events: Ev[] = [];
  t = 0;
  ring = C.R0;
  lobby = false;
  hold = false;
  private pickTimer = 0;
  private nextId = 1;
  private bumpCd: number[] = new Array(C.MAX_PLAYERS * C.MAX_PLAYERS).fill(0);
  private rng: () => number;

  constructor(seed = 1) {
    this.rng = mulberry32(seed);
  }

  rand(): number { return this.rng(); }

  alive(): Boat[] {
    const out: Boat[] = [];
    for (const b of this.boats) if (b?.alive) out.push(b);
    return out;
  }

  // Puts the given slots on a circle facing the middle, and clears the pond.
  place(slots: number[]): void {
    this.boats.fill(null);
    this.pickups = [];
    this.pads = [];
    this.events = [];
    this.t = 0;
    this.ring = C.R0;
    this.pickTimer = 2.5;
    const off = this.rng() * Math.PI * 2;
    slots.forEach((slot, i) => {
      const a = off + (i / slots.length) * Math.PI * 2;
      const r = C.R0 * 0.58;
      this.boats[slot] = newBoat(slot, Math.cos(a) * r, Math.sin(a) * r, a + Math.PI);
    });
  }

  // A boat on the rim circle at the given angle, facing the middle, without touching the others.
  addBoat(slot: number, angle: number): void {
    const r = C.R0 * 0.58;
    this.boats[slot] = newBoat(slot, Math.cos(angle) * r, Math.sin(angle) * r, angle + Math.PI);
  }

  step(dt: number, inputs: Array<Input | null>): void {
    if (!this.hold) {
      this.t += dt;
      this.ring = this.lobby ? C.R0 : ringAt(this.t);
    }
    for (let i = 0; i < this.bumpCd.length; i++) if (this.bumpCd[i] > 0) this.bumpCd[i] -= dt;
    for (const b of this.boats) if (b) this.steer(b, inputs[b.slot] ?? NEUTRAL, dt);
    this.magnets(dt);
    for (let pass = 0; pass < 2; pass++) this.collide();
    this.padsAndPickups(dt);
    for (const b of this.boats) if (b) this.edge(b, dt);
  }

  private steer(b: Boat, inp: Input, dt: number): void {
    if (!b.alive) {
      b.sink += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const f = Math.exp(-2.2 * dt);
      b.vx *= f;
      b.vy *= f;
      return;
    }
    b.dashCd = Math.max(0, b.dashCd - dt);
    b.dashT = Math.max(0, b.dashT - dt);
    b.heavy = Math.max(0, b.heavy - dt);
    b.magnet = Math.max(0, b.magnet - dt);
    b.padCd = Math.max(0, b.padCd - dt);
    b.hitAge += dt;
    let mx = Number.isFinite(inp.mx) ? inp.mx : 0;
    let my = Number.isFinite(inp.my) ? inp.my : 0;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const power = b.heavy > 0 ? 0.8 : 1;
    b.vx += mx * C.ACCEL * power * dt;
    b.vy += my * C.ACCEL * power * dt;
    const drag = Math.exp(-C.DRAG * dt);
    b.vx *= drag;
    b.vy *= drag;
    const speed = Math.hypot(b.vx, b.vy);
    if (inp.dash && b.dashCd <= 0) this.dash(b, mx, my, len, speed);
    if (inp.use && b.item === C.PICK_PAD) this.dropPad(b);
    const target = len > 0.15 ? Math.atan2(my, mx) : speed > 1.5 ? Math.atan2(b.vy, b.vx) : b.ang;
    b.ang = lerpAngle(b.ang, target, Math.min(1, dt * 10));
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }

  private dash(b: Boat, mx: number, my: number, len: number, speed: number): void {
    let dx = Math.cos(b.ang);
    let dy = Math.sin(b.ang);
    if (len > 0.2) { dx = mx / len; dy = my / len; } else if (speed > 1) { dx = b.vx / speed; dy = b.vy / speed; }
    b.vx += dx * C.DASH_SPEED;
    b.vy += dy * C.DASH_SPEED;
    b.dashCd = C.DASH_CD;
    b.dashT = C.DASH_TIME;
    this.events.push([EV_DASH, b.slot, ...this.at(b.x, b.y)]);
  }

  private dropPad(b: Boat): void {
    b.item = 0;
    this.pads.push({ id: this.nextId++, x: b.x, y: b.y, owner: b.slot, age: 0 });
    this.events.push([EV_PAD, b.slot, ...this.at(b.x, b.y)]);
  }

  private at(x: number, y: number): [number, number] {
    return [Math.round(x * 10), Math.round(y * 10)];
  }

  private magnets(dt: number): void {
    for (const m of this.boats) {
      if (!m?.alive || m.magnet <= 0) continue;
      for (const o of this.boats) {
        if (!o?.alive || o === m) continue;
        const dx = m.x - o.x;
        const dy = m.y - o.y;
        const d = Math.hypot(dx, dy);
        if (d > C.MAGNET_RANGE || d < 2.2) continue;
        const pull = (C.MAGNET_PULL * (1 - d / C.MAGNET_RANGE) * dt) / d;
        o.vx += dx * pull;
        o.vy += dy * pull;
      }
    }
  }

  private collide(): void {
    for (let i = 0; i < this.boats.length; i++) {
      const a = this.boats[i];
      if (!a?.alive) continue;
      for (let j = i + 1; j < this.boats.length; j++) {
        const b = this.boats[j];
        if (!b?.alive) continue;
        this.touch(a, b);
      }
    }
  }

  private touch(a: Boat, b: Boat): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const min = radiusOf(a) + radiusOf(b);
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    const d = Math.sqrt(d2) || 0.0001;
    const nx = d2 > 1e-8 ? dx / d : 1;
    const ny = d2 > 1e-8 ? dy / d : 0;
    const ma = massOf(a) * (a.dashT > 0 ? C.DASH_MASS : 1);
    const mb = massOf(b) * (b.dashT > 0 ? C.DASH_MASS : 1);
    const over = min - d;
    a.x -= nx * over * (mb / (ma + mb));
    a.y -= ny * over * (mb / (ma + mb));
    b.x += nx * over * (ma / (ma + mb));
    b.y += ny * over * (ma / (ma + mb));
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn >= 0) return;
    const j = (-(1 + C.RESTITUTION) * vn) / (1 / ma + 1 / mb);
    a.vx -= (j * nx) / ma;
    a.vy -= (j * ny) / ma;
    b.vx += (j * nx) / mb;
    b.vy += (j * ny) / mb;
    const power = clamp(-vn / 16, 0, 1);
    if (power < 0.06) return;
    a.hitBy = b.slot;
    a.hitAge = 0;
    b.hitBy = a.slot;
    b.hitAge = 0;
    const key = a.slot * C.MAX_PLAYERS + b.slot;
    if (this.bumpCd[key] > 0) return;
    this.bumpCd[key] = 0.12;
    const [px, py] = this.at(a.x + nx * radiusOf(a), a.y + ny * radiusOf(a));
    this.events.push([EV_BUMP, px, py, Math.round(power * 100), a.slot, b.slot]);
  }

  private padsAndPickups(dt: number): void {
    for (const p of this.pads) p.age += dt;
    this.pads = this.pads.filter((p) => p.age < C.PAD_LIFE);
    for (const b of this.boats) {
      if (!b?.alive) continue;
      for (const p of this.pads) this.padTouch(b, p);
      for (const k of this.pickups) {
        if (Math.hypot(k.x - b.x, k.y - b.y) < C.PICKUP_R + radiusOf(b)) this.collect(b, k);
      }
    }
    this.pickups = this.pickups.filter((k) => k.id > 0 && Math.hypot(k.x, k.y) < this.ring - 0.6);
    for (const k of this.pickups) k.age += dt;
    if (this.lobby || this.hold) return;
    this.pickTimer -= dt;
    if (this.pickTimer <= 0 && this.t > 2.5) {
      this.pickTimer = C.PICKUP_EVERY * Math.max(0.6, this.ring / C.R0);
      if (this.pickups.length < C.PICKUP_MAX) this.spawnPickup();
    }
  }

  private padTouch(b: Boat, p: Pad): void {
    if (b.padCd > 0 || (p.owner === b.slot && p.age < 0.9)) return;
    const dx = b.x - p.x;
    const dy = b.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > C.PAD_R + 0.2) return;
    const sp = Math.hypot(b.vx, b.vy);
    const nx = d > 0.2 ? dx / d : sp > 0.1 ? b.vx / sp : 1;
    const ny = d > 0.2 ? dy / d : sp > 0.1 ? b.vy / sp : 0;
    b.vx = nx * C.PAD_LAUNCH;
    b.vy = ny * C.PAD_LAUNCH;
    b.padCd = 0.7;
    if (p.owner !== b.slot) { b.hitBy = p.owner; b.hitAge = 0; }
    this.events.push([EV_LAUNCH, b.slot, ...this.at(b.x, b.y)]);
  }

  private collect(b: Boat, k: Pickup): void {
    if (k.kind === C.PICK_PAD && b.item !== 0) return;
    if (k.kind === C.PICK_HEAVY) b.heavy = C.HEAVY_TIME;
    else if (k.kind === C.PICK_MAGNET) b.magnet = C.MAGNET_TIME;
    else b.item = C.PICK_PAD;
    this.events.push([EV_PICK, b.slot, k.kind, ...this.at(k.x, k.y)]);
    k.id = -1;
  }

  private spawnPickup(): void {
    const room = this.ring - 3.6;
    if (room < 1.5) return;
    for (let tries = 0; tries < 8; tries++) {
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * room;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const crowded = this.boats.some((b) => b?.alive && Math.hypot(b.x - x, b.y - y) < 4) || this.pickups.some((k) => Math.hypot(k.x - x, k.y - y) < 4);
      if (crowded) continue;
      const kind = Math.floor(this.rng() * 3);
      this.pickups.push({ id: this.nextId++, kind, x: round1(x), y: round1(y), age: 0 });
      return;
    }
  }

  private edge(b: Boat, dt: number): void {
    void dt;
    if (!b.alive) return;
    const d = Math.hypot(b.x, b.y);
    if (this.lobby) {
      const lim = this.ring - radiusOf(b);
      if (d > lim) {
        const nx = b.x / d;
        const ny = b.y / d;
        b.x = nx * lim;
        b.y = ny * lim;
        const vn = b.vx * nx + b.vy * ny;
        if (vn > 0) { b.vx -= 1.6 * vn * nx; b.vy -= 1.6 * vn * ny; }
      }
      return;
    }
    if (d <= this.ring) return;
    b.alive = false;
    b.sink = 0.0001;
    b.item = 0;
    const by = b.hitAge < C.CREDIT_WINDOW && b.hitBy >= 0 && b.hitBy !== b.slot ? b.hitBy : -1;
    this.events.push([EV_SINK, b.slot, ...this.at(b.x, b.y), by]);
  }
}
