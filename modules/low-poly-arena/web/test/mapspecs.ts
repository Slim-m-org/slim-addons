import { barrier, crate, perimeter, pillar, stack, wallRun, type Part } from '../src/mapkit/parts.ts';
import { compile, type MapSpec } from '../src/mapkit/spec.ts';
import { PALETTE, type Spawn } from '../src/world.ts';
import type { ValidateOpts } from '../src/mapkit/validate.ts';
import type { World } from '../src/world.ts';

export const HALF = 14;
const spawn = (x: number, z: number): Spawn => ({ x, y: 0, z, yaw: Math.atan2(x, z) });
export const SOUTH: Spawn[] = [spawn(-10, -10), spawn(10, -10)];
export const NORTH: Spawn[] = [spawn(-10, 10), spawn(10, 10)];

// Two dividers and a pillar keep the two sides apart; the way between them bends round the pillar.
export const dividers = (): Part[] => [
  wallRun({ fixed: 0, from: -HALF, to: -3, alongX: true, h: 3, t: 0.6, color: PALETTE.wall }),
  wallRun({ fixed: 0, from: 3, to: HALF, alongX: true, h: 3, t: 0.6, color: PALETTE.wall }),
  pillar(0, 0),
];

const cover = (): Part[] => [crate(-6, -5), crate(6, -5), crate(-6, 5), crate(6, 5), stack(-9, 0.5), stack(9, -0.5), barrier({ x0: -4, x1: -2, z0: 6, z1: 6.6 }), barrier({ x0: 2, x1: 4, z0: -6.6, z1: -6 })];

// A small two-sided map with nothing wrong with it, for the checks to be bent one at a time.
export function goodSpec(): MapSpec {
  return {
    rules: { id: 90, name: 'Test yard' },
    half: HALF,
    parts: [perimeter(HALF, 6), ...dividers(), ...cover()],
    spawns: [...SOUTH, ...NORTH],
    pickups: [{ kind: 0, x: 0, y: 0, z: 6 }],
  };
}

export const goodOpts = (): ValidateOpts => ({ rules: 'team', teams: [SOUTH, NORTH], minSpawnPath: 15 });
export const build = (spec: MapSpec): World => compile(spec);
