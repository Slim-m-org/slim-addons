export interface Tally { solves: number; firsts: number; drawn: number; guessPts: number; drawPts: number; bestMs: number }
export type AwardKind = 'artist' | 'eye' | 'first' | 'fast';
export type Award = [AwardKind, string, number];

export const emptyTally = (): Tally => ({ solves: 0, firsts: 0, drawn: 0, guessPts: 0, drawPts: 0, bestMs: 0 });

// The player ahead on one measure; a tie goes to nobody, so an award is never a coin toss.
function leader(t: ReadonlyMap<string, Tally>, value: (x: Tally) => number, lowWins = false): [string, number] | null {
  let best: [string, number] | null = null;
  let tied = false;
  for (const [id, x] of t) {
    const v = value(x);
    if (v <= 0) continue;
    if (!best || (lowWins ? v < best[1] : v > best[1])) {
      best = [id, v];
      tied = false;
    } else if (v === best[1]) tied = true;
  }
  return best && !tied ? best : null;
}

export function awards(t: ReadonlyMap<string, Tally>): Award[] {
  const out: Award[] = [];
  const add = (kind: AwardKind, r: [string, number] | null): void => {
    if (r) out.push([kind, r[0], r[1]]);
  };
  add('artist', leader(t, (x) => x.drawPts));
  add('eye', leader(t, (x) => x.solves));
  add('first', leader(t, (x) => x.firsts));
  add('fast', leader(t, (x) => x.bestMs, true));
  return out;
}
