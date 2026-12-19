import { DEFAULT_HANDLING } from './controls.ts';
import { cleanKeymap } from './input.ts';
import type { Keymap } from './input.ts';
import * as C from './consts.ts';
import { isNum } from './util.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface Prefs {
  sfx: number;
  music: number;
  shake: number;
  das: number;
  tdas: number;
  arr: number;
  sdf: number;
  ghost: boolean;
  target: number;
  theme: 'auto' | 'dark' | 'light';
  keys: Keymap;
}

export interface Stats { rounds: number; wins: number; lines: number; pieces: number; matches: number }

// What the space's board shows for one player: their best in each mode, and their versus record.
export interface Best { race: number; timed: number; coop: number; wins: number; matches: number }

export const DEFAULT_PREFS: Prefs = {
  sfx: 0.8, music: 0.5, shake: 1, das: DEFAULT_HANDLING.das * 1000, tdas: DEFAULT_HANDLING.tdas * 1000, arr: DEFAULT_HANDLING.arr * 1000, sdf: DEFAULT_HANDLING.sdf,
  ghost: true, target: C.TARGET_RANDOM, theme: 'auto', keys: cleanKeymap(null),
};
export const EMPTY_STATS: Stats = { rounds: 0, wins: 0, lines: 0, pieces: 0, matches: 0 };
export const EMPTY_BEST: Best = { race: 0, timed: 0, coop: 0, wins: 0, matches: 0 };

export interface StoreApi {
  get(key: string): Promise<{ value: unknown; version: number }>;
  set(key: string, value: unknown): Promise<number>;
  shared: {
    update(key: string, change: (old: unknown) => unknown): Promise<unknown>;
    list(opts?: { key?: string }): Promise<Array<{ key: string; value: unknown; name: string; mine: boolean }>>;
  };
  limits: { shared?: boolean } | null;
}

const num = (v: unknown, lo: number, hi: number): number | null => (isNum(v) ? clamp(v, lo, hi) : null);

// The server hands back whatever an older or newer page wrote, so every field is checked on its own.
export function cleanPrefs(raw: unknown): Partial<Prefs> {
  if (typeof raw !== 'object' || raw === null) return {};
  const o = raw as Record<string, unknown>;
  const out: Partial<Prefs> = {};
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K] | null): void => { if (v !== null) out[k] = v; };
  set('sfx', num(o.sfx, 0, 1));
  set('music', num(o.music, 0, 1));
  set('shake', num(o.shake, 0, 1));
  set('das', num(o.das, 40, 400));
  set('tdas', num(o.tdas, 80, 500));
  set('arr', num(o.arr, 0, 100));
  set('sdf', num(o.sdf, 2, 60));
  set('target', num(o.target, 0, C.TARGET_NAMES.length - 1));
  if (typeof o.ghost === 'boolean') out.ghost = o.ghost;
  if (o.theme === 'auto' || o.theme === 'dark' || o.theme === 'light') out.theme = o.theme;
  if (o.keys !== undefined) out.keys = cleanKeymap(o.keys);
  return out;
}

export function cleanStats(raw: unknown): Stats {
  const out = { ...EMPTY_STATS };
  if (typeof raw !== 'object' || raw === null) return out;
  const o = raw as Record<string, unknown>;
  for (const k of Object.keys(out) as Array<keyof Stats>) out[k] = Math.floor(num(o[k], 0, 1e8) ?? 0);
  return out;
}

export function cleanBest(raw: unknown): Best {
  const out = { ...EMPTY_BEST };
  if (typeof raw !== 'object' || raw === null) return out;
  const o = raw as Record<string, unknown>;
  for (const k of Object.keys(out) as Array<keyof Best>) out[k] = Math.floor(num(o[k], 0, 1e9) ?? 0);
  return out;
}

// What the board will show: other pages wrote these, and nothing server side checks them, so impossible results are dropped.
export const LIMITS = { raceMinMs: 12000, raceMaxMs: 3600000, timedMax: 250000, coopMax: 500000 };

