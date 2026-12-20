// The records of Long Night: each member keeps their own fastest escape and furthest wave, for every map and team size.
import { PHASE_OVER, type SvFrame } from './pack.ts';
import { SQUARE_MAP } from './layout.ts';
import { WIN_WAVE } from './waves.ts';

export const CREWS = [1, 2, 3, 4];
const KEY = 'nights';
const MAX_TIME = 864000;
// Joining later than this does not count as having played the night.
const JOIN_BY = 2;

// Nobody can be through ten waves sooner than this, so a shorter time was made up.
const MIN_ESCAPE = 1200;
// A new host may lead a run back a few seconds; a clock further back than this is another run.
const REWIND = 900;

// Times are in tenths of a second. `kills` goes with the fastest escape; `at` and `atKills` are the time and the kills of the furthest night. They tell one run from another.
export interface Best { time: number; kills: number; wave: number; at: number; atKills: number }
export type Nights = Record<string, Best>;
export interface Night { map: number; crew: number; won: boolean; time: number; wave: number; kills: number }
export interface NightRow { value: Nights; name: string; me: boolean }
export interface Entry { names: string[]; me: boolean; time: number; wave: number }

export interface NightStore {
  update(key: string, change: (old: unknown) => Nights): Promise<unknown>;
  list(q: { key: string }): Promise<Array<{ value: unknown; name: string; mine: boolean }>>;
}

const two = (n: number): string => String(n).padStart(2, '0');
export function clock(tenths: number): string {
  const secs = Math.floor(tenths / 10);
  const h = Math.floor(secs / 3600);
  const m = Math.floor(secs / 60) % 60;
  return `${h > 0 ? `${h}:${two(m)}` : m}:${two(secs % 60)}.${tenths % 10}`;
}

// Records go by the streets they were run on, so a map that is laid out anew starts a new list.
const LAYOUT: Record<number, number> = { [SQUARE_MAP]: 14 };
export const slotKey = (map: number, crew: number): string => `${LAYOUT[map] ?? map}-${crew}`;
const whole = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0);

// Anyone can write what they like under their own name, so every number is checked before it is shown or compared.
export function cleanNights(raw: unknown): Nights {
  const out: Nights = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [key, v] of Object.entries(raw).slice(0, 64)) {
    if (!/^\d{1,2}-[1-4]$/.test(key) || typeof v !== 'object' || v === null) continue;
    const r = v as Record<string, unknown>;
    const time = whole(r.time, MAX_TIME);
    out[key] = { time: time < MIN_ESCAPE ? 0 : time, kills: whole(r.kills, 999999), wave: whole(r.wave, 9999), at: whole(r.at, MAX_TIME), atKills: whole(r.atKills, 999999) };
  }
  return out;
}

export function addNight(old: Nights, n: Night): Nights {
  const key = slotKey(n.map, n.crew);
  const was = old[key] ?? { time: 0, kills: 0, wave: 0, at: 0, atKills: 0 };
  const faster = n.won && n.wave >= WIN_WAVE && n.time >= MIN_ESCAPE && (was.time === 0 || n.time < was.time);
  const further = n.wave > was.wave || (n.wave === was.wave && n.time < was.at);
  return { ...old, [key]: { ...was, ...(faster ? { time: n.time, kills: n.kills } : {}), ...(further ? { wave: n.wave, at: n.time, atKills: n.kills } : {}) } };
}

// Watches the frames of a run and hands over its result once, for somebody who was there from the start.
export class NightWatch {
  private there = false;
  private told = false;
  private wave = 0;
  private time = 0;

  step(map: number, f: SvFrame | null, slot: number): Night | null {
    if (!f) return null;
    const again = (f.wave === 0 && this.wave > 0) || f.time < this.time - REWIND;
    if (f.phase !== PHASE_OVER && (this.told || again)) {
      this.there = false;
      this.told = false;
    }
    this.wave = f.wave;
    this.time = f.time;
    const playing = f.players.some((p) => p.slot === slot);
    if (playing && f.wave <= JOIN_BY) this.there = true;
    if (f.phase !== PHASE_OVER || this.told) return null;
    this.told = true;
    if (!this.there || !playing || f.time <= 0 || f.wave < 1) return null;
    return { map, crew: Math.min(4, Math.max(1, f.crew)), won: f.won, time: f.time, wave: f.wave, kills: f.kills };
  }
}

// People who were in the same run hold the same numbers, so they share a line; a lone player never does.
function teams(rows: Array<{ id: string; name: string; me: boolean; time: number; wave: number }>): Entry[] {
  const by = new Map<string, Entry>();
  for (const r of rows) {
    const e = by.get(r.id) ?? { names: [], me: false, time: r.time, wave: r.wave };
    e.names.push(r.name);
    e.me ||= r.me;
    by.set(r.id, e);
  }
  return [...by.values()];
}

export function fastest(rows: NightRow[], map: number, crew: number): Entry[] {
  const got = rows.flatMap((r, i) => { const b = r.value[slotKey(map, crew)]; return b && b.time > 0 ? [{ id: crew === 1 ? String(i) : `${b.time}/${b.kills}`, name: r.name, me: r.me, time: b.time, wave: 0 }] : []; });
  return teams(got).sort((a, b) => a.time - b.time);
}

export function furthest(rows: NightRow[], map: number, crew: number): Entry[] {
  const got = rows.flatMap((r, i) => { const b = r.value[slotKey(map, crew)]; return b && b.wave > 0 ? [{ id: crew === 1 ? String(i) : `${b.wave}/${b.at}/${b.atKills}`, name: r.name, me: r.me, time: b.at, wave: b.wave }] : []; });
  return teams(got).sort((a, b) => b.wave - a.wave || a.time - b.time);
}

// Saves finished nights on the Space's storage, and keeps one that could not be sent for the next try.
export class NightLog {
  private waiting: Night[] = [];
  private busy = false;
  private last: NightRow[] = [];

  constructor(private readonly store: () => NightStore | null) {}

  add(n: Night): void {
    this.waiting.push(n);
  }

  async flush(): Promise<boolean> {
    const store = this.store();
    if (!store || this.busy || this.waiting.length === 0) return false;
    this.busy = true;
    const sending = this.waiting;
    this.waiting = [];
    try {
      await store.update(KEY, (old) => sending.reduce((all, n) => addNight(all, n), cleanNights(old)));
      return true;
    } catch {
      this.waiting = [...sending, ...this.waiting];
      return false;
    } finally {
      this.busy = false;
    }
  }

  // A list that cannot be read keeps the last one, so the rest of the leaderboard still shows.
  async board(): Promise<NightRow[]> {
    try {
      const rows = (await this.store()?.list({ key: KEY })) ?? [];
      this.last = rows.map((r) => ({ value: cleanNights(r.value), name: r.name, me: r.mine }));
    } catch {
      return this.last;
    }
    return this.last;
  }
}
