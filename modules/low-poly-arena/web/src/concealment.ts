import type { World } from './world.ts';

// Closer than this a thicket gives its occupant away, like a rustle.
const GIVEAWAY = 7;
// Less than this much of a thicket on the way and it is only a few leaves.
const MIN_CHORD = 0.7;

// Whether foliage keeps the eye at one end from seeing the other; bullets are not stopped by it.
export function hiddenByThicket(world: World, ex: number, ey: number, ez: number, tx: number, ty: number, tz: number): boolean {
  const thickets = world.forest?.thickets;
  if (!thickets || thickets.length === 0) return false;
  const dx = tx - ex;
  const dz = tz - ez;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  for (const t of thickets) {
    const px = t.x - ex;
    const pz = t.z - ez;
    const along = (px * dx + pz * dz) / len;
    if (along < -t.r || along > len + t.r) continue;
    const off = Math.abs(px * dz - pz * dx) / len;
    if (off >= t.r) continue;
    const half = Math.sqrt(t.r * t.r - off * off);
    const a = Math.max(0, along - half);
    const b = Math.min(len, along + half);
    if (b - a < MIN_CHORD) continue;
    // The sight line has to dip under the top of the foliage somewhere along the stretch in it.
    const at = (d: number): number => ey + ((ty - ey) * d) / len;
    if (Math.min(at(a), at(b)) > t.y + t.h) continue;
    const inside = Math.hypot(tx - t.x, tz - t.z) < t.r;
    if (inside && len < GIVEAWAY) continue;
    return true;
  }
  return false;
}
