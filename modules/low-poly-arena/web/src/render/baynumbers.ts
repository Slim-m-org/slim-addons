import type { Box, World } from '../world.ts';
import type { Plane } from './kit/wall.ts';

export const BAYS = 8;
const OFFSET = 0.6;
const HALF_WIDTH = 0.26;
export const PLATE_Y0 = 1.35;
export const PLATE_Y1 = 2.22;
const SINK = -0.02;
const DEPTH = 0.075;

export interface Plate { n: number; wall: number; plane: Plane; centre: number; x0: number; x1: number; z0: number; z1: number }

// The inner face of a wall box and the way the room lies from it.
export function planeOf(b: Box): { plane: Plane; half: number } {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const inner = alongX ? (b.z0 + b.z1 > 0 ? b.z0 : b.z1) : b.x0 + b.x1 > 0 ? b.x0 : b.x1;
  return { plane: { axis: alongX ? 'z' : 'x', at: inner, out: inner > 0 ? -1 : 1 }, half: Math.abs(inner) };
}

// Where each bay's number plate goes, numbered 1 to 8 from the left as somebody inside the wall sees it.
export function platesOf(b: Box, wall: number): Plate[] {
  const { plane, half } = planeOf(b);
  const w = (half * 2) / BAYS;
  const left = (plane.axis === 'z' ? plane.out : -plane.out) > 0;
  const lo = Math.min(plane.at + plane.out * SINK, plane.at + plane.out * DEPTH);
  const hi = Math.max(plane.at + plane.out * SINK, plane.at + plane.out * DEPTH);
  const out: Plate[] = [];
  for (let i = 0; i < BAYS; i++) {
    const centre = -half + i * w + OFFSET;
    const [a0, a1] = [centre - HALF_WIDTH, centre + HALF_WIDTH];
    const rect = plane.axis === 'z' ? { x0: a0, x1: a1, z0: lo, z1: hi } : { x0: lo, x1: hi, z0: a0, z1: a1 };
    out.push({ n: left ? i + 1 : BAYS - i, wall, plane, centre, ...rect });
  }
  return out;
}

const overlaps = (p: Plate, b: { x0: number; x1: number; z0: number; z1: number }): boolean => p.x0 < b.x1 && p.x1 > b.x0 && p.z0 < b.z1 && p.z1 > b.z0;

// Plates that stand clear of every other box and ramp, and of the points given (a sign on the same wall).
export function freePlates(world: World, b: Box, wall: number, clear: Array<[number, number]> = []): Plate[] {
  return platesOf(b, wall).filter((p) => {
    const blocked = world.boxes.some((o) => o !== b && o.y1 > PLATE_Y0 && o.y0 < PLATE_Y1 && overlaps(p, o));
    const onRamp = world.ramps.some((r) => r.yHi > PLATE_Y0 && overlaps(p, r));
    const near = clear.some(([x, z]) => (p.plane.axis === 'z' ? Math.abs(z - p.plane.at) < 1 && Math.abs(x - p.centre) < 3.5 : Math.abs(x - p.plane.at) < 1 && Math.abs(z - p.centre) < 3.5));
    return !blocked && !onRamp && !near;
  });
}
