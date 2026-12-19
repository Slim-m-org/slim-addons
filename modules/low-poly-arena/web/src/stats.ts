// What a player keeps between matches, on the Space's own storage (slim-m's docs/modules/web-app-storage.md).

export const COUNTS = ['kills', 'bots', 'deaths', 'heads', 'wins', 'matches', 'minutes', 'nights'] as const;
export const BESTS = ['streak', 'longest', 'wave'] as const;
export type Career = Record<(typeof COUNTS)[number] | (typeof BESTS)[number], number>;
export interface Ranked extends Career { name: string; me: boolean }

const KEY = 'career';
const MAX = 1e9;
const SEND_AFTER_MS = 20000;

export const emptyCareer = (): Career => ({ kills: 0, bots: 0, deaths: 0, heads: 0, wins: 0, matches: 0, minutes: 0, nights: 0, streak: 0, longest: 0, wave: 0 });

// Anyone can write what they like under their own name, so every number is checked before it is shown or added to.
export function cleanCareer(raw: unknown): Career {
  const out = emptyCareer();
  if (typeof raw !== 'object' || raw === null) return out;
  for (const k of [...COUNTS, ...BESTS]) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.min(MAX, Math.floor(v));
  }
  return out;
}

export function addCareer(old: Career, more: Career): Career {
  const out = { ...old };
  for (const k of COUNTS) out[k] = Math.min(MAX, old[k] + more[k]);
  for (const k of BESTS) out[k] = Math.max(old[k], more[k]);
  return out;
}

export interface SharedStore {
  update(key: string, change: (old: unknown) => Career): Promise<{ value: Career }>;
  list(q: { key: string }): Promise<Array<{ value: unknown; name: string; mine: boolean }>>;
}

// Collects a session's numbers and adds them to the saved ones a few at a time.
export class Stats {
  private fresh = emptyCareer();
  private run = 0;
  private playedMs = 0;
  private sentAt = 0;
  private busy = false;
  // What the server held at the last look, and what is on its way there.
  private saved = emptyCareer();
  private flying = emptyCareer();
  // True once the server's number has been read, so a jump in it is not mistaken for kills just made.
  synced = false;

  constructor(private readonly store: () => SharedStore | null) {}

  kill(bot: boolean, head: boolean, metres: number): void {
    this.fresh[bot ? 'bots' : 'kills']++;
    if (head) this.fresh.heads++;
    this.run++;
    this.fresh.streak = Math.max(this.fresh.streak, this.run);
    this.fresh.longest = Math.max(this.fresh.longest, Math.floor(metres));
  }

  death(): void {
    this.fresh.deaths++;
    this.run = 0;
  }

  matchOver(won: boolean): void {
    this.fresh.matches++;
    if (won) this.fresh.wins++;
  }

  // A Long Night run ended: one more night played, and the furthest wave if it is a record.
  night(wave: number): void {
    this.fresh.nights++;
    this.fresh.wave = Math.max(this.fresh.wave, wave);
  }

  played(ms: number): void {
    this.playedMs += ms;
    const minutes = Math.floor(this.playedMs / 60000);
    this.fresh.minutes += minutes;
    this.playedMs -= minutes * 60000;
  }

  // True when there was something to send and it was saved.
  async flush(nowMs: number, force = false): Promise<boolean> {
    const store = this.store();
    const some = [...COUNTS, ...BESTS].some((k) => this.fresh[k] > 0);
    if (!store || this.busy || !some || (!force && nowMs - this.sentAt < SEND_AFTER_MS)) return false;
    this.busy = true;
    this.sentAt = nowMs;
    const sending = this.fresh;
    this.fresh = emptyCareer();
    this.flying = sending;
    try {
      const done = await store.update(KEY, (old) => addCareer(cleanCareer(old), sending));
      this.saved = cleanCareer(done.value);
      return true;
    } catch {
      // Kept for the next try; a change that was saved but not answered can count twice.
      this.fresh = addCareer(sending, this.fresh);
      return false;
    } finally {
      this.flying = emptyCareer();
      this.busy = false;
    }
  }

  // Everything this player has done, saved or not yet.
  lifetime(): Career {
    return addCareer(addCareer(this.saved, this.flying), this.fresh);
  }

  async board(): Promise<Ranked[] | null> {
    const store = this.store();
    if (!store) return null;
    const rows = await store.list({ key: KEY });
    this.synced = true;
    const mine = rows.find((r) => r.mine);
    if (mine) this.saved = cleanCareer(mine.value);
    return rows.map((r) => ({ ...cleanCareer(r.value), name: r.name, me: r.mine })).sort((a, b) => b.kills - a.kills || b.wins - a.wins || a.deaths - b.deaths || b.bots - a.bots);
  }
}
