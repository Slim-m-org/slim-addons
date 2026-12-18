import type { Ground } from './kart.ts';
import type { Near, Track } from './track.ts';

const NEAR = {} as Near;

// The road under a point, for the kart physics. `hint` is the sample the kart was last near.
export function groundAt(track: Track, x: number, z: number, hint: number, yaw: number, out: Ground, near: Near = NEAR): Near {
  track.nearest(x, z, hint, near);
  const hi = (near.i + 1) % track.n;
  const along = (track.py[hi] - track.py[near.i]) / track.step;
  out.lat = near.lat;
  out.hw = near.hw;
  out.nx = near.nx;
  out.nz = near.nz;
  out.y = near.y;
  out.slope = along * (near.tx * Math.sin(yaw) + near.tz * Math.cos(yaw));
  return near;
}

export const newGround = (): Ground => ({ lat: 0, hw: 8, nx: 1, nz: 0, y: 0, slope: 0 });
