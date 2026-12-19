import type { Loaded } from './save.ts';
import type { Table } from './table.ts';

// `gen` counts the games this group has started, so a new game at move 2 beats an older one at move 30.
export interface Cand { tid: string; v: number; gen?: number }

// Who has the true table is decided by one path, before the new host says or accepts anything.
export interface Claim { until: number; resent: boolean; started: boolean; best: Cand | null; hid: Map<string, boolean> }

export function newer(a: Cand, b: Cand | null): boolean {
  if (!b) return true;
  const ga = a.gen ?? 0;
  const gb = b.gen ?? 0;
  return a.tid === b.tid || ga === gb ? a.v > b.v : ga > gb;
}

// The newest copy wins by move number: the table this page holds, or the save. `behind` is how many moves the winner lacks.
export function decide(t: Table, best: Cand | null, got: Loaded | null, make: (tid: string) => Table): { table: Table | null; behind: number } {
  if (!best) return { table: t, behind: 0 };
  const ownV = t.g ? t.g.v : -1;
  if (t.g && t.tid === best.tid && ownV >= (got?.v ?? -1)) return { table: t, behind: best.v - ownV };
  if (got) {
    const nt = make(got.tid);
    if (nt.resume(got.cfg, got.log, got.tid, got.settings)) return { table: nt, behind: best.v - got.v };
  }
  return t.g ? { table: t, behind: best.v - ownV } : { table: null, behind: 0 };
}
