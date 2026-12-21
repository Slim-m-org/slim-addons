import { PALETTE, type Box } from './world.ts';

// What a box is, for what draws it and what it sounds like: the tag a mapkit part gave it, else what its colour says on the older maps.
export type BoxKind = 'perimeter' | 'block' | 'parapet' | 'crate' | 'container' | 'roof' | 'pillar' | 'barrier' | 'rail' | 'deck' | 'ramp' | 'cap';

const OF_COLOUR = new Map<number, BoxKind>([
  [PALETTE.wall, 'perimeter'], [PALETTE.bunker, 'block'], [PALETTE.parapet, 'parapet'], [PALETTE.crate, 'crate'], [PALETTE.crateTeal, 'crate'], [PALETTE.crateLite, 'crate'],
  [PALETTE.container, 'container'], [PALETTE.containerRed, 'container'], [PALETTE.gantry, 'roof'], [PALETTE.pillar, 'pillar'], [PALETTE.concrete, 'barrier'],
  [PALETTE.rail, 'rail'], [PALETTE.deck, 'deck'], [PALETTE.ramp, 'ramp'],
]);

export const KINDS: ReadonlySet<string> = new Set<BoxKind>(['perimeter', 'block', 'parapet', 'crate', 'container', 'roof', 'pillar', 'barrier', 'rail', 'deck', 'ramp', 'cap']);

// An unknown tag is ignored, so a typo falls back to the colour and never to a made-up kind.
export const kindOf = (b: Box): BoxKind | undefined => (b.tag !== undefined && KINDS.has(b.tag) ? (b.tag as BoxKind) : OF_COLOUR.get(b.color));
