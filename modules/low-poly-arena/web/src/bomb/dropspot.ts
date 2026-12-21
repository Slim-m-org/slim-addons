import { groundAt, type Box, type World } from '../world.ts';

// Clear floor beside a box is where anybody can walk to, so a charge is never left inside one.
const MARGIN = 0.7;
const BLOCKS = 0.3;

// A floor a charge can rest on: a stair tread, or a slab or bank at least this wide each way; a crate top is not one.
const FLOOR_W = 3;
const floorBox = (b: Box): boolean => !b.hidden && !b.open && !b.pane && (b.ramp === true || (b.x1 - b.x0 >= FLOOR_W && b.z1 - b.z0 >= FLOOR_W));

// The highest floor under (x, z) that is not above `y`: the ground, an upper storey, the railway bank, a stair.
function floorUnder(world: World, x: number, z: number, y: number): number {
  let floor = groundAt(world, x, z);
  for (const b of world.query(x, z, x, z)) if (floorBox(b) && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= y + 0.05 && b.y1 > floor) floor = b.y1;
  return floor;
}

// Where a charge lies after its carrier fell at (x, z): where they stood when they were on their feet, else on the floor, nudged out of any box.
export function dropSpot(world: World, at: { x: number; y: number; z: number }, onGround: boolean): { x: number; y: number; z: number } {
  if (onGround) return { ...at };
  let { x, z } = at;
  const floor = floorUnder(world, x, z, at.y);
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
  return { x, y: floorUnder(world, x, z, floor), z };
}
