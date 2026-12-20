import { TRACKS } from './trackdefs.ts';

export const COUNTS = ['races', 'wins', 'podiums', 'laps', 'turbos', 'spins', 'minutes'] as const;
// `best` holds lap times from before the faster karts and `fast` the ones set at the current speed; the two never mix.
export type Career = Record<(typeof COUNTS)[number], number> & { best: number[]; fast: number[] };
export interface Ranked { name: string; ms: number; me: boolean }

const KEY = 'career';
// The fast times live under a key of their own: a page from before them rewrites `career` without the field.
const FAST_KEY = 'career-fast';
const MAX = 1e9;
const SEND_AFTER_MS = 15000;

export const emptyCareer = (): Career => ({ races: 0, wins: 0, podiums: 0, laps: 0, turbos: 0, spins: 0, minutes: 0, best: TRACKS.map(() => -1), fast: TRACKS.map(() => -1) });

// Anyone can write what they like under their own name, so every number is checked before it is shown.
export function cleanCareer(raw: unknown): Career {
  const out = emptyCareer();
  if (typeof raw !== 'object' || raw === null) return out;
  const o = raw as Record<string, unknown>;
  for (const k of COUNTS) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.min(MAX, Math.floor(v));
  }
  for (const key of ['best', 'fast'] as const) {
    const list = o[key];
    if (!Array.isArray(list)) continue;
    out[key] = TRACKS.map((_, i) => {
      const v = (list as unknown[])[i];
      return typeof v === 'number' && Number.isFinite(v) && v > 1000 && v < 3600000 ? Math.floor(v) : -1;
    });
  }
  return out;
}

export function cleanFast(raw: unknown): number[] {
  const list = typeof raw === 'object' && raw !== null ? (raw as { fast?: unknown }).fast : null;
  return cleanCareer({ fast: list }).fast;
}

const withoutFast = (c: Career): Career => ({ ...c, fast: TRACKS.map(() => -1) });

export function addCareer(old: Career, more: Career): Career {
  const out: Career = { ...old, best: [...old.best], fast: [...old.fast] };
  for (const k of COUNTS) out[k] = Math.min(MAX, old[k] + more[k]);
  for (const key of ['best', 'fast'] as const) {
    more[key].forEach((b, i) => {
      if (b > 0 && (out[key][i] < 0 || b < out[key][i])) out[key][i] = b;
    });
  }
  return out;
}

export interface CareerStore {
  update(key: string, change: (old: unknown) => unknown): Promise<{ value: unknown }>;
  shared: {
    set(key: string, value: unknown): Promise<unknown>;
    list(q: { prefix?: string; key?: string }): Promise<Array<{ key: string; value: unknown; name: string; mine: boolean }>>;
  };
}

// Collects what a session did and adds it to the saved totals a few at a time.
export class Stats {
  private fresh = emptyCareer();
  private sentAt = 0;
  private busy = false;
  total: Career = emptyCareer();
  private fastKnown: number[] = emptyCareer().fast;

  constructor(private readonly store: () => CareerStore | null) {}

  raceDone(place: number, ms: number): void {
    this.fresh.races++;
    if (place === 1) this.fresh.wins++;
    if (place <= 3) this.fresh.podiums++;
    this.fresh.minutes += Math.round(ms / 60000);
  }

  // The lap time that beat this player's own record in the race that just ran, or -1.
  newBest = -1;

  startRace(): void { this.newBest = -1; }

  // `fast` is a lap run at the current top speed; a room held back to the old one saves to the old list.
  lap(track: number, ms: number, fast = false): void {
    const key = fast ? 'fast' : 'best';
    const prior = [this.total[key][track], this.fresh[key][track]].filter((b) => b > 0);
    if (ms > 1000 && (prior.length === 0 || ms < Math.min(...prior))) this.newBest = ms;
    this.fresh.laps++;
    if (ms > 1000 && (this.fresh[key][track] < 0 || ms < this.fresh[key][track])) this.fresh[key][track] = ms;
  }

  turbo(): void {
    this.fresh.turbos++;
  }

  spin(): void {
    this.fresh.spins++;
  }

  pending(): boolean {
    return COUNTS.some((k) => this.fresh[k] > 0) || this.fresh.best.some((b) => b > 0) || this.fresh.fast.some((b) => b > 0);
  }

  async flush(now: number, force = false): Promise<boolean> {
    const store = this.store();
    if (!store || this.busy || !this.pending() || (!force && now - this.sentAt < SEND_AFTER_MS)) return false;
    this.busy = true;
    this.sentAt = now;
    const sending = this.fresh;
    this.fresh = emptyCareer();
    try {
      const done = await store.update(KEY, (old) => withoutFast(addCareer(cleanCareer(old), withoutFast(sending))));
      this.total = cleanCareer(done.value);
      if (sending.fast.some((b) => b > 0)) {
        const fast = await store.update(FAST_KEY, (old) => ({ fast: addCareer({ ...emptyCareer(), fast: cleanFast(old) }, sending).fast }));
        this.total.fast = cleanFast(fast.value);
      } else this.total.fast = this.fastKnown;
      this.fastKnown = this.total.fast;
      for (const key of ['best', 'fast'] as const) {
        sending[key].forEach((b, i) => {
          if (b > 0 && b <= this.total[key][i]) void store.shared.set(`${key}/${i}`, { ms: b }).catch(() => undefined);
        });
      }
      return true;
    } catch {
      this.fresh = addCareer(this.fresh, sending);
      return false;
    } finally {
      this.busy = false;
    }
  }

  async load(): Promise<void> {
    const store = this.store();
    if (!store) return;
    try {
      const got = await store.update(KEY, (old) => withoutFast(cleanCareer(old)));
      const fast = await store.update(FAST_KEY, (old) => ({ fast: cleanFast(old) }));
      this.total = cleanCareer(got.value);
      this.total.fast = cleanFast(fast.value);
      this.fastKnown = this.total.fast;
    } catch {
      // No store on this server: the totals stay local to this page.
    }
  }

  // The board for the current karts: times from the older, slower ones are kept apart and never ranked against these.
  async records(track: number): Promise<Ranked[]> {
    const store = this.store();
    if (!store) return [];
    try {
      const rows = await store.shared.list({ key: `fast/${track}` });
      const out: Ranked[] = [];
      for (const r of rows) {
        const v = r.value as { ms?: unknown } | null;
        if (v && typeof v.ms === 'number' && Number.isFinite(v.ms) && v.ms > 1000 && v.ms < 3600000) out.push({ name: String(r.name).slice(0, 24), ms: Math.floor(v.ms), me: r.mine });
      }
      return out.sort((a, b) => a.ms - b.ms).slice(0, 5);
    } catch {
      return [];
    }
  }
}
