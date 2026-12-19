import { botAct, topOptions } from './bot.ts';
import { apply, waitingOn, type Act } from './game.ts';
import { breakdown } from './score.ts';
import type { Game } from './state.ts';

export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: readonly Level[] = ['easy', 'normal', 'hard'];

const EASY_SKILL = 0.3;
const CANDIDATES = 3;
const ROLLOUTS = 3;

// Plays the rest of a copy of the game with Normal bots and returns the seat's lead over the best other seat.
function lead(g: Game, seat: number, rnd: () => number): number {
  for (let guard = 0; guard < 3000 && g.phase !== 'over'; guard++) {
    const who = waitingOn(g);
    if (who.length === 0) break;
    const a = botAct(g, who[0], { rnd, skill: 1 });
    if (apply(g, a, who[0])) break;
    g.notes = [];
  }
  const totals = g.seats.map((_, i) => breakdown(g, i).total);
  const others = totals.filter((_, i) => i !== seat);
  return totals[seat] - Math.max(...others);
}

function guess(g: Game, rnd: () => number): Game {
  const c = structuredClone(g);
  for (let i = c.deck.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [c.deck[i], c.deck[j]] = [c.deck[j], c.deck[i]];
  }
  c.rs = Math.floor(rnd() * 4294967296) >>> 0;
  return c;
}

// Hard looks at the best few moves, plays each out a few times against a shuffled deck, and takes the one that leads most.
function hardAct(g: Game, seat: number, rnd: () => number): Act {
  const picks = topOptions(g, seat, { rnd, skill: 1 }, CANDIDATES);
  if (picks.length < 2) return picks[0] ?? botAct(g, seat, { rnd, skill: 1 });
  let best = picks[0];
  let bestScore = -Infinity;
  for (const a of picks) {
    let sum = 0;
    for (let k = 0; k < ROLLOUTS; k++) {
      const c = guess(g, rnd);
      if (apply(c, a, seat)) {
        sum = -Infinity;
        break;
      }
      c.notes = [];
      sum += lead(c, seat, rnd);
    }
    if (sum > bestScore) {
      bestScore = sum;
      best = a;
    }
  }
  return best;
}

// One decision for a seat at the given level.
export function levelAct(g: Game, seat: number, level: Level, rnd: () => number): Act {
  if (level === 'easy') return botAct(g, seat, { rnd, skill: EASY_SKILL });
  if (level === 'hard' && g.pend?.kind === 'act') return hardAct(g, seat, rnd);
  return botAct(g, seat, { rnd, skill: 1 });
}
