import { arenaById, hillAt, inward } from './arena.ts';
import type { Arena } from './arena.ts';
import * as C from './consts.ts';
import { blast, collect, dropPad, pickupTimer, spawnPickup } from './items.ts';
import { MODE_HILL, MOD_BIG, MOD_GALE, MOD_RUSH, MOD_SLICK, MOD_TIDE } from './rules.ts';
import { lerpAngle } from './util.ts';
import { clamp, lerp, mulberry32 } from '../../../../web-shared/src/util.ts';

export const EV_BUMP = 1;
export const EV_DASH = 2;
export const EV_SINK = 3;
export const EV_PICK = 4;
export const EV_PAD = 5;
export const EV_LAUNCH = 6;
export const EV_HOP = 7;
export const EV_LAND = 8;
export const EV_BLAST = 9;
export const EV_BUOY = 10;
export const EV_ROCK = 11;
export const EV_ANCHOR = 12;
export const EV_DODGE = 13;

export type Ev = number[];

export interface Boat {
  slot: number;
  x: number; y: number; vx: number; vy: number; ang: number;
  alive: boolean;
  sink: number;
  heavy: number; turbo: number; bubble: number; pogo: number; buoy: number; anchor: number; item: number;
  dashCd: number; dashT: number; hopCd: number; z: number; vz: number; padCd: number;
  hitBy: number; hitAge: number;
  settle: number;
}

export interface Pickup { id: number; kind: number; x: number; y: number; age: number }
export interface Pad { id: number; x: number; y: number; owner: number; age: number }
export interface Input { mx: number; my: number; dash: boolean; use: boolean; hop: boolean }

export const NEUTRAL: Input = { mx: 0, my: 0, dash: false, use: false, hop: false };

export function newBoat(slot: number, x: number, y: number, ang: number): Boat {
  return {
    slot, x, y, vx: 0, vy: 0, ang, alive: true, sink: 0, heavy: 0, turbo: 0, bubble: 0, pogo: 0, buoy: 0, anchor: 0, item: 0,
    dashCd: 0, dashT: 0, hopCd: 0, z: 0, vz: 0, padCd: 0, hitBy: -1, hitAge: 99, settle: 0,
  };
}

export const radiusOf = (b: Boat, mod = 0): number => (b.heavy > 0 ? C.HEAVY_R : C.BOAT_R) * (mod === MOD_BIG ? C.BIG_SCALE : 1);
export const massOf = (b: Boat, mod = 0): number => {
  if (b.anchor > 0) return 40;
  return (b.heavy > 0 ? C.HEAVY_MASS : C.MASS) * (mod === MOD_BIG ? 1.5 : 1);
};
// A bubble takes a third of a hit and hands back a little more than it got.
function bubbleShare(a: Boat, b: Boat): [number, number] {
  if ((a.bubble > 0) === (b.bubble > 0)) return [1, 1];
  return a.bubble > 0 ? [C.BUBBLE_TAKEN, C.BUBBLE_GIVEN] : [C.BUBBLE_GIVEN, C.BUBBLE_TAKEN];
}

export const airborne = (b: Boat): boolean => b.z > C.HOP_PASS;

export function ringAt(t: number, min = C.R_MIN, end = C.R_END): number {
  if (t <= C.SHRINK_DELAY) return C.R0;
  const a = t - C.SHRINK_DELAY;
  if (a < C.SHRINK_TIME) return C.R0 + (min - C.R0) * (a / C.SHRINK_TIME);
  const b = a - C.SHRINK_TIME;
  if (b < C.FINAL_TIME) return min + (end - min) * (b / C.FINAL_TIME);
  const c = b - C.FINAL_TIME;
  return Math.max(0, end * (1 - c / C.COLLAPSE_TIME));
}

// How big the water is at a time into the round, for this arena, mode and twist.
export function ringSchedule(arena: Arena, mode: number, mod: number, t: number): number {
  if (mode === MODE_HILL) return C.R0 * lerp(1, 0.8, clamp(t / 60, 0, 1));
  return ringAt(t * (mod === MOD_TIDE ? 1.6 : 1), arena.minFrac * C.R0, arena.endFrac * C.R0);
}

// The wind of a gale: it turns to a new heading every few seconds.
export function windAt(t: number): [number, number] {
  const a = Math.floor(t / 6) * 2.3 + 0.6;
  return [Math.cos(a) * C.GALE_PUSH, Math.sin(a) * C.GALE_PUSH];
}

