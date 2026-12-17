import { buildForest } from './forest.ts';
import { buildNav, type NavNode } from './nav.ts';
import { buildYard } from './yard.ts';
import { buildWorld, type World } from './world.ts';

const BUILDERS = [buildWorld, buildForest, buildYard];
const worlds: Array<World | undefined> = [];
const navs: Array<NavNode[] | undefined> = [];

export const MAP_LABELS = ['Arena', 'Pine Ridge (1v1 sniper)', 'Brine Works'];
export const MAP_COUNT = BUILDERS.length;

export function worldOf(id: number): World {
  const i = id >= 0 && id < BUILDERS.length ? id : 0;
  return (worlds[i] ??= BUILDERS[i]());
}

// Only bots need the walking graph, and it is the slow part of a map, so it waits for the first of them.
export function navOf(id: number): NavNode[] {
  const w = worldOf(id);
  return (navs[w.id] ??= buildNav(w));
}
