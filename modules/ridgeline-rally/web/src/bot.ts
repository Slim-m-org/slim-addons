import type { Controls, Kart } from './kart.ts';
import { TOP_SPEED, forwardSpeed, speedOf } from './kart.ts';
import type { Near, Track } from './track.ts';
import { wrapAngle } from './util.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface BotCfg {
  // Share of the top speed this driver aims for.
  skill: number;
  // Preferred offset from the centre line, in metres.
  lane: number;
}

export interface BotMem {
  hint: number;
  stuckT: number;
  reverseT: number;
  drifting: boolean;
}

export const newBotMem = (hint = 0): BotMem => ({ hint, stuckT: 0, reverseT: 0, drifting: false });

export const SKILL = [0.84, 0.92, 0.99];

const LATERAL_G = 34;

// A driver for bots and for a player's kart once the race is over: follows the road, brakes for bends, drifts the sharp ones.
export function botDrive(k: Kart, track: Track, mem: BotMem, cfg: BotCfg, dt: number, near: Near, out: Controls): Controls {
  track.nearest(k.x, k.z, mem.hint, near);
  mem.hint = near.i;
  const speed = speedOf(k);
  const vf = forwardSpeed(k);
  const lookM = 9 + speed * 0.5;
  const ahead = near.s + lookM;
  const curvAt = track.curv[track.index(ahead)];
  const inside = Math.sign(curvAt) * Math.min(1, Math.abs(curvAt) * 45);
  const maxLane = Math.max(0, near.hw - 3.5);
  const offRoad = Math.abs(near.lat) > near.hw - 0.5;
  const lane = clamp(cfg.lane * (1 - Math.abs(inside)) + inside * maxLane, -maxLane, maxLane);
  const target = track.at(ahead, offRoad ? 0 : lane);
  const err = wrapAngle(Math.atan2(target.x - k.x, target.z - k.z) - k.yaw);

  // Corner speed from the sharpest bend in the next stretch.
  let worst = 0;
  for (let d = 8; d <= 12 + speed * 1.1; d += 6) worst = Math.max(worst, Math.abs(track.curv[track.index(near.s + d)]));
  const corner = worst > 0.002 ? Math.sqrt((LATERAL_G * cfg.skill) / worst) : TOP_SPEED * 2;
  const want = clamp(Math.min(corner, TOP_SPEED * cfg.skill), 11, TOP_SPEED * cfg.skill);

  out.steer = clamp(-err * 2.2, -1, 1);
  out.throttle = vf > want + 6 ? -0.8 : vf > want + 1.5 ? 0 : 1;
  if (offRoad && vf > 16) out.throttle = Math.min(out.throttle, 0.2);

  const sharp = worst > 0.028 && cfg.skill > 0.9;
  if (!mem.drifting && sharp && Math.abs(err) > 0.22 && vf > 18 && !offRoad) mem.drifting = true;
  else if (mem.drifting && (Math.abs(curvAt) < 0.01 || vf < 11 || Math.abs(err) < 0.05)) mem.drifting = false;
  out.drift = mem.drifting;

  // Stuck against a wall: back out for a moment.
  if (mem.reverseT > 0) {
    mem.reverseT -= dt;
    out.throttle = -1;
    out.steer = -out.steer;
    out.drift = false;
    return out;
  }
  mem.stuckT = speed < 2 ? mem.stuckT + dt : 0;
  if (mem.stuckT > 1.4) {
    mem.stuckT = 0;
    mem.reverseT = 0.9;
  }
  return out;
}
