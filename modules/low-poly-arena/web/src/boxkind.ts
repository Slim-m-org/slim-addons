import { PALETTE, type Box } from './world.ts';

// What a box is, for what draws it and what it sounds like: the tag a mapkit part gave it, else what its colour says on the older maps.
export type BoxKind = 'perimeter' | 'block' | 'parapet' | 'crate' | 'container' | 'roof' | 'pillar' | 'barrier' | 'rail' | 'deck' | 'ramp';

const OF_COLOUR = new Map<number, BoxKind>([
  [PALETTE.wall, 'perimeter'], [PALETTE.bunker, 'block'], [PALETTE.parapet, 'parapet'], [PALETTE.crate, 'crate'], [PALETTE.crateTeal, 'crate'], [PALETTE.crateLite, 'crate'],
  [PALETTE.container, 'container'], [PALETTE.containerRed, 'container'], [PALETTE.gantry, 'roof'], [PALETTE.pillar, 'pillar'], [PALETTE.concrete, 'barrier'],
  [PALETTE.rail, 'rail'], [PALETTE.deck, 'deck'], [PALETTE.ramp, 'ramp'],
]);

export const kindOf = (b: Box): BoxKind | undefined => (b.tag as BoxKind | undefined) ?? OF_COLOUR.get(b.color);
