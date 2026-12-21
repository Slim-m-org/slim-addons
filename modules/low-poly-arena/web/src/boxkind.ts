import { PALETTE, type Box } from './world.ts';

// What a box is, for what draws it and what it sounds like: the tag a mapkit part gave it, else what its colour says on the older maps.
export type BoxKind = 'perimeter' | 'block' | 'parapet' | 'crate' | 'container' | 'roof' | 'pillar' | 'barrier' | 'rail' | 'deck' | 'ramp' | 'cap';

const OF_COLOUR = new Map<number, BoxKind>([
  [PALETTE.wall, 'perimeter'], [PALETTE.bunker, 'block'], [PALETTE.parapet, 'parapet'], [PALETTE.crate, 'crate'], [PALETTE.crateTeal, 'crate'], [PALETTE.crateLite, 'crate'],
  [PALETTE.container, 'container'], [PALETTE.containerRed, 'container'], [PALETTE.gantry, 'roof'], [PALETTE.pillar, 'pillar'], [PALETTE.concrete, 'barrier'],
  [PALETTE.rail, 'rail'], [PALETTE.deck, 'deck'], [PALETTE.ramp, 'ramp'],
]);

export const KINDS: ReadonlySet<string> = new Set<BoxKind>(['perimeter', 'block', 'parapet', 'crate', 'container', 'roof', 'pillar', 'barrier', 'rail', 'deck', 'ramp', 'cap']);

// Tags that name a piece of wall rather than a way of drawing one: they are drawn as the concrete block they are.
const ALIAS: ReadonlyMap<string, BoxKind> = new Map<string, BoxKind>([['wall', 'block'], ['sill', 'block'], ['lintel', 'block']]);

// An unknown tag is ignored, so a typo falls back to the colour and never to a made-up kind.
export const kindOf = (b: Box): BoxKind | undefined => (b.tag !== undefined && KINDS.has(b.tag) ? (b.tag as BoxKind) : ((b.tag !== undefined ? ALIAS.get(b.tag) : undefined) ?? OF_COLOUR.get(b.color)));
