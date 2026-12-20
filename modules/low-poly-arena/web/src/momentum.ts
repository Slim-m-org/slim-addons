import {
  AIR_ACROSS, AIR_AGAINST, AIR_ALONG, CHAIN_GAIN, CHAIN_WINDOW, GROUND_ACCEL, GROUND_BRAKE, MAX_SPEED, OVERSPEED_DECAY, SLIDE_DRAG, SLIDE_FRESH, SLIDE_SLOPE, SLIDE_SPEED, SPRINT, SPRINT_BUILD, SPRINT_FALL, WALK,
} from './consts.ts';

export interface Momentum {
  vx: number; vz: number;
  // 0 to 1: how far sprint has built, and the seconds since the feet last met the ground.
  sprintT: number;
  landT: number;
  // Seconds since the last slide ended.
  slideRest: number;
  // Left the ground fast, so landing into a slide chains.
  hopFast: boolean;
  chain: number;
  // Which way the last step was stopped by a wall on each axis, or 0.
  wallX: number;
  wallZ: number;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

// The top speed the keys ask for on foot, with sprint building over a moment instead of arriving at once.
export function buildSprint(b: Momentum, want: boolean, dt: number): number {
  b.sprintT = want ? Math.min(1, b.sprintT + dt / SPRINT_BUILD) : Math.max(0, b.sprintT - dt / SPRINT_FALL);
  return WALK + (SPRINT - WALK) * ease(b.sprintT);
}

// Takes the part of a push that runs into a wall out, and keeps the rest at full strength so a wall never feels sticky.
export function alongWall(b: Momentum, wx: number, wz: number): [number, number] {
  const ax = b.wallX * wx > 0 ? 0 : wx;
  const az = b.wallZ * wz > 0 ? 0 : wz;
  const full = Math.hypot(wx, wz);
  const rem = Math.hypot(ax, az);
  if (rem >= full - 1e-9 || rem < full * 0.35) return [ax, az];
  return [(ax / rem) * full, (az / rem) * full];
}

// On the ground the keys set the speed quickly, but speed you already carry past it is given up slowly.
export function groundMove(b: Momentum, wx: number, wz: number, top: number, dt: number): void {
  const wl = Math.hypot(wx, wz);
  const speed = Math.hypot(b.vx, b.vz);
  if (wl < 0.01) {
    const left = Math.max(0, speed - GROUND_BRAKE * dt);
    const k = speed > 1e-6 ? left / speed : 0;
    b.vx *= k;
    b.vz *= k;
    return;
  }
  const ux = wx / wl;
  const uz = wz / wl;
  const target = top * Math.min(1, wl);
  let along = b.vx * ux + b.vz * uz;
  let px = b.vx - along * ux;
  let pz = b.vz - along * uz;
  const perp = Math.hypot(px, pz);
  const turn = speed > top + 0.5 ? GROUND_ACCEL * 0.4 : GROUND_ACCEL;
  const left = Math.max(0, perp - turn * dt);
  const k = perp > 1e-6 ? left / perp : 0;
  px *= k;
  pz *= k;
  along = along < target ? Math.min(target, along + GROUND_ACCEL * dt) : Math.max(target, along - OVERSPEED_DECAY * dt);
  b.vx = ux * along + px;
  b.vz = uz * along + pz;
}

// In the air the keys bend the path: hard across it, gently along it, and only so fast against it, so a jump can be steered but not undone.
export function airMove(b: Momentum, wx: number, wz: number, dt: number): void {
  const wl = Math.hypot(wx, wz);
  const speed = Math.hypot(b.vx, b.vz);
  if (wl < 0.01) return;
  if (speed < 0.5) {
    b.vx += wx * AIR_ACROSS * dt;
    b.vz += wz * AIR_ACROSS * dt;
    const l = Math.hypot(b.vx, b.vz);
    const cap = SPRINT * wl * 0.9;
    if (l > cap) {
      b.vx *= cap / l;
      b.vz *= cap / l;
    }
    return;
  }
  const fx = b.vx / speed;
  const fz = b.vz / speed;
  const along = wx * fx + wz * fz;
  const sx = wx - along * fx;
  const sz = wz - along * fz;
  const push = along >= 0 ? AIR_ALONG : AIR_AGAINST;
  const cap = Math.max(speed, SPRINT * wl * 0.9);
  b.vx += (fx * along * push + sx * AIR_ACROSS) * dt;
  b.vz += (fz * along * push + sz * AIR_ACROSS) * dt;
  const now = Math.hypot(b.vx, b.vz);
  const limit = Math.min(cap, MAX_SPEED);
  if (now > limit) {
    b.vx *= limit / now;
    b.vz *= limit / now;
  }
}

// A slide loses speed to drag, takes on gravity down a slope and gives it up going up one, and can be steered a little.
export function slideMove(b: Momentum, wx: number, wz: number, slope: number, dt: number): void {
  const speed = Math.hypot(b.vx, b.vz);
  const pull = slopePull(slope);
  const next = Math.min(MAX_SPEED, Math.max(0, speed - (SLIDE_DRAG + pull) * dt));
  const ux = b.vx / Math.max(speed, 0.01) + wx * 1.1 * dt;
  const uz = b.vz / Math.max(speed, 0.01) + wz * 1.1 * dt;
  const l = Math.hypot(ux, uz) || 1;
  b.vx = (ux / l) * next;
  b.vz = (uz / l) * next;
}

// Positive slope is uphill ahead; the result is the deceleration it costs, negative when it gives speed.
function slopePull(slope: number): number {
  return Math.max(-12, Math.min(12, slope * 24 * SLIDE_SLOPE));
}

// A slide begun soon after landing from a fast jump starts faster than the last, up to the cap; any other slide starts fresh.
export function slideLaunch(b: Momentum, speedNow: number): number {
  const chained = b.hopFast && b.landT < CHAIN_WINDOW;
  b.chain = chained ? Math.min(b.chain + 1, 6) : 0;
  if (!chained) return Math.min(MAX_SPEED, Math.max(speedNow, SPRINT + (SLIDE_SPEED - SPRINT) * ease(Math.min(1, b.slideRest / SLIDE_FRESH))));
  const base = Math.max(speedNow, SLIDE_SPEED);
  const timing = 1 - 0.5 * (b.landT / CHAIN_WINDOW);
  const room = Math.max(0, 1 - (base - SLIDE_SPEED) / (MAX_SPEED - SLIDE_SPEED));
  return Math.min(MAX_SPEED, base + CHAIN_GAIN * timing * room);
}
