import { inward } from './arena.ts';
import * as C from './consts.ts';
import { holdsItem } from './items.ts';
import { MODE_HILL } from './rules.ts';
import type { Boat, Input, Sim } from './sim.ts';
import { clamp, mulberry32 } from '../../../../web-shared/src/util.ts';

export interface BotMind {
  skill: number;
  clock: number;
  mx: number;
  my: number;
  dash: boolean;
  use: boolean;
  hop: boolean;
  still: number;
  rng: () => number;
}

export function newMind(seed: number, skill: number): BotMind {
  return { skill: clamp(skill, 0, 1), clock: 0, mx: 0, my: 0, dash: false, use: false, hop: false, still: 0, rng: mulberry32(seed) };
}

const norm = (x: number, y: number): [number, number] => {
  const l = Math.hypot(x, y);
  return l < 1e-6 ? [0, 0] : [x / l, y / l];
};

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

function isFoe(sim: Sim, me: Boat, o: Boat | null): o is Boat {
  if (!o?.alive || o === me) return false;
  const t = sim.team[me.slot];
  return t < 0 || sim.team[o.slot] !== t;
}

function pickTarget(sim: Sim, me: Boat): Boat | null {
  let best: Boat | null = null;
  let bestScore = Infinity;
  for (const o of sim.boats) {
    if (!isFoe(sim, me, o)) continue;
    const edgeBonus = Math.max(0, 6 - sim.inside(o.x, o.y)) * 0.8;
    const score = dist(o, me) - edgeBonus;
    if (score < bestScore) { bestScore = score; best = o; }
  }
  return best;
}

