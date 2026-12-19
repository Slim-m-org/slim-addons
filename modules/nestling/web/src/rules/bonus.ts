import { FOODS, HABS, SLOTS, type BirdDef, type BirdOn, type Cost, type Food, type Hab, type Mods, type Stock } from './types.ts';

export type ActionKind = 'forage' | 'nest' | 'study' | 'welcome';
export const ACTION_HAB: Record<ActionKind, Hab> = { forage: 'reeds', nest: 'heath', study: 'canopy', welcome: 'crag' };
const TABLE: Record<ActionKind, number[]> = {
  forage: [0, 0, 1, 1, 2],
  nest: [0, 0, 1, 1, 2],
  study: [0, 0, 1, 1, 1],
  welcome: [0, 0, 1, 1, 2],
};
export const BASE: Record<ActionKind, number> = { forage: 2, nest: 2, study: 2, welcome: 0 };

export function habCount(board: BirdOn[][], mods: Mods, hab: Hab): number {
  const n = board[HABS.indexOf(hab)].length;
  return mods.doubleHab === hab ? n * 2 : n;
}

export function habBonus(kind: ActionKind, board: BirdOn[][], mods: Mods): number {
  return TABLE[kind][Math.min(4, habCount(board, mods, ACTION_HAB[kind]))];
}

export function actionSize(kind: Exclude<ActionKind, 'welcome'>, board: BirdOn[][], mods: Mods): number {
  return BASE[kind] + habBonus(kind, board, mods) + mods[kind];
}

export const costTotal = (c: Cost): number => (c.seed ?? 0) + (c.berry ?? 0) + (c.grub ?? 0) + (c.fish ?? 0) + (c.a ?? 0);

// What a bird costs to place in a row, after the row's own price, crag birds and the weather.
export function welcomeCost(def: BirdDef, board: BirdOn[][], mods: Mods, disc: number, hab: Hab): Cost {
  const cost: Cost = { ...def.cost };
  const used = board[HABS.indexOf(hab)].length;
  if (used >= 2) cost.a = (cost.a ?? 0) + 1;
  let off = habBonus('welcome', board, mods) + (disc > 0 ? mods.discount : 0);
  while (off > 0 && costTotal(cost) > 0) {
    if ((cost.a ?? 0) > 0) cost.a = (cost.a ?? 0) - 1;
    else {
      const f = FOODS.filter((x) => (cost[x] ?? 0) > 0).sort((p, q) => (cost[q] ?? 0) - (cost[p] ?? 0))[0];
      cost[f] = (cost[f] ?? 0) - 1;
    }
    off--;
  }
  for (const k of Object.keys(cost) as Array<keyof Cost>) if (!cost[k]) delete cost[k];
  return cost;
}

export const stockArray = (s: Stock): number[] => FOODS.map((f) => s[f]);

export function validPay(cost: Cost, pay: number[], food: Stock): boolean {
  if (pay.length !== FOODS.length || pay.some((n) => !Number.isInteger(n) || n < 0)) return false;
  let spare = 0;
  for (let i = 0; i < FOODS.length; i++) {
    const f = FOODS[i];
    if (pay[i] > food[f] || pay[i] < (cost[f] ?? 0)) return false;
    spare += pay[i] - (cost[f] ?? 0);
  }
  return spare === (cost.a ?? 0);
}

// The cheapest sensible payment: specific foods first, then wild slots from the food held most.
export function defaultPay(cost: Cost, food: Stock): number[] | null {
  const pay = FOODS.map((f) => cost[f] ?? 0);
  if (FOODS.some((f, i) => pay[i] > food[f])) return null;
  for (let k = 0; k < (cost.a ?? 0); k++) {
    let best = -1;
    let most = 0;
    FOODS.forEach((f, i) => {
      const left = food[f] - pay[i];
      if (left > most) {
        most = left;
        best = i;
      }
    });
    if (best < 0) return null;
    pay[best]++;
  }
  return pay;
}

export const canAfford = (cost: Cost, food: Stock): boolean => defaultPay(cost, food) !== null;
export const slotsLeft = (board: BirdOn[][], hab: Hab): number => SLOTS - board[HABS.indexOf(hab)].length;
export const foodOf = (i: number): Food => FOODS[i];
