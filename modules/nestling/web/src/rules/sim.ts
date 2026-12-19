import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { botAct } from './bot.ts';
import { apply, newGame, waitingOn, type Act } from './game.ts';
import { breakdown, placing, type Breakdown } from './score.ts';
import type { Game } from './state.ts';

export interface Result { g: Game; scores: Breakdown[]; winner: number; log: Array<{ a: Act; by: number }> }

// Plays a whole game with every seat run by the bot, and returns the finished table.
export function playBots(seed: number, players: number, rounds: number): Result {
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const roster = Array.from({ length: players }, (_, i) => ({ name: `Bot ${i + 1}`, bot: true }));
  const g = newGame({ seed, roster, rounds });
  const log: Array<{ a: Act; by: number }> = [];
  for (let guard = 0; guard < 5000 && g.phase !== 'over'; guard++) {
    const who = waitingOn(g);
    if (who.length === 0) throw new Error(`stuck at ${g.v}`);
    const by = who[0];
    const a = botAct(g, by, { rnd, skill: 1 });
    const err = apply(g, a, by);
    if (err) throw new Error(`bot move rejected: ${err} ${JSON.stringify(a)}`);
    log.push({ a, by });
    g.notes = [];
  }
  const scores = g.seats.map((_, i) => breakdown(g, i));
  const winner = placing(scores)[0];
  return { g, scores, winner, log };
}
