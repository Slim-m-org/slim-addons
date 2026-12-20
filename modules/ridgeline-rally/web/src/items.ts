import { BOOST_ITEM_S, giveBoost, LEGACY_TOP_SPEED, SHIELD_S, spinOut, VERGE, type Kart } from './kart.ts';
import type { Racer, RaceEvent } from './race.ts';
import type { Near, Track } from './track.ts';
import { wrapAngle } from './util.ts';
import { clamp } from '../../../../web-shared/src/util.ts';
import {
  FLAG_COMET, FLAG_SHIELD, FLAG_SPIN, ITEM_BOOST, ITEM_COMET, ITEM_FLARE, ITEM_MINE, ITEM_QUAKE, ITEM_SEEKER, ITEM_SHIELD, ITEM_SLICK, ITEM_MAX, type PodRec,
} from './wire.ts';

export const COMET_S = 3.2;
export const COMET_MUL = 1.6;
const COMET_MUL_FLOOR = 1.55;
// Pod speeds at the legacy top speed; a room's pods fly faster by the same share its karts do.
export const FLARE_SPEED = 66;
export const SEEKER_SPEED = 44;
export const podScale = (top: number): number => top / LEGACY_TOP_SPEED;
export const QUAKE_WINDUP_S = 0.55;
export const QUAKE_REACH = 22;
export const MINE_ARM_S = 0.9;
export const MINE_BLAST_R = 5.2;
const FLARE_LIFE_S = 2.8;
const SEEKER_LIFE_S = 8;
const MINE_LIFE_S = 45;
const QUAKE_LIFE_S = 1.25;
const QUAKE_SPEED = 50;
const SEEKER_TURN = 2.9;
const MINE_TRIGGER_R = 2.6;
const HIT_R = 2.4;
const OWNER_SAFE_S = 0.45;
const IMMUNE_MS = 1300;
const MAX_MINES = 6;
const MAX_PODS = 14;

export interface Pod { id: number; kind: number; x: number; z: number; yaw: number; age: number; target: number; owner: number; hint: number }

// What the pods need from the race they fly in.
export interface PodWorld {
  track: Track;
  racers: readonly Racer[];
  nowMs: number;
  top: number;
  events: RaceEvent[];
  // True for karts the host steers itself: bots, absent players and finished ones.
  driven(r: Racer): boolean;
  rank(): Racer[];
  dropSlick(r: Racer): void;
}

export interface Threat { text: string; level: number }

const r2 = (v: number): number => Math.round(v * 10) / 10;

// How likely each item is at a place, 0 for the leader and 1 for the last kart. Index is the item id.
export function itemWeights(t: number): number[] {
  const mix = (a: number, b: number): number => a + (b - a) * t;
  const ramp = (from: number, peak: number): number => clamp((t - from) / (1 - from), 0, 1) * peak;
  const w: number[] = new Array(ITEM_MAX + 1).fill(0);
  w[ITEM_BOOST] = mix(0.22, 0.12);
  w[ITEM_SHIELD] = mix(0.2, 0.1);
  w[ITEM_SLICK] = mix(0.14, 0.04);
  w[ITEM_FLARE] = mix(0.18, 0.14);
  w[ITEM_SEEKER] = ramp(0.2, 0.22);
  w[ITEM_MINE] = mix(0.2, 0.04);
  w[ITEM_QUAKE] = ramp(0.3, 0.16);
  w[ITEM_COMET] = ramp(0.55, 0.3);
  return w;
}

export function rollItem(t: number, roll: number): number {
  const w = itemWeights(t);
  let left = roll * w.reduce((a, b) => a + b, 0);
  for (let i = 1; i <= ITEM_MAX; i++) {
    left -= w[i];
    if (left < 0) return i;
  }
  return ITEM_BOOST;
}

// Whether a kart is under a comet's push, which other pages draw as a bigger flame.
export const isComet = (k: Kart): boolean => k.boostT > 0 && k.boostMul >= COMET_MUL_FLOOR;
export const cometFlag = (k: Kart): number => (isComet(k) ? FLAG_COMET : 0);

// The items that act on the kart that uses them. True when this was one.
export function selfEffect(item: number, k: Kart): boolean {
  if (item === ITEM_BOOST) giveBoost(k, BOOST_ITEM_S, 1.5);
  else if (item === ITEM_SHIELD) k.shieldT = SHIELD_S;
  else if (item === ITEM_COMET) giveBoost(k, COMET_S, COMET_MUL);
  else return false;
  return true;
}

