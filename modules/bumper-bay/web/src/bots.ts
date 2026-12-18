import * as C from './consts.ts';
import type { Boat, Input, Sim } from './sim.ts';
import { clamp, mulberry32 } from './util.ts';

export interface BotMind {
  skill: number;
  clock: number;
  mx: number;
  my: number;
  dash: boolean;
  use: boolean;
  rng: () => number;
}

export function newMind(seed: number, skill: number): BotMind {
  return { skill: clamp(skill, 0, 1), clock: 0, mx: 0, my: 0, dash: false, use: false, rng: mulberry32(seed) };
}

const norm = (x: number, y: number): [number, number] => {
  const l = Math.hypot(x, y);
  return l < 1e-6 ? [0, 0] : [x / l, y / l];
};

function pickTarget(sim: Sim, me: Boat): Boat | null {
  let best: Boat | null = null;
  let bestScore = Infinity;
  for (const o of sim.boats) {
    if (!o?.alive || o === me) continue;
    const near = Math.hypot(o.x - me.x, o.y - me.y);
    const edgeBonus = Math.max(0, Math.hypot(o.x, o.y) - sim.ring * 0.45) * 0.7;
    const score = near - edgeBonus;
    if (score < bestScore) { bestScore = score; best = o; }
  }
  return best;
}

function nearestPickup(sim: Sim, me: Boat): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bd = 14;
  for (const k of sim.pickups) {
    if (k.kind === C.PICK_PAD && me.item !== 0) continue;
    const d = Math.hypot(k.x - me.x, k.y - me.y);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

// Decides a heading a few times a second; the output holds between decisions so a bot moves like a person, not a jitter.
function decide(sim: Sim, me: Boat, mind: BotMind): void {
  const ring = sim.ring;
  const d = Math.hypot(me.x, me.y);
  mind.dash = false;
  mind.use = false;
  const margin = 2.8 + (1 - mind.skill) * 0.8;
  if (d > ring - margin) {
    const [cx, cy] = norm(-me.x, -me.y);
    mind.mx = cx;
    mind.my = cy;
    mind.dash = d > ring - 1.3 && me.dashCd <= 0 && mind.rng() < 0.5 + mind.skill * 0.5;
    return;
  }
  const foe = pickTarget(sim, me);
  const pick = nearestPickup(sim, me);
  const foeDist = foe ? Math.hypot(foe.x - me.x, foe.y - me.y) : Infinity;
  if (pick && foeDist > 6) {
    [mind.mx, mind.my] = norm(pick.x - me.x, pick.y - me.y);
    return;
  }
  if (!foe) {
    [mind.mx, mind.my] = norm(-me.x, -me.y);
    return;
  }
  const lead = 0.12 + mind.skill * 0.18;
  const tx = foe.x + foe.vx * lead;
  const ty = foe.y + foe.vy * lead;
  const [ox, oy] = norm(foe.x, foe.y);
  const behind = (me.x - foe.x) * ox + (me.y - foe.y) * oy;
  let gx = tx;
  let gy = ty;
  if (behind > -0.6 && foeDist > 2.4) {
    gx = foe.x - ox * 2.2;
    gy = foe.y - oy * 2.2;
  }
  const [dx, dy] = norm(gx - me.x, gy - me.y);
  const jitter = (mind.rng() - 0.5) * (1 - mind.skill) * 1.5;
  mind.mx = dx * Math.cos(jitter) - dy * Math.sin(jitter);
  mind.my = dx * Math.sin(jitter) + dy * Math.cos(jitter);
  const [fx, fy] = norm(foe.x - me.x, foe.y - me.y);
  const speed = Math.hypot(me.vx, me.vy);
  const facing = speed > 0.5 ? (me.vx * fx + me.vy * fy) / speed : 0;
  const lined = behind < -0.4 || foeDist < 2.2;
  if (foeDist < 4.6 && lined && me.dashCd <= 0 && facing > 0.35 && mind.rng() < 0.08 + mind.skill * 0.85) mind.dash = true;
  const foeOut = Math.hypot(foe.x, foe.y) > d;
  if (me.item === C.PICK_PAD && foeDist < 5 && foeOut && mind.rng() < 0.5) mind.use = true;
}

export function thinkBot(sim: Sim, me: Boat, mind: BotMind, dt: number): Input {
  mind.clock -= dt;
  let dash = false;
  let use = false;
  if (mind.clock <= 0) {
    mind.clock = 0.3 - mind.skill * 0.22 + mind.rng() * 0.05;
    decide(sim, me, mind);
    dash = mind.dash;
    use = mind.use;
  }
  return { mx: mind.mx, my: mind.my, dash, use };
}
