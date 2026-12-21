import { raycastWorld } from '../combat.ts';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { NavNode } from '../nav.ts';
import type { Box, World } from '../world.ts';
import { EYE_STAND, FULL_COVER, HALF_COVER, WALL_SAFE } from './limits.ts';

const solid = (b: Box): boolean => !b.pane && !b.hidden && !b.open && !b.ramp;
const RAYS = 32;
export const SIGHT_REACH = 130;

// A line that clears the outer wall from a high perch leaves the map, so it ends where the field does.
function edgeDistance(half: number, x: number, z: number, dx: number, dz: number): number {
  const tx = Math.abs(dx) < 1e-9 ? Infinity : ((dx > 0 ? half : -half) - x) / dx;
  const tz = Math.abs(dz) < 1e-9 ? Infinity : ((dz > 0 ? half : -half) - z) / dz;
  return Math.max(0, Math.min(tx, tz));
}

export interface SightStats { max: number; p90: number; overCap: number; samples: number }

// How far a body could see from sampled spots in every direction at eye height; the same seed gives the same spots.
export function sightlines(w: World, nodes: NavNode[], pool: number[], samples: number, seed: number): SightStats {
  const rnd = mulberry32(seed);
  const picks = pool.length <= samples ? pool : Array.from({ length: samples }, () => pool[Math.floor(rnd() * pool.length)]);
  const longest: number[] = [];
  let overCap = 0;
  let max = 0;
  for (const i of picks) {
    const n = nodes[i];
    let best = 0;
    for (let k = 0; k < RAYS; k++) {
      const a = (k / RAYS) * Math.PI * 2;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const hit = raycastWorld(w, n.x, n.y + EYE_STAND, n.z, dx, 0, dz, SIGHT_REACH);
      const t = Math.min(hit ? hit.t : SIGHT_REACH, edgeDistance(w.half, n.x, n.z, dx, dz));
      if (t >= w.sight) overCap++;
      best = Math.max(best, t);
    }
    longest.push(best);
    max = Math.max(max, best);
  }
  longest.sort((p, q) => p - q);
  return { max, p90: longest[Math.floor(longest.length * 0.9)] ?? 0, overCap, samples: picks.length };
}

// Where a body can duck: a solid box of waist height up to a bit over head, standing on that floor, within reach of a step.
export const COVER_MAX = FULL_COVER + 0.5;
const COVER_NEAR = 2.5;

export function hasCover(w: World, n: NavNode): boolean {
  for (const b of w.query(n.x - COVER_NEAR, n.z - COVER_NEAR, n.x + COVER_NEAR, n.z + COVER_NEAR)) {
    if (!solid(b) || b.y0 > n.y + 0.35) continue;
    const h = b.y1 - n.y;
    if (h < HALF_COVER - 0.05 || h > COVER_MAX) continue;
    if (Math.hypot(Math.max(b.x0 - n.x, 0, n.x - b.x1), Math.max(b.z0 - n.z, 0, n.z - b.z1)) <= COVER_NEAR) return true;
  }
  return false;
}

export const coverShare = (w: World, nodes: NavNode[], pool: number[]): number => (pool.length ? pool.filter((i) => hasCover(w, nodes[i])).length / pool.length : 0);

const CELL = 0.5;

// How high solid stands at a point: the top of the tallest solid box over it.
function heightAt(w: World, x: number, z: number): number {
  let top = 0;
  for (const b of w.query(x, z, x, z)) if (!b.pane && !b.open && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) top = Math.max(top, b.y1);
  return top;
}

const IMAGE: Record<'rot4' | 'rot2' | 'mirrorX', (x: number, z: number) => [number, number]> = { rot4: (x, z) => [-z, x], rot2: (x, z) => [-x, -z], mirrorX: (x, z) => [-x, z] };

// Cells of the field whose solid height differs from the height at their image under the symmetry.
export function asymmetric(w: World, kind: keyof typeof IMAGE): { cells: number; mismatched: number } {
  let cells = 0;
  let mismatched = 0;
  const n = Math.round((w.half * 2) / CELL);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = -w.half + (i + 0.5) * CELL;
      const z = -w.half + (j + 0.5) * CELL;
      const [ix, iz] = IMAGE[kind](x, z);
      cells++;
      if (Math.abs(heightAt(w, x, z) - heightAt(w, ix, iz)) > 0.06) mismatched++;
    }
  }
  return { cells, mismatched };
}

// A wall (a box running out past the field edge) shorter than WALL_SAFE above a spot a body can stand (main floor or a perch), with nothing over it to stop a body: a way out of the map.
export function openWallTops(w: World, nodes: NavNode[], pool: number[]): number {
  const edge = (b: Box): boolean => solid(b) && b.y1 > 1 && (b.x1 > w.half + 0.01 || b.x0 < -w.half - 0.01 || b.z1 > w.half + 0.01 || b.z0 < -w.half - 0.01);
  const flagged = new Set<Box>();
  for (const i of pool) {
    const n = nodes[i];
    if (Math.abs(n.x) < w.half - 5 && Math.abs(n.z) < w.half - 5) continue;
    const near = w.query(n.x - 1.4, n.z - 1.4, n.x + 1.4, n.z + 1.4);
    for (const b of near) {
      if (!edge(b) || b.y1 <= n.y || b.y1 - n.y >= WALL_SAFE) continue;
      if (!near.some((c) => c.pane && c.y0 < b.y1 && c.x0 <= b.x1 && c.x1 >= b.x0 && c.z0 <= b.z1 && c.z1 >= b.z0)) flagged.add(b);
    }
  }
  return flagged.size;
}
