import { lineOfSight, raycastWorld } from '../combat.ts';
import { chillOf, dist2, faceTo, setState, walkTo, type Foe, type FoeCtx, type Target } from './foeai.ts';
import { CAST_CALL, CAST_LANE, CAST_RUSH, CAST_SLAM, CAST_WAIL, KIND_BOSS, KIND_SKITTER, KIND_WAILER, ST_CAST, ST_CHARGE, ST_STRIKE } from './foes.ts';
import { stepToYaw, yawToStep } from './pack.ts';

// The attacks that warn first: a Sleetcaster's lane and Old Winter's slam and call. Each shows its danger for most of a second before it lands.

export const LANE_LEN = 18;
export const LANE_HALF = 0.75;
export const SLAM_RADIUS = 4.2;
export const CAST_SECS = [1.2, 1.4, 1.6, 1.0, 1.3];
// How far into the warning a foe still follows its target, as a share of it.
export const AIM_FOLLOW = 0.6;
const CALLED = 3;
export const WAILED = 2;

const nearest = (f: Foe, c: FoeCtx): { t: Target; d: number } | null => {
  let best: { t: Target; d: number } | null = null;
  for (const t of c.targets) {
    const d = dist2(f.body.x, f.body.z, t.x, t.z);
    if (!best || d < best.d) best = { t, d };
  }
  return best;
};

export function begin(f: Foe, cast: number, slot: number): void {
  f.cast = cast;
  f.target = slot;
  f.locked = false;
  setState(f, ST_CAST);
}

// How far a lane from this spot reaches before a wall stops it.
export function laneReach(c: FoeCtx, x: number, y: number, z: number, yaw: number): number {
  const hit = raycastWorld(c.world, x, y + 1.2, z, -Math.sin(yaw), 0, -Math.cos(yaw), LANE_LEN);
  return hit ? hit.t : LANE_LEN;
}

// Called while a Sleetcaster is on its feet: true when it did something this step.
export function skirmish(f: Foe, dt: number, c: FoeCtx): boolean {
  const near = nearest(f, c);
  if (!near) return false;
  const b = f.body;
  const sees = lineOfSight(c.world, b.x, b.y + 1.2, b.z, near.t.x, near.t.y + 1, near.t.z);
  if (f.cd <= 0 && sees && near.d >= 4.5 && near.d <= LANE_LEN - 2) {
    begin(f, f.kind === KIND_WAILER ? CAST_WAIL : CAST_LANE, near.t.slot);
    return true;
  }
  if (near.d < 6.5 && sees) {
    const k = 5 / Math.max(0.1, near.d);
    walkTo(f, c, b.x + (b.x - near.t.x) * k, b.z + (b.z - near.t.z) * k, dt, f.speed * c.slow * chillOf(f));
    return true;
  }
  if (near.d > 12 || !sees) return false;
  faceTo(f, near.t.x, near.t.z, dt);
  return true;
}

// Old Winter: a slam when somebody is close, and otherwise a call for help.
export function bossBrain(f: Foe, c: FoeCtx): boolean {
  const near = nearest(f, c);
  if (!near || f.cd > 0) return false;
  const clear = lineOfSight(c.world, f.body.x, f.body.y + 1, f.body.z, near.t.x, near.t.y + 1, near.t.z);
  if (near.d <= SLAM_RADIUS + 1.8) begin(f, CAST_SLAM, near.t.slot);
  else if (c.stage(f) >= 2 && clear && near.d >= 6 && near.d <= 16 && c.rnd() < 0.6) begin(f, CAST_RUSH, near.t.slot);
  else if (c.room() >= CALLED && f.calls < 99) begin(f, CAST_CALL, near.t.slot);
  else return false;
  return true;
}

export function stepCast(f: Foe, dt: number, c: FoeCtx): void {
  const total = CAST_SECS[f.cast] ?? 1.2;
  const t = c.targets.find((x) => x.slot === f.target) ?? nearest(f, c)?.t;
  if (f.t < total * AIM_FOLLOW) {
    if (t) faceTo(f, t.x, t.z, dt);
  } else if (!f.locked) {
    f.yaw = stepToYaw(yawToStep(f.yaw));
    f.locked = true;
  }
  if (f.t < total) return;
  const rush = f.cast === CAST_RUSH;
  land(f, c);
  f.cd = f.kind === KIND_BOSS ? (c.stage(f) >= 3 ? 3.5 : c.stage(f) === 2 ? 5 : 6.5) : f.kind === KIND_WAILER ? 8 + c.rnd() * 2 : rush ? 6 + c.rnd() * 2 : 3 + c.rnd() * 1.5;
  if (rush) {
    f.vx = -Math.sin(f.yaw);
    f.vz = -Math.cos(f.yaw);
    f.aux = 0;
    setState(f, ST_CHARGE);
  } else setState(f, ST_STRIKE);
}

function land(f: Foe, c: FoeCtx): void {
  const b = f.body;
  if (f.cast === CAST_LANE) {
    const reach = laneReach(c, b.x, b.y, b.z, f.yaw);
    const fx = -Math.sin(f.yaw);
    const fz = -Math.cos(f.yaw);
    for (const t of c.targets) {
      const rx = t.x - b.x;
      const rz = t.z - b.z;
      const along = rx * fx + rz * fz;
      if (along > 0 && along < reach + LANE_HALF && Math.abs(rx * fz - rz * fx) < LANE_HALF && Math.abs(t.y - b.y) < 1.6) c.strike(f, t, 1);
    }
  } else if (f.cast === CAST_SLAM) {
    for (const t of c.targets) if (dist2(b.x, b.z, t.x, t.z) < SLAM_RADIUS && Math.abs(t.y - b.y) < 1.8) c.strike(f, t, 1.25);
  } else if (f.cast === CAST_CALL) {
    f.calls++;
    c.summon(f, KIND_SKITTER, CALLED);
  } else if (f.cast === CAST_WAIL) c.summon(f, KIND_SKITTER, WAILED);
}
