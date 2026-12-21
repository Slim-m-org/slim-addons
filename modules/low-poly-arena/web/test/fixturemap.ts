import { both, barrier, container, corridor, crate, deck, perimeter, pillar, room, stack, stairs, wallRun, merge, type Part } from '../src/mapkit/parts.ts';
import { partsRender, type MapDef } from '../src/mapkit/registry.ts';
import { compile, type MapSpec, type Objective } from '../src/mapkit/spec.ts';
import { ARENA_MATERIAL as ARENA } from '../src/mapsurface.ts';
import { PALETTE, type Ramp, type Spawn, type World } from '../src/world.ts';

// A bomb map made only of mapkit parts: it has no wire id and is never in REGISTRY, so it exists to show that a map needs nothing outside its spec.
export const FIXTURE_ID = 90;
export const FIXTURE_HALF = 24;
const H = FIXTURE_HALF;

const WALL_H = 6;
const row = (z: number, toward: number): Spawn[] => [-9, -3, 3, 9].map((x) => ({ x, y: 0, z, yaw: Math.atan2(x, z - toward) }));
export const FIXTURE_ATTACK: Spawn[] = row(-20, -10);
export const FIXTURE_DEFEND: Spawn[] = row(20, 10);
export const FIXTURE_SITES: Objective[] = [
  { name: 'site A', x: -14, y: 0, z: 8, kind: 'site' },
  { name: 'site B', x: 14, y: 0, z: 8, kind: 'site' },
];

// The west half of the field; the east half is its mirror image.
function westHalf(): Part {
  const stairsUp: Ramp = { x0: -17, x1: -11, z0: 9, z1: 13, axis: 'x', hiAt: -17, yHi: 2.2, yLo: 0, color: PALETTE.ramp };
  return merge(
    wallRun({ fixed: 0, from: -H, to: -6, alongX: true, h: 3.2, t: 0.5, color: PALETTE.wall, gaps: [{ at: -14, kind: 'door', w: 2.4 }, { at: -21, kind: 'window' }] }),
    deck({ rect: { x0: -22, x1: -17, z0: 9, z1: 14 }, y: 2.2, thick: 0.3, color: PALETTE.deck, rail: { color: PALETTE.rail, h: 1, gapsAt: [{ side: 'e', at: 11, w: 4 }] } }),
    stairs(stairsUp),
    container({ x0: -22, x1: -17, z0: -9, z1: -7 }),
    stack(-12, -12), crate(-18, -16), barrier({ x0: -9, x1: -6, z0: -4, z1: -3.4 }), barrier({ x0: -12, x1: -9, z0: 14, z1: 14.6 }),
    pillar(-7, 12), crate(-4, 17), crate(-16, 3, 1.6),
  );
}

// The middle: a roofless block house with a door on each long side, so the way through bends.
function middle(): Part {
  return merge(
    room({ rect: { x0: -5, x1: 5, z0: -4, z1: 4 }, h: 3, color: PALETTE.wall, doors: { n: [{ at: -4, kind: 'door' }], s: [{ at: 4, kind: 'door' }], e: [{ at: 0, kind: 'window' }] } }),
    corridor({ from: -23, to: -9, at: 0, alongX: false, width: 3, h: 3, color: PALETTE.bunker }),
    crate(0, 0, 1.4),
  );
}

export function fixtureSpec(): MapSpec {
  return {
    rules: { id: FIXTURE_ID, name: 'Fixture yard', duel: false },
    half: H,
    parts: [perimeter(H, WALL_H), both(westHalf()), middle()],
    spawns: [...FIXTURE_ATTACK, ...FIXTURE_DEFEND],
    pickups: [{ kind: 0, x: 0, y: 0, z: 12 }, { kind: 1, x: 0, y: 0, z: -12 }],
  };
}

export const buildFixture = (): World => compile(fixtureSpec());

// What REGISTRY holds for a shipped map, for a map that is not shipped.
export const FIXTURE_DEF: MapDef = {
  id: FIXTURE_ID, label: 'Fixture yard (test only)', build: buildFixture, fresh: false, duel: false, rules: 'bomb', symmetry: 'mirrorX', fairness: { min: 1, max: 3 },
  teams: () => [FIXTURE_ATTACK, FIXTURE_DEFEND], objectives: () => FIXTURE_SITES, budgets: { boxes: 400, navNodes: 900 }, material: ARENA, render: partsRender,
};
