import { MOVE_STEPS, SIM_DT } from '../src/consts.ts';
import { newBody, overlapping, stepBody, type Body, type MoveInput } from '../src/physics.ts';
import type { Ramp, World } from '../src/world.ts';

// `aligned` modes head along the flight and must reach the top; the others point off to a side and only must not stall on it.
export interface Mode { name: string; fwd: number; side: number; sprint: boolean; yawOff: number; aligned: boolean }

const D = Math.PI / 180;
export const MODES: Mode[] = [
  { name: 'walk', fwd: 1, side: 0, sprint: false, yawOff: 0, aligned: true },
  { name: 'sprint', fwd: 1, side: 0, sprint: true, yawOff: 0, aligned: true },
  { name: 'diag-left', fwd: 1, side: -1, sprint: true, yawOff: 0, aligned: false },
  { name: 'diag-right', fwd: 1, side: 1, sprint: true, yawOff: 0, aligned: false },
  { name: 'look-left-45', fwd: 1, side: 0, sprint: false, yawOff: 45 * D, aligned: false },
  { name: 'look-right-45', fwd: 1, side: 0, sprint: false, yawOff: -45 * D, aligned: false },
  { name: 'strafe-view-left', fwd: 0, side: 1, sprint: false, yawOff: 90 * D, aligned: true },
  { name: 'strafe-view-right', fwd: 0, side: -1, sprint: false, yawOff: -90 * D, aligned: true },
];

export interface Climb { ok: boolean; stalled: boolean; skipped: boolean; seconds: number; avgSpeed: number; maxRise: number; stuckAt: [number, number, number] }

// The unit vector from a flight's low end to its high end.
export function rampDir(r: Ramp): [number, number] {
  if (r.axis === 'z') return [0, r.hiAt === r.z0 ? -1 : 1];
  return [r.hiAt === r.x0 ? -1 : 1, 0];
}

export function rampEnds(r: Ramp): { lo: [number, number]; hi: [number, number]; len: number; width: number } {
  const [dx, dz] = rampDir(r);
  const len = r.axis === 'z' ? r.z1 - r.z0 : r.x1 - r.x0;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const width = r.axis === 'z' ? r.x1 - r.x0 : r.z1 - r.z0;
  return { lo: [cx - (dx * len) / 2, cz - (dz * len) / 2], hi: [cx + (dx * len) / 2, cz + (dz * len) / 2], len, width };
}

// Runs one flight from `lead` metres before its foot, `offset` metres off the middle, and reports how it went.
export function climbFlight(w: World, r: Ramp, mode: Mode, offset: number, lead: number, down = false, limit = 8): Climb {
  const e = rampEnds(r);
  const [dx, dz] = rampDir(r);
  const sgn = down ? -1 : 1;
  const start = down ? e.hi : e.lo;
  const side: [number, number] = [-dz, dx];
  const sx = start[0] - sgn * dx * lead + side[0] * offset;
  const sz = start[1] - sgn * dz * lead + side[1] * offset;
  const onFlight = lead < 0;
  const yaw0 = Math.atan2(-sgn * dx, -sgn * dz);
  const b = newBody(sx, onFlight ? r.yLo + ((r.yHi - r.yLo) * 0.4) / e.len + 0.3 : down ? r.yHi : r.yLo, sz);
  if (onFlight) b.onGround = false;
  const dt = SIM_DT / MOVE_STEPS;
  const goal = down ? r.yLo : r.yHi;
  // Footing under the start: let the body settle first.
  const inp: MoveInput = { fwd: 0, side: 0, yaw: yaw0, jump: false, sprint: false, crouch: false };
  for (let i = 0; i < 60; i++) stepBody(w, b, inp, dt);
  const skipped = (!onFlight && Math.abs(b.y - (down ? r.yHi : r.yLo)) > 0.3) || !b.onGround || overlapping(w, b.x, b.y + 0.01, b.z, 1.8) || (onFlight && b.y > r.yLo + ((r.yHi - r.yLo) * 0.4) / e.len + 0.5);
  const move: MoveInput = { fwd: mode.fwd, side: mode.side, yaw: yaw0 + mode.yawOff, jump: false, sprint: mode.sprint, crouch: false };
  let t = 0;
  let maxRise = 0;
  const x0 = b.x;
  const z0 = b.z;
  let last = b.y;
  let off = false;
  for (; t < limit; t += dt) {
    const was = b.onGround;
    stepBody(w, b, move, dt);
    if (was && b.onGround) maxRise = Math.max(maxRise, Math.abs(b.y - last));
    last = b.y;
    const done = down ? b.y <= goal + 0.13 : b.y >= goal - 0.13;
    if (done) break;
    const lat = Math.abs((b.x - e.lo[0]) * side[0] + (b.z - e.lo[1]) * side[1]);
    const along = (b.x - e.lo[0]) * dx + (b.z - e.lo[1]) * dz;
    if (!mode.aligned && (lat > e.width / 2 + 0.6 || along > e.len + 0.6 || along < -lead - 0.6)) {
      off = true;
      break;
    }
  }
  const top = down ? b.y <= goal + 0.13 : b.y >= goal - 0.13;
  const ok = top || off;
  const dist = Math.hypot(b.x - x0, b.z - z0);
  return { ok: ok && !skipped, stalled: !ok, skipped, seconds: t, avgSpeed: t > 0 ? dist / t : 0, maxRise, stuckAt: [b.x, b.y, b.z] };
}

export const OFFSETS = (width: number): number[] => [0, width * 0.3, -width * 0.3, width / 2 - 0.45, -(width / 2 - 0.45)];
export type { Body };
export { newBody };

export interface Blocked { ramp: number; at: [number, number]; by: string }

// Cells of a flight's walking surface where another solid sits in a body's way, so the flight is narrower than it looks.
export function flightBlockers(w: World, step = 0.3): Blocked[] {
  const out: Blocked[] = [];
  w.ramps.forEach((r, i) => {
    const e = rampEnds(r);
    const [dx, dz] = rampDir(r);
    const half = e.width / 2;
    for (let u = 0; u <= e.len; u += step) {
      for (let v = -half + 0.36; v <= half - 0.36 + 1e-6; v += step) {
        const x = e.lo[0] + dx * u - dz * v;
        const z = e.lo[1] + dz * u + dx * v;
        const y = r.yLo + ((r.yHi - r.yLo) * u) / e.len;
        for (const b of w.query(x - 0.36, z - 0.36, x + 0.36, z + 0.36)) {
          if (b.ramp) continue;
          if (b.x0 < x + 0.36 - 1e-6 && b.x1 > x - 0.36 + 1e-6 && b.z0 < z + 0.36 - 1e-6 && b.z1 > z - 0.36 + 1e-6 && b.y0 < y + 1.8 - 0.001 && b.y1 > y + 0.4) {
            out.push({ ramp: i, at: [x, z], by: `${b.x0},${b.x1},${b.z0},${b.z1},${b.y0},${b.y1}` });
            break;
          }
        }
      }
    }
  });
  return out;
}
