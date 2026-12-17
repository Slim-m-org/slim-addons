import type { Surface } from './surfaces.ts';
import { Y } from './yard.ts';

// Salt crust and dust crunch like earth; gratings and plate ring; crates and planks knock.
export const YARD_SURFACE = new Map<number, Surface>([
  [Y.slab, 'earth'], [Y.salt, 'earth'], [Y.rim, 'stone'], [Y.core, 'metal'], [Y.deck, 'metal'], [Y.rail, 'metal'], [Y.post, 'metal'], [Y.tank, 'metal'],
  [Y.hopper, 'metal'], [Y.pipe, 'metal'], [Y.shed, 'metal'], [Y.crate, 'wood'], [Y.conv, 'metal'], [Y.dock, 'stone'], [Y.beam, 'metal'], [Y.ramp, 'metal'], [Y.container, 'metal'],
]);
