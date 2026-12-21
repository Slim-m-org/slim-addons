import { buildNav, type NavNode } from './nav.ts';
import { defOf, REGISTRY } from './mapkit/registry.ts';
import { buildStation } from './survival/map.ts';
import { activateLayout } from './survival/layout.ts';
import type { World } from './world.ts';

const worlds: Array<World | undefined> = [];
const navs: Array<NavNode[] | undefined> = [];

export const MAP_LABELS = REGISTRY.map((d) => d.label);
export const MAP_COUNT = REGISTRY.length;
// Maps that seat two at a time, so a vote never has to build one to know.
export const DUEL_MAP_IDS = REGISTRY.filter((d) => d.duel).map((d) => d.id);

export function worldOf(id: number): World {
  const d = defOf(id);
  return (worlds[d.id] ??= d.build());
}

// A map with doors and boards keeps state in its own copy, so every page and the host build one for themselves.
export function instanceOf(id: number): World {
  const d = defOf(id);
  if (!d.fresh) return worldOf(id);
  activateLayout(d.id);
  return buildStation({ id: d.id });
}

// Only bots need the walking graph, and it is the slow part of a map, so it waits for the first of them.
export function navOf(id: number): NavNode[] {
  const w = worldOf(id);
  return (navs[w.id] ??= buildNav(w));
}