export class Sim {
  boats: Array<Boat | null> = Array.from({ length: C.MAX_PLAYERS }, () => null);
  pickups: Pickup[] = [];
  pads: Pad[] = [];
  events: Ev[] = [];
  team: number[] = new Array(C.MAX_PLAYERS).fill(-1);
  hillScore: number[] = new Array(C.MAX_PLAYERS).fill(0);
  hillGoal: number = C.HILL_GOAL;
  arena: Arena = arenaById(0);
  mod = 0;
  mode = 0;
  t = 0;
  ring = C.R0;
  lobby = false;
  hold = false;
  // Seconds after Go in which bots only float, so someone new is not out before they find the stick.
  calm = 0;
  // Until this time after Go the edge holds boats in, so no round is decided in the first moments.
  grace = 0;
  pickTimer = 0;
  nextId = 1;
  private bumpCd: number[] = new Array(C.MAX_PLAYERS * C.MAX_PLAYERS).fill(0);
  private dodgeCd: number[] = new Array(C.MAX_PLAYERS).fill(0);
  private rng: () => number;

  constructor(seed = 1) {
    this.rng = mulberry32(seed);
  }

  rand(): number { return this.rng(); }
  rad(b: Boat): number { return radiusOf(b, this.mod); }
  mass(b: Boat): number { return massOf(b, this.mod); }
  at(x: number, y: number): [number, number] { return [Math.round(x * 10), Math.round(y * 10)]; }
  inside(x: number, y: number): number { return this.arena.sdf(x, y, this.t, this.ring); }

  alive(): Boat[] {
    const out: Boat[] = [];
    for (const b of this.boats) if (b?.alive) out.push(b);
    return out;
  }

  ringFor(t: number): number { return ringSchedule(this.arena, this.mode, this.mod, t); }

  hillPos(): [number, number] | null {
    return this.mode === MODE_HILL && !this.lobby ? hillAt(this.arena, this.t) : null;
  }

  // Puts the given slots on the arena's start points, and clears the water.
  place(slots: number[]): void {
    this.boats.fill(null);
    this.pickups = [];
    this.pads = [];
    this.events = [];
    this.hillScore.fill(0);
    this.hillGoal = C.HILL_GOALS[clamp(slots.length, 0, C.MAX_PLAYERS)];
    this.t = 0;
    this.ring = C.R0;
    this.pickTimer = 2.5;
    const off = this.rng() * Math.PI * 2;
    slots.forEach((slot, i) => {
      const [x, y, a] = this.arena.spawn(i, slots.length, off);
      this.boats[slot] = newBoat(slot, x, y, a);
    });
  }

  // A boat on its own start point, for the lobby and for coming back in.
  addBoat(slot: number): void {
    const [x, y, a] = this.arena.spawn(slot, C.MAX_PLAYERS, 0.4);
    this.boats[slot] = newBoat(slot, x, y, a);
  }

  respawn(slot: number): void {
    const old = this.boats[slot];
    const [x, y, a] = this.arena.spawn(slot, C.MAX_PLAYERS, 0.4);
    const b = newBoat(slot, x, y, a);
    const need = C.BOAT_R + 1;
    for (let k = 0; k < 8 && this.inside(b.x, b.y) < need; k++) { b.x *= 0.85; b.y *= 0.85; }
    if (old) b.hitAge = 99;
    this.boats[slot] = b;
  }

  step(dt: number, inputs: Array<Input | null>): void {
    if (!this.hold) {
      this.t += dt;
      this.ring = this.lobby ? C.R0 : this.ringFor(this.t);
    }
    for (let i = 0; i < this.bumpCd.length; i++) if (this.bumpCd[i] > 0) this.bumpCd[i] -= dt;
    for (let i = 0; i < this.dodgeCd.length; i++) if (this.dodgeCd[i] > 0) this.dodgeCd[i] -= dt;
    for (const b of this.boats) if (b) this.steer(b, inputs[b.slot] ?? NEUTRAL, dt);
    for (let pass = 0; pass < 2; pass++) this.collide();
    for (const b of this.boats) if (b?.alive) this.rocks(b);
    this.padsAndPickups(dt);
    for (const b of this.boats) if (b) this.edge(b);
    this.scoreHill(dt);
  }

  private sinkDrift(b: Boat, dt: number): void {
    b.sink += dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const f = Math.exp(-2.2 * dt);
    b.vx *= f;
    b.vy *= f;
  }

