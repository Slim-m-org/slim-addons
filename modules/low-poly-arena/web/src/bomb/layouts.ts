import type { BombLayout } from './layout.ts';
import { JUNCTION_LAYOUT, JUNCTION_MAP } from './junction.ts';
import { QUARRY_LAYOUT } from './map.ts';

// The maps the 5v5 mode runs on, Quarry Gate first since a room opens on it.
export const BOMB_LAYOUTS: readonly BombLayout[] = [QUARRY_LAYOUT, JUNCTION_LAYOUT];
export const BOMB_MAPS: readonly number[] = BOMB_LAYOUTS.map((l) => l.map);

// A map the mode does not run on reads as Quarry Gate, as a page that never heard of it would.
export const bombLayoutOf = (id: number): BombLayout => (id === JUNCTION_MAP ? JUNCTION_LAYOUT : QUARRY_LAYOUT);
