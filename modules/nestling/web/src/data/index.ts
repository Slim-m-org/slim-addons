import { CANOPY } from './canopy.ts';
import { CRAG } from './crag.ts';
import { HEATH } from './heath.ts';
import { REEDS } from './reeds.ts';
import type { BirdDef } from '../rules/types.ts';

export const BIRDS: readonly BirdDef[] = [...CANOPY, ...REEDS, ...HEATH, ...CRAG];
export const BIRD_INDEX = new Map(BIRDS.map((b, i) => [b.id, i]));