// Where the host believes a kart is: a connected player's last report, carried forward a little.
export function posOf(w: PodWorld, r: Racer): { x: number; z: number } {
  if (w.driven(r)) return r.k;
  const lag = clamp((w.nowMs - r.heardAt) / 1000, 0, 0.15);
  return { x: r.k.x + r.k.vx * lag, z: r.k.z + r.k.vz * lag };
}

// The nearest warning for a kart from what is in the air: a seeker on it, a flare coming down its lane, a quake charging close by.
export function threatFor(pods: readonly PodRec[], slot: number, x: number, z: number): Threat | null {
  let best: Threat | null = null;
  const note = (text: string, level: number): void => {
    if (!best || level > best.level) best = { text, level: clamp(level, 0.05, 1) };
  };
  for (const p of pods) {
    const dx = x - p.x;
    const dz = z - p.z;
    const dist = Math.hypot(dx, dz);
    if (p.kind === ITEM_SEEKER && p.target === slot && dist < 110) note('Seeker locked on', 1 - dist / 110);
    else if (p.kind === ITEM_FLARE && p.owner !== slot) {
      const along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
      const across = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
      if (along > 0 && along < 90 && Math.abs(across) < 4.5) note('Flare in your lane', 1 - along / 90);
    } else if (p.kind === ITEM_QUAKE && p.owner !== slot && p.age < QUAKE_WINDUP_S + 0.2 && dist < QUAKE_REACH + 6) note('Quake charging', 1 - dist / (QUAKE_REACH + 6));
  }
  return best;
}

export class PodField {
  pods: Pod[] = [];
  next = 1;
  private readonly immune = new Map<number, number>();
  private readonly near = {} as Near;
  private readonly aim = {} as Near;

  clear(): void {
    this.pods = [];
    this.immune.clear();
  }

  adopt(recs: readonly PodRec[]): void {
    this.pods = recs.map((p) => ({ ...p, hint: 0 }));
    this.next = Math.max(1, ...recs.map((p) => p.id + 1));
  }

  recs(): PodRec[] {
    return this.pods.map((p) => ({ id: p.id, kind: p.kind, x: p.x, z: p.z, yaw: p.yaw, age: p.age, target: p.target, owner: p.owner }));
  }

  // What happens when a racer uses an item: the self items change its kart, the rest put something in the world.
  activate(w: PodWorld, r: Racer, item: number): void {
    w.events.push({ e: 'use', a: [r.slot, item] });
    if (item === ITEM_SLICK) w.dropSlick(r);
    else if (item === ITEM_FLARE || item === ITEM_SEEKER) this.launch(w, r, item);
    else if (item === ITEM_MINE) this.dropMine(w, r);
    else if (item === ITEM_QUAKE) this.add({ kind: ITEM_QUAKE, ...posOf(w, r), yaw: 0, owner: r.slot, target: -1 });
    else if (w.driven(r)) selfEffect(item, r.k);
  }

  private add(p: Pick<Pod, 'kind' | 'x' | 'z' | 'yaw' | 'owner' | 'target'>): Pod {
    if (this.pods.length >= MAX_PODS) this.pods.shift();
    const pod: Pod = { ...p, id: this.next++, age: 0, hint: 0 };
    this.pods.push(pod);
    return pod;
  }

  private launch(w: PodWorld, r: Racer, kind: number): void {
    const at = posOf(w, r);
    const yaw = r.k.yaw;
    const target = kind === ITEM_SEEKER ? this.pickTarget(w, r) : -1;
    this.add({ kind, x: at.x + Math.sin(yaw) * 2.8, z: at.z + Math.cos(yaw) * 2.8, yaw, owner: r.slot, target });
  }

  // The kart one place ahead, or the nearest rival when the user leads.
  private pickTarget(w: PodWorld, r: Racer): number {
    const order = w.rank().filter((o) => o.finishMs < 0);
    const at = order.indexOf(r);
    if (at > 0) return order[at - 1].slot;
    let best = -1;
    let bestD = Infinity;
    for (const o of order) {
      const d = o === r ? Infinity : Math.hypot(o.k.x - r.k.x, o.k.z - r.k.z);
      if (d < bestD) {
        best = o.slot;
        bestD = d;
      }
    }
    return best;
  }

