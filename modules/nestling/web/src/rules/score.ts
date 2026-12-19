import { BIRDS } from '../data/index.ts';
import { GOALS, PRIVATE } from '../data/season.ts';
import { costTotal } from './bonus.ts';
import type { Game, Seat } from './state.ts';
import { HABS, type BirdDef, type EndRule, type PrivDef, type Tiers } from './types.ts';

const birds = (s: Seat): Array<{ d: BirdDef; eggs: number; h: number }> =>
  s.board.flatMap((row, h) => row.map((b) => ({ d: BIRDS[b.c], eggs: b.eggs, h })));

const kinds = (s: Seat): number => new Set(birds(s).map((b) => b.d.fam)).size;
const foodTotal = (s: Seat): number => s.food.seed + s.food.berry + s.food.grub + s.food.fish;
const fullNests = (s: Seat): number => birds(s).filter((b) => b.d.cap > 0 && b.eggs >= b.d.cap).length;
const eggsAll = (s: Seat): number => birds(s).reduce((n, b) => n + b.eggs, 0);

export function goalValue(id: string, s: Seat): number {
  const hab = HABS.indexOf(id as never);
  if (hab >= 0) return s.board[hab].length;
  switch (id) {
    case 'eggs': return eggsAll(s);
    case 'small': return birds(s).filter((b) => b.d.size === 'S').length;
    case 'large': return birds(s).filter((b) => b.d.size === 'L').length;
    case 'families': return kinds(s);
    case 'full': return fullNests(s);
    case 'pantry': return foodTotal(s);
    case 'cheap': return birds(s).filter((b) => costTotal(b.d.cost) <= 2).length;
    case 'points': return birds(s).reduce((n, b) => n + b.d.pts, 0);
    default: return 0;
  }
}

export function privValue(id: string, s: Seat): number {
  switch (id) {
    case 'sweep': return s.board.filter((r) => r.length > 0).length;
    case 'clan': return birds(s).length;
    case 'nests': return eggsAll(s);
    case 'giants': return birds(s).filter((b) => b.d.size === 'L').length;
    case 'tiny': return birds(s).filter((b) => b.d.size === 'S').length;
    case 'row': return Math.max(0, ...s.board.map((r) => r.length));
    case 'larder': return foodTotal(s);
    case 'cheap': return birds(s).filter((b) => costTotal(b.d.cost) <= 2).length;
    case 'dear': return birds(s).filter((b) => costTotal(b.d.cost) >= 3).length;
    case 'kinds': return kinds(s);
    case 'full': return fullNests(s);
    case 'big': return birds(s).filter((b) => b.d.pts >= 4).length;
    default: return 0;
  }
}

export const tiersOf = (def: PrivDef, rounds: number): Tiers => (rounds >= 5 && def.full ? def.full : def.tiers);

export const tierText = (def: PrivDef, rounds: number): string => tiersOf(def, rounds).map(([n, p]) => `${n}+ = ${p} ${p === 1 ? 'point' : 'points'}`).join(', ');

export function privPoints(id: string, s: Seat, rounds = 4): number {
  const def = PRIVATE.find((p) => p.id === id);
  if (!def) return 0;
  const v = privValue(id, s);
  let pts = 0;
  for (const [min, p] of tiersOf(def, rounds)) if (v >= min) pts = p;
  return pts;
}

const END_CAP = 8;

export function endPoints(rule: EndRule, s: Seat, def: BirdDef): number {
  const all = birds(s);
  let n = 0;
  switch (rule.e) {
    case 'row': n = s.board[HABS.indexOf(rule.hab)].length * rule.each; break;
    case 'size': n = all.filter((b) => b.d.size === rule.size).length * rule.each; break;
    case 'family': n = all.filter((b) => b.d.fam === def.fam && b.d.id !== def.id).length * rule.each; break;
    case 'habs': n = s.board.filter((r) => r.length > 0).length * rule.each; break;
    case 'food': n = Math.floor(foodTotal(s) / rule.per) * rule.each; break;
    case 'eggsRow': n = Math.floor(s.board[HABS.indexOf(rule.hab)].reduce((x, b) => x + b.eggs, 0) / rule.per); break;
    case 'full': n = fullNests(s) * rule.each; break;
    case 'cheap': n = all.filter((b) => costTotal(b.d.cost) <= 2).length * rule.each; break;
  }
  return Math.min(END_CAP, n);
}

export interface Breakdown { birds: number; eggs: number; end: number; goals: number; priv: number; bonus: number; total: number; food: number }

export function breakdown(g: Game, idx: number): Breakdown {
  const s = g.seats[idx];
  const all = birds(s);
  const b = all.reduce((n, x) => n + x.d.pts, 0);
  const eggs = eggsAll(s);
  const end = all.reduce((n, x) => n + (x.d.end ? endPoints(x.d.end, s, x.d) : 0), 0);
  const priv = s.goal ? privPoints(s.goal, s, g.rounds) : 0;
  return { birds: b, eggs, end, goals: s.goalPts, priv, bonus: s.bonus, total: b + eggs + end + s.goalPts + priv + s.bonus, food: foodTotal(s) };
}

const keyOf = (b: Breakdown): number[] => [b.total, b.eggs, b.food];

// The same place only when the total, the eggs and the food left are all equal.
export const sameRank = (a: Breakdown, b: Breakdown): boolean => keyOf(a).every((n, i) => n === keyOf(b)[i]);

// Place numbers for seats already in order: equal scores share a number.
export function ranks(scores: Breakdown[], order: number[]): number[] {
  const out: number[] = [];
  order.forEach((seat, k) => out.push(k > 0 && sameRank(scores[seat], scores[order[k - 1]]) ? out[k - 1] : k + 1));
  return out;
}

// Seats best first: points, then eggs on birds, then food left.
export function placing(scores: Breakdown[]): number[] {
  return scores.map((_, i) => i).sort((a, b) => {
    const [x, y] = [keyOf(scores[a]), keyOf(scores[b])];
    return y.reduce((d, n, i) => d || n - x[i], 0);
  });
}

// Award points for a public goal: 5, 3 and 1 for the top three, ties share what they cover.
export function awardGoal(g: Game, id: string): number[] {
  const vals = g.seats.map((s) => goalValue(id, s));
  const prize = [5, 3, 1];
  const out = vals.map(() => 0);
  const order = [...new Set(vals)].filter((v) => v > 0).sort((a, b) => b - a);
  let place = 0;
  for (const v of order) {
    const who = vals.map((x, i) => (x === v ? i : -1)).filter((i) => i >= 0);
    const pool = prize.slice(place, place + who.length).reduce((a, b) => a + b, 0);
    for (const i of who) out[i] = Math.floor(pool / who.length);
    place += who.length;
    if (place >= prize.length) break;
  }
  return out;
}

export const goalName = (id: string): string => GOALS.find((x) => x.id === id)?.name ?? id;
