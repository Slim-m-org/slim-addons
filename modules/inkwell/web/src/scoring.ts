import { HINT_COST } from './consts.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

// The first correct guess earns the most; the last of the table still earns 40% of that, however many are playing.
export const FIRST_POINTS = 300;
export const LAST_SHARE = 0.4;
// Speed counts for more when few are guessing, because with one guesser the order cannot tell anyone apart.
export const SPEED_BASE = 100;
export const SPEED_SPREAD = 200;
// A drawing every guesser gets at once earns the drawer this many times the best single guess.
export const DRAWER_PEAK = 1.15;
// With one guesser the drawer must earn less than the guess, or both players always finish level.
export const peakFor = (guessers: number): number => Math.min(DRAWER_PEAK, 0.9 + 0.125 * (guessers - 1));
export const MIN_GUESS = 20;

export interface Breakdown { total: number; order: number; speed: number; hints: number; rank: number; of: number }

export const speedMax = (guessers: number): number => Math.round(SPEED_BASE + SPEED_SPREAD / Math.max(1, guessers));

// The most one guess can earn at this table size.
export const topGuess = (guessers: number): number => FIRST_POINTS + speedMax(guessers);

// Points for the place in the order of correct guesses, scaled to how many people are guessing.
export function orderPoints(rank: number, guessers: number): number {
  if (guessers <= 1) return FIRST_POINTS;
  const place = clamp(rank, 1, guessers);
  return Math.round(FIRST_POINTS * (1 - (1 - LAST_SHARE) * ((place - 1) / (guessers - 1))));
}

// The same score split into what the place earned, what a quick answer added, and what hints cost.
export function guessBreakdown(rank: number, guessers: number, timeFraction: number, hints: number): Breakdown {
  const order = orderPoints(rank, guessers);
  const speed = Math.round(speedMax(guessers) * clamp(timeFraction, 0, 1));
  const total = Math.max(MIN_GUESS, order + speed - hints * HINT_COST);
  return { total, order, speed, hints: order + speed - total, rank, of: guessers };
}

// The average guess when every place is won in no time: what a perfect drawing leaves the guessers.
function peakAverage(guessers: number): number {
  let sum = 0;
  for (let r = 1; r <= guessers; r++) sum += orderPoints(r, guessers) + speedMax(guessers);
  return sum / guessers;
}

// The drawer's turn is worth up to DRAWER_PEAK times the best single guess, in proportion to how well the guessers did.
export function drawerPoints(guessPoints: readonly number[], guessers: number): number {
  if (guessers <= 0 || guessPoints.length === 0) return 0;
  const earned = guessPoints.reduce((a, b) => a + b, 0) / (guessers * peakAverage(guessers));
  return Math.round(peakFor(guessers) * topGuess(guessers) * Math.min(1, earned));
}

export function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  const last = n % 10;
  if (last === 1) return `${n}st`;
  if (last === 2) return `${n}nd`;
  return last === 3 ? `${n}rd` : `${n}th`;
}

// One line a player can read: place, what it was worth, and what changed it.
export function explain(b: Breakdown): string {
  const parts = [`${ordinal(b.rank)} of ${b.of}: ${b.order}`];
  if (b.speed > 0) parts.push(`+${b.speed} speed`);
  if (b.hints > 0) parts.push(`-${b.hints} hints`);
  return parts.join(' ');
}

export const explainDrawer = (solved: number, guessers: number): string => (solved > 0 ? `${solved} of ${guessers} got it` : '');

// What each place earns for a table of this size, for the lobby and the rules sheet.
export function table(guessers: number): number[] {
  return Array.from({ length: Math.max(1, guessers) }, (_, i) => orderPoints(i + 1, guessers));
}
