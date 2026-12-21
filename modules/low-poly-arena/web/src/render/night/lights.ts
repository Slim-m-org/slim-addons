import { FROSTLINE_MAP, SQUARE_MAP, layoutOf, type Lamp, type LayoutDef } from '../../survival/layout.ts';

// Most point lights a night map may light at once, and the most intensity they may add up to: every one is paid for by every lit pixel of the map.
export const LIGHT_BUDGET: Record<number, { count: number; power: number }> = {
  [FROSTLINE_MAP]: { count: 8, power: 110 },
  [SQUARE_MAP]: { count: 14, power: 205 },
};

export interface LampRig { def: LayoutDef; lamps: Lamp[]; scale: number }

// The lamps a map lights, as they are when the view is made: a later change of the live layout cannot reach a view that already stands.
export function lampRigOf(mapId: number): LampRig {
  const def = layoutOf(mapId);
  const budget = LIGHT_BUDGET[def.id];
  const lamps = def.lamps.slice(0, budget.count);
  const total = lamps.reduce((sum, l) => sum + l.power, 0);
  return { def, lamps, scale: total > budget.power ? budget.power / total : 1 };
}
