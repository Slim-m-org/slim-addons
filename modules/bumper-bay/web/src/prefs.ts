import { PrefsStore as SavedPrefs } from '../../../../web-shared/src/prefsstore.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface Prefs { sfx: number; music: number; shake: number }
export interface Stats { matches: number; wins: number; rounds: number; kos: number; falls: number }

export const DEFAULT_PREFS: Prefs = { sfx: 0.8, music: 0.5, shake: 1 };
export const EMPTY_STATS: Stats = { matches: 0, wins: 0, rounds: 0, kos: 0, falls: 0 };

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : null);

// The server hands back whatever an older or newer page wrote, so every field is checked on its own.
export function clean(raw: unknown): { prefs: Partial<Prefs>; stats: Partial<Stats> } {
  const out: { prefs: Partial<Prefs>; stats: Partial<Stats> } = { prefs: {}, stats: {} };
  if (typeof raw !== 'object' || raw === null) return out;
  const o = raw as Record<string, unknown>;
  const p = (typeof o.p === 'object' && o.p !== null ? o.p : {}) as Record<string, unknown>;
  const t = (typeof o.t === 'object' && o.t !== null ? o.t : {}) as Record<string, unknown>;
  const sfx = num(p.sfx, 0, 1);
  const music = num(p.music, 0, 1);
  const shake = num(p.shake, 0, 1);
  if (sfx !== null) out.prefs.sfx = sfx;
  if (music !== null) out.prefs.music = music;
  if (shake !== null) out.prefs.shake = shake;
  for (const k of ['matches', 'wins', 'rounds', 'kos', 'falls'] as const) {
    const v = num(t[k], 0, 1e7);
    if (v !== null) out.stats[k] = Math.floor(v);
  }
  return out;
}

export class PrefsStore extends SavedPrefs<Prefs, Stats> {
  constructor(onChange: () => void, defaults: Prefs = DEFAULT_PREFS) {
    super(onChange, defaults, EMPTY_STATS, clean);
  }

  addMatch(delta: Partial<Stats>): void {
    this.count((stats) => {
      const s = { ...stats };
      for (const k of Object.keys(delta) as Array<keyof Stats>) s[k] += delta[k] ?? 0;
      return s;
    });
  }
}
