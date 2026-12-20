import { buildForest } from './forest.ts';
import { buildNav, type NavNode } from './nav.ts';
import { buildYard } from './yard.ts';
import { buildStation } from './survival/map.ts';
import { activateLayout, FROSTLINE_MAP, SQUARE_MAP, isSurvivalMap } from './survival/layout.ts';
import { buildWorld, type World } from './world.ts';
import { buildGate } from './bomb/map.ts';

const BUILDERS = [buildWorld, buildForest, buildYard, () => buildStation({ id: FROSTLINE_MAP }), () => buildStation({ id: SQUARE_MAP }), buildGate];
const worlds: Array<World | undefined> = [];
const navs: Array<NavNode[] | undefined> = [];

export const MAP_LABELS = ['Arena', 'Pine Ridge (1v1 sniper)', 'Brine Works', 'Frostline Station (co-op waves)', 'Tramway Square (co-op waves)', 'Quarry Gate (5v5)'];
export const MAP_COUNT = BUILDERS.length;
// Maps that seat two at a time, so a vote never has to build one to know.
export const DUEL_MAP_IDS = [1];

export function worldOf(id: number): World {
  const i = id >= 0 && id < BUILDERS.length ? id : 0;
  return (worlds[i] ??= BUILDERS[i]());
}

// A map with doors and boards keeps state in its own copy, so every page and the host build one for themselves.
export function instanceOf(id: number): World {
  if (!isSurvivalMap(id)) return worldOf(id);
  activateLayout(id);
  return buildStation({ id });
}

// Only bots need the walking graph, and it is the slow part of a map, so it waits for the first of them.
export function navOf(id: number): NavNode[] {
  const w = worldOf(id);
  return (navs[w.id] ??= buildNav(w));
}