function nearestPickup(sim: Sim, me: Boat): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bd = 16;
  for (const k of sim.pickups) {
    if (holdsItem(k.kind) && me.item !== 0) continue;
    const d = Math.hypot(k.x - me.x, k.y - me.y);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

// How fast the nearest foe is closing in on this boat, and from how far.
function threat(sim: Sim, me: Boat): { speed: number; d: number } {
  let worst = { speed: 0, d: 99 };
  for (const o of sim.boats) {
    if (!isFoe(sim, me, o) || o.z > C.HOP_PASS) continue;
    const d = dist(o, me);
    if (d > 7) continue;
    const [nx, ny] = norm(me.x - o.x, me.y - o.y);
    const speed = o.vx * nx + o.vy * ny - (me.vx * nx + me.vy * ny);
    if (speed > worst.speed) worst = { speed, d };
  }
  return worst;
}

// While the opening calm lasts a bot floats where it is and only keeps off the edge.
function idleAbout(sim: Sim, me: Boat, mind: BotMind): void {
  mind.dash = false;
  mind.use = false;
  mind.hop = false;
  mind.mx = 0;
  mind.my = 0;
  if (sim.inside(me.x, me.y) < 3) steerHome(sim, me, mind);
  mind.dash = false;
}

function steerHome(sim: Sim, me: Boat, mind: BotMind): void {
  const [nx, ny] = inward(sim.arena, me.x, me.y, sim.t, sim.ring);
  mind.mx = nx;
  mind.my = ny;
  const s = sim.inside(me.x, me.y);
  mind.dash = s < 1.8 && me.dashCd <= 0 && me.z === 0 && mind.rng() < 0.5 + mind.skill * 0.5;
}

// Heads for the raft when no rival is on it; with a rival there, returns false so the bot goes and shoves.
function chaseHill(sim: Sim, me: Boat, mind: BotMind, hill: [number, number]): boolean {
  const rival = sim.boats.some((o) => isFoe(sim, me, o) && Math.hypot(o.x - hill[0], o.y - hill[1]) < C.HILL_R + 1);
  if (rival) return false;
  const away = Math.hypot(me.x - hill[0], me.y - hill[1]);
  const [nx, ny] = norm(hill[0] - me.x, hill[1] - me.y);
  const ease = Math.min(1, away / 2.5);
  mind.mx = nx * ease;
  mind.my = ny * ease;
  return true;
}

const radial = (o: { x: number; y: number }): number => Math.hypot(o.x, o.y);

function useItems(sim: Sim, me: Boat, mind: BotMind, foe: Boat | null, foeDist: number, hit: { speed: number; d: number }): void {
  const sharp = mind.rng() < 0.55 + mind.skill * 0.4;
  if (me.item === C.PICK_PAD) {
    mind.use = !!foe && foeDist < 6.5 && radial(foe) > radial(me) && sharp;
  } else if (me.item === C.PICK_BLAST) {
    const near = sim.boats.filter((o) => isFoe(sim, me, o) && dist(o, me) < 6).length;
    const rim = !!foe && foeDist < 6.5 && radial(foe) > radial(me) && radial(foe) > sim.ring * 0.45;
    mind.use = (near >= 2 || rim) && sharp;
  } else if (me.item === C.PICK_ANCHOR) {
    mind.use = hit.speed > 7 && hit.d < 6.5 && sharp;
  }
}

// A pogo boat lands on a rival within reach, which shoves much harder than a plain hop.
function pogoHop(me: Boat, mind: BotMind, foe: Boat | null, foeDist: number): void {
  if (me.pogo <= 0 || !foe || me.hopCd > 0 || me.z > 0 || foe.z > 0) return;
  if (foeDist < C.LAND_R + 0.4 && foeDist > 1.2 && mind.rng() < 0.4 + mind.skill * 0.5) mind.hop = true;
}

// Bends the heading round any rock close ahead, so a bot slides past it instead of pushing into it.
function avoidRocks(sim: Sim, me: Boat, mind: BotMind): void {
  const len = Math.hypot(mind.mx, mind.my);
  if (len < 0.1) return;
  for (const r of sim.arena.rocks) {
    const dx = r.x - me.x;
    const dy = r.y - me.y;
    const d = Math.hypot(dx, dy);
    const reach = r.r + C.BOAT_R + 2.6;
    if (d > reach || d < 1e-3) continue;
    const ahead = (dx * mind.mx + dy * mind.my) / (d * len);
    if (ahead < 0.25) continue;
    const side = dx * mind.my - dy * mind.mx > 0 ? -1 : 1;
    const bend = (1 - d / reach) * 1.6 * ahead;
    mind.mx += (-dy / d) * side * -bend;
    mind.my += (dx / d) * side * -bend;
  }
  const [nx, ny] = norm(mind.mx, mind.my);
  mind.mx = nx;
  mind.my = ny;
}

// A bot held against something for a second turns aside, so it is never parked.
function unstick(me: Boat, mind: BotMind, dt: number): void {
  const slow = Math.hypot(me.vx, me.vy) < 1 && Math.hypot(mind.mx, mind.my) > 0.3;
  mind.still = slow ? mind.still + dt : 0;
  if (mind.still < 0.9) return;
  mind.still = 0;
  const side = mind.rng() < 0.5 ? -1 : 1;
  [mind.mx, mind.my] = norm(-mind.my * side, mind.mx * side);
}

// Decides a heading a few times a second; the output holds between decisions so a bot moves like a person, not a jitter.
function decide(sim: Sim, me: Boat, mind: BotMind, dt: number): void {
  aim(sim, me, mind);
  avoidRocks(sim, me, mind);
  unstick(me, mind, dt);
}

function aim(sim: Sim, me: Boat, mind: BotMind): void {
  mind.dash = false;
  mind.use = false;
  mind.hop = false;
  const hit = threat(sim, me);
  if (hit.speed > 9 && hit.d < 5.2 && me.hopCd <= 0 && me.z === 0 && mind.rng() < 0.2 + mind.skill * 0.7) mind.hop = true;
  const margin = 3.4 + (1 - mind.skill) * 0.9 + (me.turbo > 0 ? 1.6 : 0);
  if (sim.inside(me.x, me.y) < margin) {
    steerHome(sim, me, mind);
    return;
  }
  const foe = pickTarget(sim, me);
  const foeDist = foe ? dist(foe, me) : Infinity;
  useItems(sim, me, mind, foe, foeDist, hit);
  pogoHop(me, mind, foe, foeDist);
  const hill = sim.hillPos();
  if (hill && chaseHill(sim, me, mind, hill)) return;
  const pick = nearestPickup(sim, me);
  if (pick && foeDist > 8) {
    [mind.mx, mind.my] = norm(pick.x - me.x, pick.y - me.y);
    return;
  }
  if (!foe) {
    [mind.mx, mind.my] = norm(-me.x, -me.y);
    return;
  }
  attack(sim, me, mind, foe, foeDist);
}

function attack(sim: Sim, me: Boat, mind: BotMind, foe: Boat, foeDist: number): void {
  const lead = 0.12 + mind.skill * 0.18;
  const tx = foe.x + foe.vx * lead;
  const ty = foe.y + foe.vy * lead;
  const [ox, oy] = inward(sim.arena, foe.x, foe.y, sim.t, sim.ring);
  const behind = (me.x - foe.x) * -ox + (me.y - foe.y) * -oy;
  let gx = tx;
  let gy = ty;
  if (behind > -0.6 && foeDist > 3.4) {
    gx = foe.x + ox * 3;
    gy = foe.y + oy * 3;
  }
  const [dx, dy] = norm(gx - me.x, gy - me.y);
  const jitter = (mind.rng() - 0.5) * (1 - mind.skill) * 1.5;
  mind.mx = dx * Math.cos(jitter) - dy * Math.sin(jitter);
  mind.my = dx * Math.sin(jitter) + dy * Math.cos(jitter);
  const [fx, fy] = norm(foe.x - me.x, foe.y - me.y);
  const speed = Math.hypot(me.vx, me.vy);
  const facing = speed > 0.5 ? (me.vx * fx + me.vy * fy) / speed : 0;
  const lined = behind < -0.4 || foeDist < 3.2;
  if (foeDist < 6.2 && lined && me.dashCd <= 0 && facing > 0.35 && mind.rng() < 0.08 + mind.skill * 0.85) mind.dash = true;
  if (foeDist < 2.9 && me.hopCd <= 0 && foe.z === 0 && !mind.dash && mind.rng() < 0.05 + mind.skill * 0.18) mind.hop = true;
}

export function thinkBot(sim: Sim, me: Boat, mind: BotMind, dt: number): Input {
  mind.clock -= dt;
  let dash = false;
  let use = false;
  let hop = false;
  if (mind.clock <= 0) {
    const gap = (sim.mode === MODE_HILL ? 0.26 : 0.3) - mind.skill * 0.22 + mind.rng() * 0.05;
    mind.clock = gap;
    if (sim.t < sim.calm) idleAbout(sim, me, mind);
    else decide(sim, me, mind, gap);
    dash = mind.dash;
    use = mind.use;
    hop = mind.hop;
  }
  return { mx: mind.mx, my: mind.my, dash, use, hop };
}
