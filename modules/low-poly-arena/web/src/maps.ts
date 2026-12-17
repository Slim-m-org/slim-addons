import { buildForest } from './forest.ts';
import { buildNav, type NavNode } from './nav.ts';
import { buildYard } from './yard.ts';
import { buildStation } from './survival/map.ts';
import { SURVIVAL_MAP } from './survival/layout.ts';
import { buildWorld, type World } from './world.ts';

const BUILDERS = [buildWorld, buildForest, buildYard, buildStation];
const worlds: Array<World | undefined> = [];
const navs: Array<NavNode[] | undefined> = [];

export const MAP_LABELS = ['Arena', 'Pine Ridge (1v1 sniper)', 'Brine Works', 'Frostline Station (co-op waves)'];
export const MAP_COUNT = BUILDERS.length;

export function worldOf(id: number): World {
  const i = id >= 0 && id < BUILDERS.length ? id : 0;
  return (worlds[i] ??= BUILDERS[i]());
}

// A map with doors and boards keeps state in its own copy, so every page and the host build one for themselves.
export function instanceOf(id: number): World {
  return id === SURVIVAL_MAP ? buildStation() : worldOf(id);
}

// Only bots need the walking graph, and it is the slow part of a map, so it waits for the first of them.
export function navOf(id: number): NavNode[] {
  const w = worldOf(id);
  return (navs[w.id] ??= buildNav(w));
}
