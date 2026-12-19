import { FINISH_GRACE_MS } from './consts.ts';

export interface EndRow { name: string; bot: boolean; finishMs: number; present: boolean }
export interface EndClock { seconds: number; waiting: string[] }

// Once anyone crosses the line the host gives everyone else a fixed time; this is what is left of it and who it is still waiting for.
export function endClock(rows: readonly EndRow[], clockMs: number): EndClock | null {
  const done = rows.filter((r) => r.finishMs >= 0).map((r) => r.finishMs);
  if (done.length === 0) return null;
  const waiting = rows.filter((r) => !r.bot && r.present && r.finishMs < 0).map((r) => r.name);
  if (waiting.length === 0) return null;
  const left = Math.min(...done) + FINISH_GRACE_MS - clockMs;
  return { seconds: Math.max(0, Math.ceil(left / 1000)), waiting };
}

export function endText(c: EndClock, mine: boolean): string {
  if (mine) return `Race ends in ${c.seconds}s`;
  const shown = c.waiting.slice(0, 2).join(', ');
  const more = c.waiting.length > 2 ? ` +${c.waiting.length - 2}` : '';
  return `Waiting for ${shown}${more}  ${c.seconds}s`;
}
