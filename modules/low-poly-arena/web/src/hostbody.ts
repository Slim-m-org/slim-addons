import { PLAYER_R } from './consts.ts';
import type { World } from './world.ts';

// A body resting flush against a wall rounds to a centimetre either side of it, so only a body well inside counts as in the wall.
const SKIN = 0.03;

export function insideWall(w: World, x: number, y: number, z: number, h: number): boolean {
  const r = PLAYER_R - SKIN;
  for (const b of w.query(x - r, z - r, x + r, z + r)) {
    if (b.x0 < x + r && b.x1 > x - r && b.z0 < z + r && b.z1 > z - r && b.y0 < y + h - 0.001 && b.y1 > y + 0.001) return true;
  }
  return false;
}
