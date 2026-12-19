import type { Tally } from './awards.ts';
import { MAX_PLAYERS } from './consts.ts';
import type { Carry } from './wire.ts';

// The words handed to a new host stay inside a frame together with the tallies.
const USED_BYTES = 1200;

export function packCarry(turn: number, points: readonly number[], used: ReadonlySet<string>, tally: ReadonlyMap<string, Tally>, seated: (id: string) => boolean): Carry {
  const words: string[] = [];
  let bytes = 0;
  for (const w of [...used].reverse()) {
    bytes += new TextEncoder().encode(w).length + 4;
    if (bytes > USED_BYTES) break;
    words.unshift(w);
  }
  const rows = [...tally]
    .filter(([id]) => seated(id))
    .slice(0, MAX_PLAYERS)
    .map(([id, t]): Carry['tally'][number] => [id, t.solves, t.firsts, t.drawn, t.guessPts, t.drawPts, t.bestMs]);
  return { turn, points: points.slice(), used: words, tally: rows };
}

export function unpackTally(rows: Carry['tally']): Map<string, Tally> {
  return new Map(rows.map(([id, solves, firsts, drawn, guessPts, drawPts, bestMs]) => [id, { solves, firsts, drawn, guessPts, drawPts, bestMs }]));
}
