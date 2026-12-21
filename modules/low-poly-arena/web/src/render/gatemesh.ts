import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { GATE_HALF, SITES } from '../bomb/map.ts';
import type { World } from '../world.ts';
import { dressGate, floorTint } from './gatedress.ts';
import { floorLetter, plantRing, siteBorder, wallSign } from './sitepaint.ts';
import { arenaBuildings } from './arenamesh.ts';
import { meshesOf, newParts, type MapMeshes } from './kit/parts.ts';
import { tiles } from './mapmesh.ts';

// Lane paint pointing the way: the letter of the site at the mouth of each lane that leads to it.
const LANE_MARKS: Array<{ ch: string; x: number; z: number }> = [
  { ch: 'A', x: -33.5, z: 20 },
  { ch: 'B', x: 33.5, z: 20 },
  { ch: 'A', x: -11, z: -14.5 },
  { ch: 'B', x: 11, z: -14.5 },
];

export function buildGateMeshes(world: World): MapMeshes {
  const rnd = mulberry32(7);
  const p = newParts();
  tiles(p, world.half, rnd, floorTint);
  arenaBuildings(p, world, false, SITES.flatMap((s) => [[s.at.x, -GATE_HALF], [Math.sign(s.at.x) * GATE_HALF, s.at.z]] as Array<[number, number]>));
  dressGate(p);
  SITES.forEach((s) => {
    siteBorder(p, s);
    plantRing(p, s);
    floorLetter(p, s.name, s.at.x, s.at.z, 5, s.color);
    const back = -GATE_HALF + 0.005;
    wallSign(p, s.name, [s.at.x, 4.2, back], [1, 0], [0, 1], s.color);
    const side = Math.sign(s.at.x) * (GATE_HALF - 0.005);
    wallSign(p, s.name, [side, 4.2, s.at.z], [0, Math.sign(s.at.x)], [-Math.sign(s.at.x), 0], s.color);
  });
  for (const m of LANE_MARKS) floorLetter(p, m.ch, m.x, m.z, 2.6, SITES[m.ch === 'A' ? 0 : 1].color);
  return meshesOf(p);
}