  private timers(b: Boat, dt: number): void {
    b.dashCd = Math.max(0, b.dashCd - dt * (b.turbo > 0 ? 2 : 1));
    b.dashT = Math.max(0, b.dashT - dt);
    b.hopCd = Math.max(0, b.hopCd - dt);
    b.padCd = Math.max(0, b.padCd - dt);
    b.hitAge += dt;
    b.settle = Math.max(0, b.settle - dt);
    for (const k of ['heavy', 'turbo', 'bubble', 'pogo', 'buoy', 'anchor'] as const) b[k] = Math.max(0, b[k] - dt);
  }

  private steer(b: Boat, inp: Input, dt: number): void {
    if (!b.alive) { this.sinkDrift(b, dt); return; }
    this.timers(b, dt);
    const planted = b.anchor > 0;
    let mx = Number.isFinite(inp.mx) && !planted ? inp.mx : 0;
    let my = Number.isFinite(inp.my) && !planted ? inp.my : 0;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const air = b.z > 0;
    this.accelerate(b, mx, my, air, dt);
    if (planted) { b.vx *= Math.exp(-14 * dt); b.vy *= Math.exp(-14 * dt); }
    if (air) this.fly(b, dt);
    else if (!planted) {
      if (inp.hop) this.hop(b);
      else if (inp.dash && b.dashCd <= 0) this.dash(b, mx, my, len, Math.hypot(b.vx, b.vy));
    }
    if (inp.use && !air) this.useItem(b);
    const speed = Math.hypot(b.vx, b.vy);
    const target = len > 0.15 ? Math.atan2(my, mx) : speed > 1.5 ? Math.atan2(b.vy, b.vx) : b.ang;
    b.ang = lerpAngle(b.ang, target, Math.min(1, dt * 12));
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }

  private accelerate(b: Boat, mx: number, my: number, air: boolean, dt: number): void {
    let power = (b.heavy > 0 ? 0.8 : 1) * (b.turbo > 0 ? C.TURBO_POWER : 1) * (air ? C.HOP_AIR_CONTROL : 1) * (b.settle > 0 ? C.SETTLE_POWER : 1);
    if (mx * b.vx + my * b.vy < 0 && !air && this.mod !== MOD_SLICK) power *= C.BRAKE;
    b.vx += mx * C.ACCEL * power * dt;
    b.vy += my * C.ACCEL * power * dt;
    const [fx, fy] = this.arena.flow(b.x, b.y, this.t);
    const wind = this.mod === MOD_GALE ? windAt(this.t) : [0, 0];
    const k = (air ? 0.4 : 1) * dt / Math.sqrt(this.mass(b));
    b.vx += (fx + wind[0]) * k;
    b.vy += (fy + wind[1]) * k;
    const drag = Math.exp(-C.DRAG * (this.mod === MOD_SLICK ? C.SLICK_DRAG : 1) * dt);
    b.vx *= drag;
    b.vy *= drag;
  }

  private hop(b: Boat): void {
    if (b.hopCd > 0 || b.z > 0) return;
    b.vz = C.HOP_V * (b.pogo > 0 ? C.POGO_V : 1);
    b.z = 0.0001;
    b.hopCd = b.pogo > 0 ? C.POGO_CD : C.HOP_CD;
    this.events.push([EV_HOP, b.slot, ...this.at(b.x, b.y)]);
  }

