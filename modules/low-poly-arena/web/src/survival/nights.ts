// The records of Long Night: each member keeps their own fastest escape and furthest wave, for every map and team size.
import { PHASE_OVER, type SvFrame } from './pack.ts';
import { WIN_WAVE } from './waves.ts';

export const CREWS = [1, 2, 3, 4];
const KEY = 'nights';
const MAX_TIME = 864000;
// Joining later than this does not count as having played the night.
const JOIN_BY = 2;

// Times are in tenths of a second; `at` is how long the run of the furthest wave took, which tells its team mates apart from others.
export interface Best { time: number; wave: number; at: number }
export type Nights = Record<string, Best>;
export interface Night { map: number; crew: number; won: boolean; time: number; wave: number }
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

const slotKey = (map: number, crew: number): string => `${map}-${crew}`;
const whole = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0);

// Anyone can write what they like under their own name, so every number is checked before it is shown or compared.
export function cleanNights(raw: unknown): Nights {
  const out: Nights = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [key, v] of Object.entries(raw).slice(0, 64)) {
    if (!/^\d{1,2}-[1-4]$/.test(key) || typeof v !== 'object' || v === null) continue;
    const r = v as Record<string, unknown>;
    out[key] = { time: whole(r.time, MAX_TIME), wave: whole(r.wave, 9999), at: whole(r.at, MAX_TIME) };
  }
  return out;
}

export function addNight(old: Nights, n: Night): Nights {
  const key = slotKey(n.map, n.crew);
  const was = old[key] ?? { time: 0, wave: 0, at: 0 };
  const time = n.won && n.wave >= WIN_WAVE && n.time > 0 && (was.time === 0 || n.time < was.time) ? n.time : was.time;
  const further = n.wave > was.wave;
  return { ...old, [key]: { time, wave: further ? n.wave : was.wave, at: further ? n.time : was.at } };
}

// Watches the frames of a run and hands over its result once, for somebody who was there from the start.
export class NightWatch {
  private there = false;
  private told = false;
  private wave = 0;

  step(map: number, f: SvFrame | null, slot: number): Night | null {
    if (!f) return null;
    if (f.phase !== PHASE_OVER && (this.told || f.wave < this.wave)) {
      this.there = false;
      this.told = false;
    }
    this.wave = f.wave;
    const playing = f.players.some((p) => p.slot === slot);
    if (playing && f.wave <= JOIN_BY) this.there = true;
    if (f.phase !== PHASE_OVER || this.told) return null;
    this.told = true;
    if (!this.there || !playing || f.time <= 0 || f.wave < 1) return null;
    return { map, crew: Math.min(4, Math.max(1, f.crew)), won: f.won, time: f.time, wave: f.wave };
  }
}

// People who were in the same run hold the same numbers, so they share a line.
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
  const got = rows.flatMap((r) => { const b = r.value[slotKey(map, crew)]; return b && b.time > 0 ? [{ id: String(b.time), name: r.name, me: r.me, time: b.time, wave: 0 }] : []; });
  return teams(got).sort((a, b) => a.time - b.time);
}

export function furthest(rows: NightRow[], map: number, crew: number): Entry[] {
  const got = rows.flatMap((r) => { const b = r.value[slotKey(map, crew)]; return b && b.wave > 0 ? [{ id: `${b.wave}/${b.at}`, name: r.name, me: r.me, time: b.at, wave: b.wave }] : []; });
  return teams(got).sort((a, b) => b.wave - a.wave || a.time - b.time);
}

// Saves finished nights on the Space's storage, and keeps one that could not be sent for the next try.
export class NightLog {
  private waiting: Night[] = [];
  private busy = false;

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
      await store.update(KEY, (old) => sending.reduce(addNight, cleanNights(old)));
      return true;
    } catch {
      this.waiting = [...sending, ...this.waiting];
      return false;
    } finally {
      this.busy = false;
    }
  }

  async board(): Promise<NightRow[]> {
    const rows = (await this.store()?.list({ key: KEY })) ?? [];
    return rows.map((r) => ({ value: cleanNights(r.value), name: r.name, me: r.mine }));
  }
}