  private dropMine(w: PodWorld, r: Racer): void {
    const mines = this.pods.filter((p) => p.kind === ITEM_MINE);
    if (mines.length >= MAX_MINES) this.pods.splice(this.pods.indexOf(mines[0]), 1);
    const at = posOf(w, r);
    this.add({ kind: ITEM_MINE, x: at.x - Math.sin(r.k.yaw) * 5.5, z: at.z - Math.cos(r.k.yaw) * 5.5, yaw: r.k.yaw, owner: r.slot, target: -1 });
  }

  step(w: PodWorld, dt: number): void {
    for (const [slot, until] of this.immune) if (until <= w.nowMs) this.immune.delete(slot);
    for (const p of [...this.pods]) {
      p.age += dt;
      if (this.advance(w, p, dt)) this.pods.splice(this.pods.indexOf(p), 1);
    }
  }

  // Moves one pod on a step. True when it is spent.
  private advance(w: PodWorld, p: Pod, dt: number): boolean {
    switch (p.kind) {
      case ITEM_FLARE: return this.flare(w, p, dt);
      case ITEM_SEEKER: return this.seeker(w, p, dt);
      case ITEM_MINE: return this.mine(w, p);
      default: return this.quake(w, p);
    }
  }

  // The first kart a moving pod touches, if any.
  private touched(w: PodWorld, p: Pod, radius: number, safeOwner = true): Racer | null {
    for (const r of w.racers) {
      if (r.finishMs >= 0 || (safeOwner && r.slot === p.owner && p.age < OWNER_SAFE_S) || this.immune.has(r.slot)) continue;
      const at = posOf(w, r);
      if (Math.hypot(at.x - p.x, at.z - p.z) < radius) return r;
    }
    return null;
  }

  private hit(w: PodWorld, p: Pod, r: Racer, x: number, z: number): void {
    const spinning = w.driven(r) ? r.k.spinT > 0 : (r.flags & FLAG_SPIN) !== 0;
    if (spinning) return;
    const driven = w.driven(r);
    const shielded = driven ? r.k.shieldT > 0 : (r.flags & FLAG_SHIELD) !== 0;
    if (shielded) {
      if (driven) r.k.shieldT = 0;
      else r.flags &= ~FLAG_SHIELD;
    } else if (driven) spinOut(r.k);
    this.immune.set(r.slot, w.nowMs + IMMUNE_MS);
    w.events.push({ e: 'hit', a: [r.slot, p.kind, r2(x), r2(z), shielded ? 0 : 1, p.owner] });
  }

  private boom(w: PodWorld, p: Pod): void {
    w.events.push({ e: 'boom', a: [p.kind, r2(p.x), r2(p.z)] });
  }

  private offRoad(w: PodWorld, p: Pod): boolean {
    w.track.nearest(p.x, p.z, p.hint, this.near);
    p.hint = this.near.i;
    return Math.abs(this.near.lat) > this.near.hw + VERGE - 1;
  }

  private flare(w: PodWorld, p: Pod, dt: number): boolean {
    const speed = FLARE_SPEED * podScale(w.top);
    p.x += Math.sin(p.yaw) * speed * dt;
    p.z += Math.cos(p.yaw) * speed * dt;
    const victim = this.touched(w, p, HIT_R);
    if (victim) {
      this.hit(w, p, victim, p.x, p.z);
      return true;
    }
    if (p.age > FLARE_LIFE_S || this.offRoad(w, p)) {
      this.boom(w, p);
      return true;
    }
    return false;
  }

  private seeker(w: PodWorld, p: Pod, dt: number): boolean {
    const target = w.racers.find((r) => r.slot === p.target);
    if (!target || target.finishMs >= 0 || p.age > SEEKER_LIFE_S) {
      this.boom(w, p);
      return true;
    }
    this.steer(w, p, target, dt);
    const speed = podScale(w.top) * Math.min(SEEKER_SPEED, 28 + p.age * 36);
    p.x += Math.sin(p.yaw) * speed * dt;
    p.z += Math.cos(p.yaw) * speed * dt;
    const victim = this.touched(w, p, HIT_R - 0.2);
    if (victim) {
      this.hit(w, p, victim, p.x, p.z);
      return true;
    }
    if (this.offRoad(w, p)) {
      this.boom(w, p);
      return true;
    }
    return false;
  }

