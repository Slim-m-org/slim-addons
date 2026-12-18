import { clamp } from './util.ts';

export interface Prefs { sfx: number; music: number; shake: number }
export interface Stats { matches: number; wins: number; rounds: number; kos: number; falls: number }

export const DEFAULT_PREFS: Prefs = { sfx: 0.8, music: 0.5, shake: 1 };
export const EMPTY_STATS: Stats = { matches: 0, wins: 0, rounds: 0, kos: 0, falls: 0 };

const SAVE_AFTER_MS = 1200;
const RETRY_MS = 5000;
const MAX_TRIES = 3;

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

export interface PrefsLink {
  load(): boolean;
  save(d: unknown): boolean;
}

// Keeps settings and lifetime stats on the server. Nothing is written until the server has answered `load`,
// so a server without saves is left alone and a slow answer is never overwritten with defaults.
export class PrefsStore {
  prefs: Prefs = { ...DEFAULT_PREFS };
  stats: Stats = { ...EMPTY_STATS };
  loaded = false;
  private dirty = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private tries = 0;
  private link: PrefsLink | null = null;

  constructor(private readonly onChange: () => void) {}

  attach(link: PrefsLink): void {
    this.link = link;
    link.load();
  }

  onSaved(d: unknown): void {
    const got = clean(d);
    if (!this.loaded) {
      // Anything changed before the answer came is newer than what was saved.
      if (!this.dirty) this.prefs = { ...this.prefs, ...got.prefs };
      this.stats = { ...this.stats, ...got.stats };
      this.loaded = true;
      this.onChange();
    }
    if (this.dirty) this.queue();
  }

  set(p: Partial<Prefs>): void {
    this.prefs = { ...this.prefs, ...p };
    this.touch();
  }

  addMatch(delta: Partial<Stats>): void {
    const s = { ...this.stats };
    for (const k of Object.keys(delta) as Array<keyof Stats>) s[k] += delta[k] ?? 0;
    this.stats = s;
    this.touch();
  }

  private touch(): void {
    this.dirty = true;
    this.onChange();
    this.queue();
  }

  private queue(): void {
    if (this.timer || !this.loaded) return;
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, SAVE_AFTER_MS);
  }

  flush(): void {
    if (!this.dirty || !this.loaded || !this.link) return;
    if (this.link.save({ v: 1, p: this.prefs, t: this.stats })) {
      this.dirty = false;
      this.tries = 0;
    } else if (++this.tries < MAX_TRIES) this.timer = setTimeout(() => { this.timer = null; this.flush(); }, RETRY_MS);
  }
}
