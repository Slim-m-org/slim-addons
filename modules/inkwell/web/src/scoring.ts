import { GUESS_BASE, HINT_COST } from './consts.ts';
import { clamp } from './util.ts';

// A guess scores more the earlier it comes and the more ink the drawer still has; paid hints come off the top.
export function guessPoints(timeFraction: number, inkFraction: number, hints: number): number {
  const t = clamp(timeFraction, 0, 1);
  const ink = clamp(inkFraction, 0, 1);
  const raw = Math.round(GUESS_BASE * (0.35 + 0.65 * t) * (0.75 + 0.25 * ink));
  return Math.max(20, raw - hints * HINT_COST);
}

// The drawer earns for each person who got it, and more when most did and ink was saved.
export function drawerPoints(correct: number, guessers: number, inkFraction: number): number {
  if (correct <= 0 || guessers <= 0) return 0;
  const share = clamp(correct / guessers, 0, 1);
  return Math.round(40 * correct + 140 * share * clamp(inkFraction, 0, 1));
}