  // Turns a seeker towards its target when close, and along the road otherwise so it follows the bends.
  private steer(w: PodWorld, p: Pod, target: Racer, dt: number): void {
    const tp = posOf(w, target);
    const dx = tp.x - p.x;
    const dz = tp.z - p.z;
    const ahead = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
    let tx = p.x + dx;
    let tz = p.z + dz;
    if (Math.hypot(dx, dz) > 38 && ahead > 0) {
      w.track.nearest(p.x + dx, p.z + dz, target.hint, this.aim);
      w.track.nearest(p.x, p.z, p.hint, this.near);
      const road = w.track.at(this.near.s + 24, clamp(this.aim.lat, -this.near.hw * 0.7, this.near.hw * 0.7));
      tx = road.x;
      tz = road.z;
    }
    const want = Math.atan2(tx - p.x, tz - p.z);
    p.yaw += clamp(wrapAngle(want - p.yaw), -SEEKER_TURN * dt, SEEKER_TURN * dt);
  }

  private mine(w: PodWorld, p: Pod): boolean {
    if (p.age > MINE_LIFE_S) return true;
    if (p.age < MINE_ARM_S) return false;
    const trigger = this.touched(w, p, MINE_TRIGGER_R, false);
    if (!trigger) return false;
    for (const r of w.racers) {
      if (r.finishMs >= 0 || this.immune.has(r.slot)) continue;
      const at = posOf(w, r);
      if (Math.hypot(at.x - p.x, at.z - p.z) < MINE_BLAST_R) this.hit(w, p, r, at.x, at.z);
    }
    this.boom(w, p);
    return true;
  }

  private quake(w: PodWorld, p: Pod): boolean {
    const owner = w.racers.find((r) => r.slot === p.owner);
    if (owner) {
      const at = posOf(w, owner);
      p.x = at.x;
      p.z = at.z;
    }
    if (p.age >= QUAKE_LIFE_S) return true;
    const reach = Math.min(QUAKE_REACH, Math.max(0, p.age - QUAKE_WINDUP_S) * QUAKE_SPEED);
    if (reach <= 0) return false;
    for (const r of w.racers) {
      if (r.slot === p.owner || r.finishMs >= 0) continue;
      const at = posOf(w, r);
      if (Math.hypot(at.x - p.x, at.z - p.z) > reach) continue;
      if (!this.immune.has(r.slot)) this.hit(w, p, r, at.x, at.z);
    }
    return false;
  }
}

// Whether a bot or an absent player's kart should use what it holds now.
export function botWants(w: PodWorld, field: PodField, r: Racer): boolean {
  const rivals = w.racers.filter((o) => o !== r && o.finishMs < 0);
  const dist = (o: Racer): number => Math.hypot(o.k.x - r.k.x, o.k.z - r.k.z);
  const age = r.itemAge;
  const sin = Math.sin(r.k.yaw);
  const cos = Math.cos(r.k.yaw);
  switch (r.item) {
    case ITEM_BOOST:
    case ITEM_COMET:
      return Math.abs(w.track.curv[w.track.index(r.lastS + 20)]) <= 0.012 || age >= (r.item === ITEM_COMET ? 8 : 6);
    case ITEM_SHIELD:
      return threatFor(field.recs(), r.slot, r.k.x, r.k.z) !== null || age >= 14;
    case ITEM_SLICK:
    case ITEM_MINE:
      return rivals.some((o) => dist(o) < 26 && o.prog < r.prog) || age >= 12;
    case ITEM_FLARE: {
      const lined = rivals.some((o) => {
        const dx = o.k.x - r.k.x;
        const dz = o.k.z - r.k.z;
        const along = dx * sin + dz * cos;
        return along > 6 && along < 62 && Math.abs(dx * cos - dz * sin) < 3.2;
      });
      return lined || age >= 20;
    }
    case ITEM_SEEKER:
      return rivals.some((o) => o.prog > r.prog && dist(o) < 130) || age >= 18;
    case ITEM_QUAKE:
      return rivals.some((o) => dist(o) < 16) || (age >= 16 && rivals.some((o) => dist(o) < 24)) || age >= 26;
    default:
      return true;
  }
}
