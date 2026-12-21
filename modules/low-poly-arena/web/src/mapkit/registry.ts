import { buildForest } from '../forest.ts';
import { buildYard } from '../yard.ts';
import { buildStation } from '../survival/map.ts';
import { FROSTLINE_MAP, insideOf, layoutOf, SQUARE_MAP } from '../survival/layout.ts';
import { buildWorld, type Spawn, type World } from '../world.ts';
import { ATTACK_SPAWNS, buildGate, DEFEND_SPAWNS, SITES } from '../bomb/map.ts';
import type { Objective, RuleSet, Symmetry } from './spec.ts';

// A map is registered once: its position in REGISTRY is its wire id, so a new map is appended and none is ever moved.
export interface MapDef {
  id: number;
  label: string;
  build(): World;
  // The map as foes walk it with every door open and every board gone, which is the whole field; survival maps are checked as this.
  audit?(): World;
  // The map keeps state (doors and boards) in its own copy, so each page and the host build one.
  fresh: boolean;
  // Seats two at a time.
  duel: boolean;
  rules: RuleSet;
  symmetry: Symmetry;
  // How much longer the first side takes to an objective than the second: a band a map must sit inside.
  fairness?: { min: number; max: number };
  // Who starts where, for the modes that have sides.
  teams?(): readonly (readonly Spawn[])[];
  objectives?(): Objective[];
  // Ceilings that only come down: a map past them has grown without anyone deciding it should.
  budgets: { boxes: number; navNodes: number };
}

const survivalSites = (id: number): Objective[] => {
  const { openings, exitPad } = layoutOf(id);
  const inside = openings.map((o) => ({ o, at: insideOf(o, 1.35) }));
  return [...inside.map(({ o, at }) => ({ name: `opening ${o.id}`, x: at[0], y: 0, z: at[1], kind: 'opening' as const })), { name: 'exit pad', x: exitPad.x, y: 0, z: exitPad.z, kind: 'pad' as const }];
};

export const REGISTRY: readonly MapDef[] = [
  { id: 0, label: 'Arena', build: buildWorld, fresh: false, duel: false, rules: 'ffa', symmetry: 'rot2', budgets: { boxes: 1100, navNodes: 1200 } },
  { id: 1, label: 'Pine Ridge (1v1 sniper)', build: buildForest, fresh: false, duel: true, rules: 'duel', symmetry: 'none', budgets: { boxes: 1250, navNodes: 2500 } },
  { id: 2, label: 'Brine Works', build: buildYard, fresh: false, duel: false, rules: 'ffa', symmetry: 'none', budgets: { boxes: 1200, navNodes: 1200 } },
  { id: 3, label: 'Frostline Station (co-op waves)', build: () => buildStation({ id: FROSTLINE_MAP }), audit: () => buildStation({ id: FROSTLINE_MAP, open: true }).foeView!, fresh: true, duel: false, rules: 'survival', symmetry: 'none', objectives: () => survivalSites(FROSTLINE_MAP), budgets: { boxes: 1250, navNodes: 3000 } },
  { id: 4, label: 'Tramway Square (co-op waves)', build: () => buildStation({ id: SQUARE_MAP }), audit: () => buildStation({ id: SQUARE_MAP, open: true }).foeView!, fresh: true, duel: false, rules: 'survival', symmetry: 'none', objectives: () => survivalSites(SQUARE_MAP), budgets: { boxes: 600, navNodes: 3100 } },
  {
    id: 5, label: 'Quarry Gate (5v5)', build: buildGate, fresh: false, duel: false, rules: 'bomb', symmetry: 'none', fairness: { min: 1, max: 3 }, teams: () => [ATTACK_SPAWNS, DEFEND_SPAWNS],
    objectives: () => SITES.map((s) => ({ name: `site ${s.name}`, x: s.at.x, y: 0, z: s.at.z, kind: 'site' as const })), budgets: { boxes: 50, navNodes: 1000 },
  },
];

export const defOf = (id: number): MapDef => REGISTRY[id >= 0 && id < REGISTRY.length ? id : 0];
