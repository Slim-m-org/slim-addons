import { MATCH_MS, SCORE_LIMIT } from '../consts.ts';
import { RIFLE, SHOTGUN } from '../combat.ts';
import { indexBoxes, type MapRules, type PickupDef, type Ramp, type Spawn, type World, type Zipline } from '../world.ts';
import type { Part } from './parts.ts';

export type RuleSet = 'ffa' | 'duel' | 'team' | 'bomb' | 'survival';
export type Symmetry = 'rot4' | 'rot2' | 'mirrorX' | 'none';

export interface Objective { name: string; x: number; y: number; z: number; kind: 'site' | 'opening' | 'pad' | 'hold' }

// A map as data: the rules a World carries, the parts it is built from, and what is placed on it.
export interface MapSpec {
  rules: Partial<MapRules> & Pick<MapRules, 'id' | 'name'>;
  half: number;
  parts: Part[];
  spawns: Spawn[];
  pickups?: PickupDef[];
  ziplines?: Zipline[];
}

const DEFAULTS = { loadout: [RIFLE, SHOTGUN], scoreLimit: SCORE_LIMIT, matchMs: MATCH_MS, duel: false, sight: 70, spawnFar: 30, navSpacing: 2 };

export function compile(spec: MapSpec): World {
  const boxes = spec.parts.flatMap((p) => p.boxes);
  const ramps: Ramp[] = spec.parts.flatMap((p) => p.ramps);
  return {
    ...DEFAULTS, ...spec.rules, navHalf: spec.rules.navHalf ?? spec.half - 2,
    boxes, ramps, spawns: spec.spawns, pickups: spec.pickups ?? [], ziplines: spec.ziplines ?? [], half: spec.half, terrain: null, forest: null, ...indexBoxes(boxes, spec.half),
  };
}
