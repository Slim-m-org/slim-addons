import { VERGE } from '../kart.ts';
import type { Near, Track } from '../track.ts';

export interface Surface { y: number; yaw: number; pitch: number }

// The terrain is carved below the road, so anything lying on the road is placed from the road itself.
export function surfaceAt(track: Track | null, terrainY: (x: number, z: number) => number, x: number, z: number, out: Surface, near: Near): Surface {
  out.yaw = 0;
  out.pitch = 0;
  if (!track) {
    out.y = terrainY(x, z);
    return out;
  }
  track.nearest(x, z, 0, near);
  if (Math.abs(near.lat) > near.hw + VERGE) {
    out.y = terrainY(x, z);
    return out;
  }
  const hi = (near.i + 1) % track.n;
  out.y = near.y;
  out.yaw = Math.atan2(near.tx, near.tz);
  out.pitch = -Math.atan((track.py[hi] - track.py[near.i]) / track.step);
  return out;
}
