import { BIRD_INDEX } from '../src/data/index.ts';
import { dec, emit, resolve, run } from '../src/rules/effects.ts';
import { apply, newGame, settle } from '../src/rules/game.ts';
import { HABS, type Fx } from '../src/rules/types.ts';
import type { Game, Job } from '../src/rules/state.ts';

export const idx = (id: string): number => {
  const i = BIRD_INDEX.get(id);
  if (i === undefined) throw new Error(`no bird ${id}`);
  return i;
};

// A table past setup, with empty boards and hands, so a test places exactly what it needs.
export function table(players = 2, rounds = 4, seed = 11): Game {
  const g = newGame({ seed, roster: Array.from({ length: players }, (_, i) => ({ name: `P${i}`, bot: false })), rounds });
  for (let i = 0; i < players; i++) apply(g, { t: 'k', s: i, i: 0 }, i);
  for (const s of g.seats) {
    s.hand = [];
    s.board = HABS.map(() => []);
    s.food = { seed: 0, berry: 0, grub: 0, fish: 0 };
  }
  g.weather = g.weather.map(() => 'settled');
  g.fired = [];
  g.pend = null;
  return g;
}

export function put(g: Game, seat: number, hab: string, id: string, eggs = 0): [number, number] {
  const h = HABS.indexOf(hab as never);
  g.seats[seat].board[h].push({ c: idx(id), eggs });
  return [h, g.seats[seat].board[h].length - 1];
}

// Runs one effect as if a bird of that seat had triggered it.
export function fire(g: Game, seat: number, fx: Fx, at: [number, number] | null = null): void {
  const job: Job = { o: seat, b: at, fx };
  g.q.push(job);
  run(g);
}

export const choose = (g: Game, v: number): void => resolve(g, v);
export { dec, emit, run, settle };

// Reads the waiting decision through a call, so the type checker does not narrow it from an earlier assertion.
export const pend = (g: Game): Game['pend'] => g.pend;

// Puts the table at the start of someone's turn, with whatever the test set up on the boards kept.
export function startTurn(g: Game): Game {
  g.phase = 'turn';
  g.pend = { seat: g.active, kind: 'act', opts: [] };
  g.open = false;
  for (const s of g.seats) s.turns = 4;
  return g;
}
