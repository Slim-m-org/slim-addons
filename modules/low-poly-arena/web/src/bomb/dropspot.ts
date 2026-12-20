import { groundAt, type World } from '../world.ts';

// Clear floor beside a box is where anybody can walk to, so a charge is never left inside one.
const MARGIN = 0.7;
const BLOCKS = 0.3;

// Where a charge lies after its carrier fell at (x, z): where they stood when they were on their feet, else on the floor, nudged out of any box.
export function dropSpot(world: World, at: { x: number; y: number; z: number }, onGround: boolean): { x: number; y: number; z: number } {
  if (onGround) return { ...at };
  let { x, z } = at;
  const floor = groundAt(world, x, z);
  for (let pass = 0; pass < 4; pass++) {
    const box = world.boxes.find((b) => !b.ramp && b.y1 > floor + BLOCKS && b.y0 < floor + 1 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
    if (!box) break;
    const exits = [
      { d: x - box.x0, x: box.x0 - MARGIN, z },
      { d: box.x1 - x, x: box.x1 + MARGIN, z },
      { d: z - box.z0, x, z: box.z0 - MARGIN },
      { d: box.z1 - z, x, z: box.z1 + MARGIN },
    ].filter((e) => Math.abs(e.x) < world.half - 1 && Math.abs(e.z) < world.half - 1);
    const best = exits.sort((a, b) => a.d - b.d)[0];
    if (!best) break;
    ({ x, z } = best);
  }
  return { x, y: groundAt(world, x, z), z };
}