  private fly(b: Boat, dt: number): void {
    b.vz -= C.HOP_GRAVITY * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) this.land(b);
  }

  private land(b: Boat): void {
    b.z = 0;
    b.vz = 0;
    const shove = C.LAND_PUSH * (b.pogo > 0 ? C.POGO_PUSH : 1);
    for (const o of this.boats) {
      if (!o?.alive || o === b || o.z > 0) continue;
      const dx = o.x - b.x;
      const dy = o.y - b.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const reach = C.LAND_R * (b.pogo > 0 ? 1.35 : 1) + this.rad(o);
      if (d > reach) continue;
      const dv = (shove * (1 - 0.55 * (d / reach))) / this.mass(o);
      const bubble = o.bubble > 0 ? 0.25 : 1;
      o.vx += (dx / d) * dv * bubble;
      o.vy += (dy / d) * dv * bubble;
      o.hitBy = b.slot;
      o.hitAge = 0;
    }
    this.events.push([EV_LAND, b.slot, ...this.at(b.x, b.y), Math.round((b.pogo > 0 ? 1 : 0.55) * 100)]);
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

  private useItem(b: Boat): void {
    if (b.item === C.PICK_PAD) dropPad(this, b);
    else if (b.item === C.PICK_BLAST) blast(this, b);
    else if (b.item === C.PICK_ANCHOR) {
      b.item = 0;
      b.anchor = C.ANCHOR_TIME;
      this.events.push([EV_ANCHOR, b.slot, ...this.at(b.x, b.y)]);
    }
  }

  private collide(): void {
    for (let i = 0; i < this.boats.length; i++) {
      const a = this.boats[i];
      if (!a?.alive) continue;
      for (let j = i + 1; j < this.boats.length; j++) {
        const b = this.boats[j];
        if (!b?.alive) continue;
        if (airborne(a) !== airborne(b)) this.passUnder(airborne(a) ? a : b, airborne(a) ? b : a);
        else if (!airborne(a)) this.touch(a, b);
      }
    }
  }

  // A boat that rams straight under a hopping one is dodged; the hopper gets told so it can show it.
  private passUnder(high: Boat, low: Boat): void {
    const dx = high.x - low.x;
    const dy = high.y - low.y;
    const reach = this.rad(high) + this.rad(low);
    if (dx * dx + dy * dy >= reach * reach || this.dodgeCd[high.slot] > 0) return;
    const d = Math.hypot(dx, dy) || 1;
    const closing = (low.vx * dx + low.vy * dy) / d;
    if (closing < C.DODGE_SPEED) return;
    this.dodgeCd[high.slot] = 0.8;
    this.events.push([EV_DODGE, high.slot, ...this.at(high.x, high.y), low.slot]);
  }

  private touch(a: Boat, b: Boat): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const min = this.rad(a) + this.rad(b);
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    const d = Math.sqrt(d2) || 0.0001;
    const nx = d2 > 1e-8 ? dx / d : 1;
    const ny = d2 > 1e-8 ? dy / d : 0;
    const ma = this.mass(a) * (a.dashT > 0 ? C.DASH_MASS : 1);
    const mb = this.mass(b) * (b.dashT > 0 ? C.DASH_MASS : 1);
    const over = min - d;
    a.x -= nx * over * (mb / (ma + mb));
    a.y -= ny * over * (mb / (ma + mb));
    b.x += nx * over * (ma / (ma + mb));
    b.y += ny * over * (ma / (ma + mb));
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn >= 0) return;
    const approachA = Math.max(0, a.vx * nx + a.vy * ny);
    const approachB = Math.max(0, -(b.vx * nx + b.vy * ny));
    const j = (-(1 + C.RESTITUTION) * vn) / (1 / ma + 1 / mb);
    const [ja, jb] = bubbleShare(a, b);
    a.vx -= (j * ja * nx) / ma;
    a.vy -= (j * ja * ny) / ma;
    b.vx += (j * jb * nx) / mb;
    b.vy += (j * jb * ny) / mb;
    const power = clamp(-vn / 16, 0, 1);
    if (power < 0.06) return;
    a.hitBy = b.slot;
    a.hitAge = 0;
    b.hitBy = a.slot;
    b.hitAge = 0;
    const key = a.slot * C.MAX_PLAYERS + b.slot;
    if (this.bumpCd[key] > 0) return;
    this.bumpCd[key] = 0.12;
    this.kick(a, b, nx, ny, approachA, approachB);
    const [px, py] = this.at(a.x + nx * this.rad(a), a.y + ny * this.rad(a));
    const atk = approachA >= approachB ? a.slot : b.slot;
    this.events.push([EV_BUMP, px, py, Math.round(power * 100), a.slot, b.slot, atk, Math.round(nx * 100), Math.round(ny * 100)]);
  }

  // Only the speed along the line between the boats counts, so a straight hit flies and a glancing one barely moves it.
  private kick(a: Boat, b: Boat, nx: number, ny: number, approachA: number, approachB: number): void {
    const aWins = approachA >= approachB;
    const atk = aWins ? a : b;
    const vic = aWins ? b : a;
    const dir = aWins ? 1 : -1;
    const strength = aWins ? approachA : approachB;
    const hit = C.KNOCK * clamp(strength / 14, 0, 1.4) ** 1.3 * (atk.dashT > 0 ? 1.35 : 1);
    const shield = bubbleShare(vic, atk)[0];
    vic.vx += (dir * nx * hit * shield) / this.mass(vic);
    vic.vy += (dir * ny * hit * shield) / this.mass(vic);
    const recoil = vic.anchor > 0 ? C.ANCHOR_REFLECT : 0.3;
    atk.vx -= (dir * nx * hit * recoil) / this.mass(atk);
    atk.vy -= (dir * ny * hit * recoil) / this.mass(atk);
    this.absorb(atk, dir * nx, dir * ny);
  }

  // The rammer stops on contact instead of following its victim out, so a fair hit never costs you the round.
  private absorb(atk: Boat, ux: number, uy: number): void {
    const fwd = atk.vx * ux + atk.vy * uy;
    if (fwd <= 0) return;
    atk.vx -= ux * fwd * C.FOLLOW_ABSORB;
    atk.vy -= uy * fwd * C.FOLLOW_ABSORB;
    atk.dashT = Math.min(atk.dashT, 0.05);
    atk.settle = C.SETTLE_TIME;
  }

  private rocks(b: Boat): void {
    if (airborne(b)) return;
    for (const r of this.arena.rocks) {
      const dx = b.x - r.x;
      const dy = b.y - r.y;
      const min = r.r + this.rad(b);
      const d = Math.hypot(dx, dy);
      if (d >= min) continue;
      const nx = d > 1e-6 ? dx / d : 1;
      const ny = d > 1e-6 ? dy / d : 0;
      b.x = r.x + nx * min;
      b.y = r.y + ny * min;
      const vn = b.vx * nx + b.vy * ny;
      if (vn >= 0) continue;
      b.vx -= (1 + 0.85) * vn * nx;
      b.vy -= (1 + 0.85) * vn * ny;
      const power = clamp(-vn / 16, 0, 1);
      if (power > 0.12) this.events.push([EV_ROCK, ...this.at(r.x + nx * r.r, r.y + ny * r.r), Math.round(power * 100), b.slot]);
    }
  }

  private padsAndPickups(dt: number): void {
    for (const p of this.pads) p.age += dt;
    this.pads = this.pads.filter((p) => p.age < C.PAD_LIFE);
    for (const b of this.boats) {
      if (!b?.alive || b.z > 0) continue;
      for (const p of this.pads) this.padTouch(b, p);
      for (const k of this.pickups) {
        if (Math.hypot(k.x - b.x, k.y - b.y) < C.PICKUP_R + this.rad(b)) collect(this, b, k);
      }
    }
    this.pickups = this.pickups.filter((k) => k.id > 0 && this.inside(k.x, k.y) > 0.6);
    for (const k of this.pickups) k.age += dt;
    if (this.lobby || this.hold) return;
    this.pickTimer -= dt;
    if (this.pickTimer <= 0 && this.t > 2.5) {
      this.pickTimer = pickupTimer(this);
      if (this.pickups.length < (this.mod === MOD_RUSH ? 5 : C.PICKUP_MAX)) spawnPickup(this);
    }
  }

  // Your own pad, and a team-mate's, never throws you.
  private friendly(owner: number, slot: number): boolean {
    return owner === slot || (this.team[owner] >= 0 && this.team[owner] === this.team[slot]);
  }

  private padTouch(b: Boat, p: Pad): void {
    if (b.padCd > 0 || this.friendly(p.owner, b.slot)) return;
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

  private edge(b: Boat): void {
    if (!b.alive || b.z > 0) return;
    const s = this.inside(b.x, b.y);
    if (this.lobby) {
      if (s < this.rad(b)) this.bounceIn(b, this.rad(b) - s, 1.6);
      return;
    }
    if (s >= 0 && this.ring > 0) return;
    if (this.t < this.grace) {
      this.bounceIn(b, this.rad(b) + 0.6 - s, 1.6);
      return;
    }
    if (b.buoy > 0) {
      b.buoy = 0;
      this.bounceIn(b, this.rad(b) + 1.2 - s, 2);
      this.events.push([EV_BUOY, b.slot, ...this.at(b.x, b.y)]);
      return;
    }
    b.alive = false;
    b.sink = 0.0001;
    b.item = 0;
    const by = b.hitAge < C.CREDIT_WINDOW && b.hitBy >= 0 && b.hitBy !== b.slot ? b.hitBy : -1;
    this.events.push([EV_SINK, b.slot, ...this.at(b.x, b.y), by]);
  }

  private bounceIn(b: Boat, depth: number, bounce: number): void {
    const [nx, ny] = inward(this.arena, b.x, b.y, this.t, this.ring);
    b.x += nx * depth;
    b.y += ny * depth;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { b.vx -= bounce * vn * nx; b.vy -= bounce * vn * ny; }
    if (bounce > 1.9) { b.vx += nx * 9; b.vy += ny * 9; }
  }

  private scoreHill(dt: number): void {
    const hill = this.hillPos();
    if (!hill || this.hold) return;
    const inside = this.boats.filter((b): b is Boat => !!b?.alive && b.z <= C.HOP_PASS && Math.hypot(b.x - hill[0], b.y - hill[1]) < C.HILL_R);
    if (inside.length === 1) this.hillScore[inside[0].slot] += dt;
  }
}
