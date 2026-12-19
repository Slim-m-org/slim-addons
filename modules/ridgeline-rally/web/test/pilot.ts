import { groundAt, newGround } from '../src/ground.ts';
import { forwardSpeed, newKart, stepKart, speedOf, type Controls, type Kart } from '../src/kart.ts';
import { loopDelta, type Near, type Track } from '../src/track.ts';
import { wrapAngle } from '../src/util.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface Lap { seconds: number; walls: number; offroadS: number; cornerS: number; driftS: number; turbos: number; starts: number; maxSlipFrac: number; finished: boolean }

// A deliberately plain driver: full gas, aim at the road ahead, hold the drift button whenever the bend ahead is tighter than `radius`.
export function flyLap(track: Track, drift: boolean, opts: { radius?: number; look?: number; gain?: number } = {}): Lap {
  const radius = opts.radius ?? 55;
  const g = newGround();
  const near = {} as Near;
  const at = track.at(0, 0);
  const k: Kart = newKart(at.x, at.z, at.yaw, at.y);
  const out: Lap = { seconds: 0, walls: 0, offroadS: 0, cornerS: 0, driftS: 0, turbos: 0, starts: 0, maxSlipFrac: 0, finished: false };
  const c: Controls = { throttle: 1, steer: 0, drift: false };
  let hint = 0;
  track.nearest(k.x, k.z, 0, near);
  let prog = 0;
  let last = near.s;
  const dt = 1 / 60;
  for (let t = 0; t < 240 * 60; t++) {
    track.nearest(k.x, k.z, hint, near);
    hint = near.i;
    const sp = speedOf(k);
    const look = (opts.look ?? 8) + sp * 0.35;
    const tgt = track.at(near.s + look, 0);
    const err = wrapAngle(Math.atan2(tgt.x - k.x, tgt.z - k.z) - k.yaw);
    const ahead = Math.abs(track.curv[track.index(near.s + 6 + sp * 0.5)]);
    const bend = ahead > 1 / radius;
    c.steer = clamp(-err * (opts.gain ?? 2.2), -1, 1);
    c.drift = drift && bend;
    groundAt(track, k.x, k.z, hint, k.yaw, g, near);
    const ev = stepKart(k, c, dt, g);
    if (ev.wall > 3 && process.env.TRACE) console.log('wall', (t * dt).toFixed(1), 's=', near.s.toFixed(0), 'vn', ev.wall.toFixed(1), 'sp', sp.toFixed(1), 'drift', k.drift, 'lat', near.lat.toFixed(1), 'hw', near.hw.toFixed(1));
    out.walls += ev.wall > 3 ? 1 : 0;
    out.turbos += ev.turbo > 0 ? 1 : 0;
    out.starts += ev.driftStarted ? 1 : 0;
    if (k.offroad) out.offroadS += dt;
    if (k.offroad && process.env.TRACE) console.log('off', (t * dt).toFixed(1), 's=', near.s.toFixed(0), 'sp', sp.toFixed(1), 'drift', k.drift, 'lat', near.lat.toFixed(1), 'hw', near.hw.toFixed(1), 'err', err.toFixed(2), 'steer', c.steer.toFixed(2));
    if (bend) { out.cornerS += dt; if (k.drift !== 0) out.driftS += dt; }
    prog += loopDelta(last, near.s, track.length);
    last = near.s;
    out.seconds = t * dt;
    if (prog >= track.length) { out.finished = true; break; }
    void forwardSpeed;
  }
  return out;
}
