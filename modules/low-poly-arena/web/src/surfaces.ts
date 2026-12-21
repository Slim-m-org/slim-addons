import { defOf } from './mapkit/registry.ts';
import type { World } from './world.ts';

export { creekZ } from './creek.ts';

// What something is made of, for the sound and the dust it makes.
export type Surface = 'stone' | 'metal' | 'wood' | 'earth' | 'grass' | 'water';

export function surfaceAt(w: World, x: number, y: number, z: number): Surface {
  const e = 0.04;
  const { material } = defOf(w.id);
  for (const b of w.query(x - e, z - e, x + e, z + e)) {
    if (x > b.x0 - e && x < b.x1 + e && z > b.z0 - e && z < b.z1 + e && y > b.y0 - e && y < b.y1 + e) return material.ofBox(b);
  }
  return material.ground(w, x, z);
}
