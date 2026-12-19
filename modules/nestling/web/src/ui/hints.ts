import { BIRDS } from '../data/index.ts';
import { welcomeCost } from '../rules/bonus.ts';
import { FOODS, HABS, type Hab } from '../rules/types.ts';
import type { PubView } from '../view.ts';
import { boardOf } from './types.ts';

// Marks show on your turn and while you wait, but not under a choice of yours or once your round is spent.
export function marksOn(v: PubView, me: number, hints: boolean): boolean {
  const p = v.pend;
  if (v.phase !== 'turn' || !hints) return false;
  if (p && p.seat === me && p.kind !== 'act') return false;
  return !(p?.seat !== me && (v.seats[me]?.turns ?? 1) === 0);
}

export function whyNot(v: PubView, me: number, c: number): string {
  const s = v.seats[me];
  const def = BIRDS[c];
  const open = def.habs.filter((hab: Hab) => s.board[HABS.indexOf(hab)].length < 4);
  if (open.length === 0) return 'its row is full';
  const cost = welcomeCost(def, boardOf(s), v.mods, v.disc[me], open[0]);
  const need = FOODS.reduce((n, f, i) => n + Math.max(0, (cost[f] ?? 0) - s.food[i]), 0);
  return need > 0 ? `needs ${need} more food` : 'needs more food';
}