export function plausible(b: Best): Best {
  const out = { ...b };
  if (out.race < LIMITS.raceMinMs || out.race > LIMITS.raceMaxMs) out.race = 0;
  if (out.timed > LIMITS.timedMax) out.timed = 0;
  if (out.coop > LIMITS.coopMax) out.coop = 0;
  if (out.wins > out.matches) out.wins = out.matches;
  return out;
}

const SAVE_AFTER_MS = 1200;

const plus = (a: Stats, b: Partial<Stats>): Stats => {
  const out = { ...a };
  for (const k of Object.keys(b) as Array<keyof Stats>) out[k] += b[k] ?? 0;
  return out;
};

export class PrefsStore {
  prefs: Prefs = { ...DEFAULT_PREFS, keys: cleanKeymap(null) };
  stats: Stats = { ...EMPTY_STATS };
  best: Best = { ...EMPTY_BEST };
  loaded = false;
  private dirty = false;
  private unsaved: Partial<Stats> = {};
  private timer: ReturnType<typeof setTimeout> | null = null;
  private api: StoreApi | null = null;

  constructor(private readonly onChange: () => void) {}

  async attach(api: StoreApi): Promise<void> {
    this.api = api;
    try {
      const [p, s, b] = await Promise.all([api.get('prefs'), api.get('stats'), api.get('best')]);
      if (!this.dirty) this.prefs = { ...this.prefs, ...cleanPrefs(p.value) };
      this.stats = plus(cleanStats(s.value), this.unsaved);
      this.best = cleanBest(b.value);
    } catch {
      this.api = null;
    }
    this.loaded = true;
    this.onChange();
    if (this.dirty) this.queue();
  }

  set(p: Partial<Prefs>): void {
    this.prefs = { ...this.prefs, ...p };
    this.touch();
  }

  addStats(delta: Partial<Stats>): void {
    this.stats = plus(this.stats, delta);
    this.unsaved = plus({ ...EMPTY_STATS, ...this.unsaved }, delta);
    this.touch();
  }

  // A better result goes to the space's board; a worse one changes nothing.
  async record(mode: number, value: number, won: boolean): Promise<void> {
    const b = { ...this.best };
    if (mode === C.MODE_RACE && value > 0 && (b.race === 0 || value < b.race)) b.race = value;
    if (mode === C.MODE_TIMED && value > b.timed) b.timed = value;
    if (mode === C.MODE_COOP && value > b.coop) b.coop = value;
    if (mode === C.MODE_VERSUS) {
      b.matches++;
      if (won) b.wins++;
    }
    if (JSON.stringify(b) === JSON.stringify(this.best)) return;
    this.best = b;
    this.onChange();
    try {
      await this.api?.shared.update('best', (old) => merge(cleanBest(old), b));
    } catch {
      // The board is a nicety; the page keeps working without it.
    }
  }

  private touch(): void {
    this.dirty = true;
    this.onChange();
    this.queue();
  }

  private queue(): void {
    if (this.timer || !this.loaded) return;
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, SAVE_AFTER_MS);
  }

  async flush(): Promise<void> {
    if (!this.dirty || !this.loaded || !this.api) return;
    this.dirty = false;
    const sent = this.unsaved;
    this.unsaved = {};
    try {
      await Promise.all([this.api.set('prefs', this.prefs), this.api.set('stats', this.stats)]);
    } catch {
      this.dirty = true;
      this.unsaved = plus({ ...EMPTY_STATS, ...sent }, this.unsaved);
    }
  }
}

// What is already on the board wins for a time or score only when this one is better.
function merge(old: Best, mine: Best): Best {
  return {
    race: old.race === 0 || (mine.race > 0 && mine.race < old.race) ? mine.race : old.race,
    timed: Math.max(old.timed, mine.timed),
    coop: Math.max(old.coop, mine.coop),
    wins: Math.max(old.wins, mine.wins),
    matches: Math.max(old.matches, mine.matches),
  };
}
