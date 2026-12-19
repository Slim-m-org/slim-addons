// SPDX-License-Identifier: MIT
export type Shape =
  | 'sparrow' | 'finch' | 'thrush' | 'wren' | 'tit' | 'corvid' | 'raptor' | 'owl' | 'duck' | 'goose'
  | 'swan' | 'sandpiper' | 'heron' | 'gull' | 'tern' | 'pigeon' | 'grouse' | 'woodpecker' | 'swift'
  | 'hummingbird' | 'kingfisher' | 'parrot' | 'cuckoo' | 'crane' | 'cormorant' | 'pelican' | 'rail'
  | 'plover' | 'flamingo' | 'vulture' | 'penguin' | 'nuthatch' | 'lark' | 'turkey' | 'auk' | 'grebe' | 'wagtail' | 'beeeater';

import type { ArchNumbers } from './archetypes.ts';
export type Pose = 'stand' | 'perch' | 'swim' | 'fly' | 'wade' | 'cling';
export type PatternKind = 'none' | 'streaks' | 'spots' | 'bars' | 'scales';
export type PatternWhere = 'breast' | 'belly' | 'back' | 'all';
export type BeakKind =
  | 'cone' | 'dagger' | 'hook' | 'probe' | 'spatula' | 'chisel' | 'needle' | 'parrot' | 'gull' | 'pouch'
  | 'fine' | 'goose' | 'curved' | 'upturned' | 'spoon';
export type TailTip = 'round' | 'fork' | 'point' | 'square' | 'fan' | 'notch';
export type CrestKind = 'none' | 'point' | 'tuft' | 'plume' | 'ear' | 'topknot' | 'fan' | 'ruff';

export type Mark =
  | { k: 'cap'; c: string; h?: number }
  | { k: 'mask'; c: string }
  | { k: 'stripe'; c: string }
  | { k: 'cheek'; c: string }
  | { k: 'bib'; c: string }
  | { k: 'breast'; c: string }
  | { k: 'collar'; c: string }
  | { k: 'eyering'; c: string }
  | { k: 'lore'; c: string }
  | { k: 'facedisc'; c: string; c2?: string }
  | { k: 'wingbar'; c: string }
  | { k: 'patch'; c: string }
  | { k: 'rump'; c: string }
  | { k: 'tailband'; c: string }
  | { k: 'tailtip'; c: string }
  | { k: 'flank'; c: string }
  | { k: 'breastband'; c: string }
  | { k: 'undertail'; c: string }
  | { k: 'eyeline'; c: string };

export interface BirdLook {
  shape: Shape;
  pose: Pose;
  back: string;
  belly: string;
  head: string;
  wing: string;
  wingtip?: string;
  neck?: string;
  /** How high the underparts reach the flanks, 0 to 1. */
  bellyLine?: number;
  pattern?: { kind: PatternKind; c: string; where: PatternWhere };
  marks?: Mark[];
  beak: { c: string; c2?: string; tip?: string; kind?: BeakKind; len?: number; depth?: number };
  tail?: { c?: string; len?: number; tip?: TailTip };
  legs?: { c: string; len?: number };
  crest?: { kind: CrestKind; c?: string };
  eye?: string;
  /** Relative physical size, 0 (wren) to 1 (swan). */
  size: number;
  /** Per-species tweaks of the family build, in drawing units. */
  build?: Partial<ArchNumbers>;
}

export type HabitatKind = 'forest' | 'wetland' | 'grassland' | 'coast' | 'mountain';
export const HABITATS: readonly HabitatKind[] = ['forest', 'wetland', 'grassland', 'coast', 'mountain'];
