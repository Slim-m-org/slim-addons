import { Color } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { Box, World } from '../world.ts';
import { Y } from '../yard.ts';
import { meshesOf, newParts, type MapMeshes } from './kit/parts.ts';
import { apart, wedge } from './mapmesh.ts';
import { crate, yardCrate } from './kit/crate.ts';
import { closedContainer } from './kit/container.ts';
import { C, column, railPanel, sheetWall, tone, type Parts, type Rnd } from './yardparts.ts';
import { channelRamp, conveyor, deck, dock, hopper, pipe, salt, stairTrim, tank } from './yardworks.ts';
import { kiln } from './yardkiln.ts';
import { decals, rim, slabTop } from './yardground.ts';
import { details } from './yarddetail.ts';

function dispatch(p: Parts, b: Box, r: Rnd): void {
  switch (b.color) {
    case Y.slab: return slabTop(p, b, r);
    case Y.deck: return deck(p, b, r);
    case Y.rail: return railPanel(p, b, r);
    case Y.post: case Y.beam: return column(p, b);
    case Y.tank: return tank(p, b, [0xb9855a, 0x7f9a8e, 0xa8a49a, C.ochre][Math.floor(r() * 4)], r);
    case Y.hopper: return hopper(p, b, r);
    case Y.pipe: return pipe(p, b, r);
    case Y.shed: return sheetWall(p, b, tone([C.tin, C.teal, C.ochre][Math.floor(r() * 3)], r, 0.1), r);
    case Y.crate: return crate(p, b, yardCrate(r, C.wood, C.woodDark));
    case Y.salt: return salt(p, b, r);
    case Y.conv: return conveyor(p, b, r);
    case Y.dock: return dock(p, b, r);
    case Y.container: return closedContainer(p, b, [0x9a4d38, 0x3f6a7a, 0xb08a3c][Math.floor(r() * 3)], r);
    default: p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.color, 0.04);
  }
}

// Painted rings where people appear.
function pads(p: Parts, world: World): void {
  for (const s of world.spawns) {
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const c = ((i + 1) / 20) * Math.PI * 2;
      const at = (k: number, t: number): number[] => [s.x + Math.cos(t) * k, s.y + 0.012, s.z + Math.sin(t) * k];
      p.dull.inside = [s.x, s.y - 50, s.z];
      p.dull.quad(at(0.95, a), at(1.05, a), at(1.05, c), at(0.95, c), new Color(i % 2 ? C.hazard : 0x2d2a26).multiplyScalar(0.8));
      p.dull.inside = null;
    }
  }
}

export function buildYardMesh(world: World): MapMeshes {
  const rnd = mulberry32(2024);
  const p = newParts();
  for (const b of world.boxes) {
    if (b.ramp || b.hidden) continue;
    if (b.color === Y.rim) continue;
    if (b.color === Y.core) kiln(p, b, rnd);
    else dispatch(p, b, mulberry32(Math.floor((b.x0 * 7 + b.z0 * 13 + b.y0 * 29 + 1000) * 100)));
  }
  // A lamp over a ledge or a roof would hang where people walk, so there is none.
  const floorUnder = (x: number, y: number, z: number): boolean => world.query(x - 0.8, z - 0.8, x + 0.8, z + 0.8).some((b) => !b.hidden && !b.ramp && b.color !== Y.rim && b.x0 < x + 0.8 && b.x1 > x - 0.8 && b.z0 < z + 0.8 && b.z1 > z - 0.8 && b.y1 > y - 1.95 && b.y1 < y + 0.3);
  rim(p, world.half, rnd, floorUnder);
  decals(p, world, rnd);
  for (const r of world.ramps) {
    const channel = r.yLo === 0;
    wedge(p.dull, r, channel ? 0x8c8272 : 0x6f7476);
    if (channel) channelRamp(p, r);
    else stairTrim(p, r, 0x4a4e50);
  }
  pads(p, world);
  details(p);
  return apart(meshesOf(p));
}
