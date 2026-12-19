import type { Ability, BirdDef, Cond, Cost, EndRule, EvName, Fx, Food, Hab, Size } from '../rules/types.ts';

const HAB_CODE: Record<string, Hab> = { c: 'canopy', r: 'reeds', h: 'heath', k: 'crag' };
const FOOD_CODE: Record<string, Food> = { s: 'seed', b: 'berry', g: 'grub', f: 'fish' };

export function parseCost(code: string): Cost {
  const cost: Cost = {};
  for (const ch of code) {
    const key = ch === 'a' ? 'a' : FOOD_CODE[ch];
    cost[key] = (cost[key] ?? 0) + 1;
  }
  return cost;
}

export const fd = (of: Food | 'any', n = 1): Fx => ({ k: 'food', of, n });
export const tk = (n = 1): Fx => ({ k: 'take', n });
export const eg = (n = 1, at: 'self' | 'row' | 'any' | 'sweep' = 'any'): Fx => ({ k: 'egg', n, at });
export const dr = (n = 1): Fx => ({ k: 'draw', n });
export const pt = (n = 1): Fx => ({ k: 'pts', n });
export const ec: Fx = { k: 'echo' };
export const ex: Fx = { k: 'extra' };
export const sw = (give: Food | 'any', get: Fx): Fx => ({ k: 'swap', give, get });
export const sl = (get: Fx): Fx => ({ k: 'sell', get });
export const al = (fx: Fx): Fx => ({ k: 'all', fx });
export const iff = (c: Cond, ...does: Fx[]): Fx => ({ k: 'if', c, does });
export const row = (hab: Hab, min: number): Cond => ({ c: 'row', hab, min });

type Filter = Partial<Pick<Ability, 'who' | 'hab' | 'size' | 'food' | 'self'>>;
export const when = (on: EvName, filter: Filter, ...fx: Fx[]): Ability => ({ on, ...filter, fx });
export const play = (...fx: Fx[]): Ability => ({ on: 'play', fx });

export const end = (e: EndRule): EndRule => e;

export function B(
  id: string, name: string, latin: string, fam: string, size: Size, habs: string,
  cost: string, pts: number, cap: number, blurb: string, ab?: Ability, e?: EndRule,
): BirdDef {
  return { id, name, latin, fam, size, habs: [...habs].map((h) => HAB_CODE[h]), cost: parseCost(cost), pts, cap, blurb, ab, end: e };
}
