import { PrefsStore as SavedPrefs } from '../../../../web-shared/src/prefsstore.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface Prefs { sfx: number; music: number; shake: number }
export interface Stats { games: number; wins: number; best: number; kills: number }

export const DEFAULT_PREFS: Prefs = { sfx: 0.8, music: 0.5, shake: 1 };
export const EMPTY_STATS: Stats = { games: 0, wins: 0, best: 0, kills: 0 };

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
  for (const k of ['games', 'wins', 'best', 'kills'] as const) {
    const v = num(t[k], 0, 1e7);
    if (v !== null) out.stats[k] = Math.floor(v);
  }
  return out;
}

export class PrefsStore extends SavedPrefs<Prefs, Stats> {
  constructor(onChange: () => void) {
    super(onChange, DEFAULT_PREFS, EMPTY_STATS, clean);
  }

  addGame(won: boolean, wave: number, kills: number): void {
    const s = this.stats;
    this.stats = { games: s.games + 1, wins: s.wins + (won ? 1 : 0), best: Math.max(s.best, wave), kills: s.kills + kills };
    this.touch();
  }
}
