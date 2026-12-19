import { FINISH_GRACE_MS } from './consts.ts';

export interface EndRow { name: string; bot: boolean; finishMs: number; present: boolean }
export interface EndClock { seconds: number; waiting: string[] }

// Once anyone crosses the line the race has an end time: the host's own when it says one, else the fixed grace after the first finish.
export function endClock(rows: readonly EndRow[], clockMs: number, endsAt = -1): EndClock | null {
  const done = rows.filter((r) => r.finishMs >= 0).map((r) => r.finishMs);
  if (done.length === 0) return null;
  const waiting = rows.filter((r) => !r.bot && r.present && r.finishMs < 0).map((r) => r.name);
  const known = endsAt >= 0;
  if (waiting.length === 0 && !known) return null;
  const left = (known ? endsAt : Math.min(...done) + FINISH_GRACE_MS) - clockMs;
  return { seconds: Math.max(0, Math.ceil(left / 1000)), waiting };
}

export function endText(c: EndClock, mine: boolean): string {
  if (mine || c.waiting.length === 0) return `Race ends in ${c.seconds}s`;
  const shown = c.waiting.slice(0, 2).join(', ');
  const more = c.waiting.length > 2 ? ` +${c.waiting.length - 2}` : '';
  return `Waiting for ${shown}${more}  ${c.seconds}s`;
}
