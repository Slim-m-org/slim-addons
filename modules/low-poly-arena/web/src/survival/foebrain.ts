import { lineOfSight } from '../combat.ts';
import { newBody, stepBody } from '../physics.ts';
import { begin } from './casting.ts';
import { REACH_UP, chillOf, dist2, setState, walkTo, type Foe, type FoeCtx } from './foeai.ts';
import { CAST_RUSH, KIND_BRUTE, ST_CHASE, ST_DROP, ST_SCALE, ST_STRIKE, ST_STUN, ST_WALK } from './foes.ts';
import { ROOF_Y, VENTS } from './layout.ts';

// What only some foes do: a Rimecrawler's way in over the roof, and the rush of a Cairnback that does not stop for a wall.

export const SCALE_SECS = 1.8;
export const ROOF_SECS = 1.0;
export const FALL_SECS = 0.5;
export const STUN_SECS = 2.4;
export const RUSH_SECS = 1.5;
const RUSH_HIT = 1.25;

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

// True while a Rimecrawler is on its way in; once it is down it behaves like anything else.
export function stepCrawler(f: Foe, dt: number, c: FoeCtx): boolean {
  const vent = VENTS[f.vent];
  if (!vent) return false;
  const b = f.body;
  if (f.state === ST_WALK) {
    const left = walkTo(f, c, vent.base[0], vent.base[1], dt, f.speed * c.slow * c.cry * chillOf(f));
    if (left < 0.5) {
      f.from = [b.x, b.z];
      setState(f, ST_SCALE);
    }
    return true;
  }
  if (f.state === ST_SCALE) {
    const k = Math.min(1, f.t / SCALE_SECS);
    b.x = lerp(f.from[0], vent.edge[0], k);
    b.z = lerp(f.from[1], vent.edge[1], k);
    b.y = ROOF_Y * k;
    f.yaw = Math.atan2(-(vent.edge[0] - f.from[0]), -(vent.edge[1] - f.from[1]));
    f.phase = (f.phase + dt * 7) % (Math.PI * 2);
    if (k >= 1) setState(f, ST_DROP);
    return true;
  }
  if (f.state !== ST_DROP) return false;
  if (f.t < ROOF_SECS) {
    const k = f.t / ROOF_SECS;
    b.x = lerp(vent.edge[0], vent.hatch[0], k);
    b.z = lerp(vent.edge[1], vent.hatch[1], k);
    b.y = ROOF_Y;
    f.yaw = Math.atan2(-(vent.hatch[0] - vent.edge[0]), -(vent.hatch[1] - vent.edge[1]));
    f.phase = (f.phase + dt * 9) % (Math.PI * 2);
    return true;
  }
  const k = Math.min(1, (f.t - ROOF_SECS) / FALL_SECS);
  b.x = vent.hatch[0];
  b.z = vent.hatch[1];
  b.y = ROOF_Y * (1 - k * k);
  if (k < 1) return true;
  Object.assign(b, newBody(vent.hatch[0], 0, vent.hatch[1]));
  for (const t of c.targets) if (dist2(b.x, b.z, t.x, t.z) < 1.7 && Math.abs(t.y - b.y) < REACH_UP) c.hurtAt(f, t, 0.7);
  f.path = [];
  setState(f, ST_CHASE);
  return true;
}

// A Cairnback lowers its head and runs at somebody it can see across the floor; Old Winter does the same once it is hurt, from its own brain.
export function brutish(f: Foe, c: FoeCtx): boolean {
  if (f.cd > 0 || f.kind !== KIND_BRUTE) return false;
  let best: { slot: number; d: number } | null = null;
  for (const t of c.targets) {
    const d = dist2(f.body.x, f.body.z, t.x, t.z);
    if (d >= 4.5 && d <= 13 && Math.abs(t.y - f.body.y) < 1.2 && (!best || d < best.d) && lineOfSight(c.world, f.body.x, f.body.y + 1, f.body.z, t.x, t.y + 1, t.z)) best = { slot: t.slot, d };
  }
  if (!best) return false;
  begin(f, CAST_RUSH, best.slot);
  return true;
}

export function stepCharge(f: Foe, dt: number, c: FoeCtx): void {
  const b = f.body;
  const x = b.x;
  const z = b.z;
  stepBody(c.world, b, { fwd: 1, side: 0, yaw: f.yaw, jump: false, sprint: true, crouch: false }, dt);
  f.aux += dt;
  for (const t of c.targets) {
    if (dist2(b.x, b.z, t.x, t.z) < RUSH_HIT && Math.abs(t.y - b.y) < REACH_UP) {
      c.hurtAt(f, t, 1.0);
      setState(f, ST_STRIKE);
      return;
    }
  }
  const stopped = dist2(x, z, b.x, b.z) < dt * 2;
  if (stopped && f.aux > 0.3) setState(f, ST_STUN);
  else if (f.aux >= RUSH_SECS) setState(f, ST_STRIKE);
}

// Having hit a wall at speed it stands dazed, and the furnace on its back is open to anybody who got round.
export function stepStun(f: Foe, dt: number): void {
  f.phase = (f.phase + dt) % (Math.PI * 2);
  if (f.t >= STUN_SECS) setState(f, ST_CHASE);
}
