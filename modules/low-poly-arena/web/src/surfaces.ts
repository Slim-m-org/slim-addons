import { PALETTE, type Box, type World } from './world.ts';
import { YARD_SURFACE } from './yardsurface.ts';

// What something is made of, for the sound and the dust it makes.
export type Surface = 'stone' | 'metal' | 'wood' | 'earth' | 'grass' | 'water';

const METAL: number[] = [PALETTE.container, PALETTE.containerRed, PALETTE.rail, PALETTE.crateTeal, PALETTE.ramp, PALETTE.deck, PALETTE.gantry];

export const creekZ = (x: number): number => 6 * Math.sin(x * 0.05);

function ofBox(w: World, b: Box): Surface {
  if (w.id === 2) return YARD_SURFACE.get(b.color) ?? 'stone';
  if (!w.terrain) return METAL.includes(b.color) ? 'metal' : b.color === PALETTE.crate || b.color === PALETTE.crateLite ? 'wood' : 'stone';
  if (!b.hidden) return 'wood';
  // Trunks are tall and logs are round; whatever else is unseen is rock.
  const tall = b.y1 - b.y0;
  return tall > 4 || Math.abs(tall - 1.75) < 0.01 ? 'wood' : 'stone';
}

export function surfaceAt(w: World, x: number, y: number, z: number): Surface {
  const e = 0.04;
  for (const b of w.query(x - e, z - e, x + e, z + e)) {
    if (x > b.x0 - e && x < b.x1 + e && z > b.z0 - e && z < b.z1 + e && y > b.y0 - e && y < b.y1 + e) return ofBox(w, b);
  }
  if (w.id === 2) return 'earth';
  if (!w.terrain) return 'stone';
  const creek = Math.abs(z - creekZ(x));
  return creek < 2 ? 'water' : creek < 4.5 ? 'earth' : 'grass';
}
