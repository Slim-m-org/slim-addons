// What a player keeps between games, on the Space's own storage (slim-m's docs/modules/web-app-storage.md).

export const COUNTS = ['games', 'wins', 'solved', 'drawn', 'points', 'fastest'] as const;
export type Career = Record<(typeof COUNTS)[number], number>;
export interface Ranked extends Career { name: string; me: boolean }

const KEY = 'career';
const MAX = 1e9;
const SEND_AFTER_MS = 15000;

export const emptyCareer = (): Career => ({ games: 0, wins: 0, solved: 0, drawn: 0, points: 0, fastest: 0 });

// Anyone can write what they like under their own name, so every number is checked before it is shown or added to.
export function cleanCareer(raw: unknown): Career {
  const out = emptyCareer();
  if (typeof raw !== 'object' || raw === null) return out;
  for (const k of COUNTS) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.min(MAX, Math.floor(v));
  }
  return out;
}

// `fastest` is the quickest solve in whole tenths of a second, so smaller is better and zero means none yet.
export function addCareer(old: Career, more: Career): Career {
  const out = { ...old };
  for (const k of COUNTS) if (k !== 'fastest') out[k] = Math.min(MAX, old[k] + more[k]);
  out.fastest = old.fastest && more.fastest ? Math.min(old.fastest, more.fastest) : old.fastest || more.fastest;
  return out;
}

// A game counts only for someone who was at the table while it was played, and a win needs points: nobody wins a game of zeros.
export function gameOutcome(scores: readonly number[], mine: number | undefined, played: boolean): { counted: boolean; won: boolean } {
  if (!played || mine === undefined) return { counted: false, won: false };
  const best = Math.max(...scores);
  return { counted: true, won: best > 0 && mine === best };
}

// Watching a turn you joined in the middle of is not playing it.
export function tookPart(phase: string, me: { watching: boolean } | undefined | null): boolean {
  return !!me && !me.watching && (phase === 'choose' || phase === 'draw' || phase === 'reveal');
}

export interface SharedStore {
  update(key: string, change: (old: unknown) => Career): Promise<{ value: Career }>;
  list(q: { key: string }): Promise<Array<{ value: unknown; name: string; mine: boolean }>>;
}

export function rank(rows: Ranked[]): Ranked[] {
  return rows.slice().sort((a, b) => b.wins - a.wins || b.points - a.points || b.solved - a.solved);
}

// Collects a session's numbers and adds them to the saved ones a few at a time.
export class Stats {
  private fresh = emptyCareer();
  private sentAt = 0;
  private busy = false;

  constructor(private readonly store: () => SharedStore | null) {}

  solved(points: number, tenths: number): void {
    this.fresh.solved++;
    this.fresh.points += points;
    if (tenths > 0 && (this.fresh.fastest === 0 || tenths < this.fresh.fastest)) this.fresh.fastest = tenths;
  }

  drawn(points: number, someoneSolved: boolean): void {
    if (someoneSolved) this.fresh.drawn++;
    this.fresh.points += points;
  }

  gameOver(won: boolean): void {
    this.fresh.games++;
    if (won) this.fresh.wins++;
  }

  // True when there was something to send and it was saved.
  async flush(nowMs: number, force = false): Promise<boolean> {
    const store = this.store();
    const some = COUNTS.some((k) => this.fresh[k] > 0);
    if (!store || this.busy || !some || (!force && nowMs - this.sentAt < SEND_AFTER_MS)) return false;
    this.busy = true;
    this.sentAt = nowMs;
    const sending = this.fresh;
    this.fresh = emptyCareer();
    try {
      await store.update(KEY, (old) => addCareer(cleanCareer(old), sending));
      return true;
    } catch {
      // Kept for the next try; a change that was saved but not answered can count twice.
      this.fresh = addCareer(sending, this.fresh);
      return false;
    } finally {
      this.busy = false;
    }
  }

  async board(): Promise<Ranked[] | null> {
    const store = this.store();
    if (!store) return null;
    const rows = await store.list({ key: KEY });
    return rank(rows.map((r) => ({ ...cleanCareer(r.value), name: r.name, me: r.mine })));
  }
}
