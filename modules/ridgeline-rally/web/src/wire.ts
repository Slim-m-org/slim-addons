import { MAX_RACERS } from './consts.ts';
import { clamp } from './util.ts';

export const FLAG_DRIFT_L = 1;
export const FLAG_DRIFT_R = 2;
export const FLAG_BOOST = 4;
export const FLAG_SHIELD = 8;
export const FLAG_SPIN = 16;
export const FLAG_DONE = 32;
export const FLAG_BOT = 64;
export const FLAG_GHOST = 128;
export const ITEM_SHIFT = 8;
export const ITEM_MASK = 3 << ITEM_SHIFT;
// Bits a player's own page reports; the host owns the rest.
export const REPORT_MASK = FLAG_DRIFT_L | FLAG_DRIFT_R | FLAG_BOOST | FLAG_SHIELD | FLAG_SPIN;

export const ITEM_NONE = 0;
export const ITEM_BOOST = 1;
export const ITEM_SHIELD = 2;
export const ITEM_SLICK = 3;
export const ITEM_NAMES = ['', 'Boost', 'Shield', 'Slick'];

export interface Report { x: number; z: number; yaw: number; vx: number; vz: number; flags: number }
export interface KartRec { slot: number; x: number; z: number; yaw: number; vx: number; vz: number; flags: number; prog: number }
export interface SlickRec { id: number; x: number; z: number }
export interface StateMsg { phase: number; clock: number; karts: KartRec[]; slicks: SlickRec[]; boxes: number }
export interface RacerMeta { slot: number; id: string; name: string; bot: boolean; color: number; grid: number; lap: number; finishMs: number; place: number; best: number; last: number; present: boolean }
export interface PersonMeta { id: string; name: string; color: number }
export interface MetaMsg {
  phase: number; track: number; laps: number; bots: number; level: number; clock: number;
  racers: RacerMeta[]; people: PersonMeta[]; watchers: string[]; seq: number;
}
export type Cmd =
  | { c: 'p'; r: Report }
  | { c: 'u'; item: number }
  | { c: 'h'; id: number }
  | { c: 'set'; track?: number; laps?: number; bots?: number; level?: number }
  | { c: 'go' }
  | { c: 'again' }
  | { c: 'me'; color: number };
export interface EventMsg { e: string; a: number[] }

const r2 = (v: number): number => Math.round(v * 100) / 100;
const num = (v: unknown, lo: number, hi: number, def = 0): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def);
const int = (v: unknown, lo: number, hi: number, def = 0): number => Math.round(num(v, lo, hi, def));
const str = (v: unknown, max = 40): string => (typeof v === 'string' ? v.slice(0, max) : '');
const rec = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

const COORD = 5000;
const SPEED = 120;

export const encodeReport = (r: Report): string => JSON.stringify({ c: 'p', r: [r2(r.x), r2(r.z), r2(r.yaw), r2(r.vx), r2(r.vz), r.flags] });
export const encodeState = (m: StateMsg): string =>
  JSON.stringify({
    t: 'S', p: m.phase, c: Math.round(m.clock), b: m.boxes,
    k: m.karts.map((k) => [k.slot, r2(k.x), r2(k.z), r2(k.yaw), r2(k.vx), r2(k.vz), k.flags, Math.round(k.prog)]),
    s: m.slicks.map((s) => [s.id, r2(s.x), r2(s.z)]),
  });
export const encodeMeta = (m: MetaMsg): string =>
  JSON.stringify({
    t: 'M', p: m.phase, tr: m.track, l: m.laps, b: m.bots, lv: m.level, c: Math.round(m.clock), q: m.seq,
    r: m.racers.map((r) => [r.slot, r.id, r.name, r.bot ? 1 : 0, r.color, r.grid, r.lap, Math.round(r.finishMs), r.place, Math.round(r.best), Math.round(r.last), r.present ? 1 : 0]),
    pe: m.people.map((p) => [p.id, p.name, p.color]),
    w: m.watchers,
  });
export const encodeEvents = (list: EventMsg[]): string => JSON.stringify({ t: 'E', v: list.map((x) => [x.e, ...x.a]) });
export const encodeCmd = (c: Cmd): string => (c.c === 'p' ? encodeReport(c.r) : JSON.stringify(c));

export function parseReport(v: unknown): Report | null {
  if (!Array.isArray(v) || v.length < 6) return null;
  return { x: num(v[0], -COORD, COORD), z: num(v[1], -COORD, COORD), yaw: num(v[2], -100, 100), vx: num(v[3], -SPEED, SPEED), vz: num(v[4], -SPEED, SPEED), flags: int(v[5], 0, 1023) & REPORT_MASK };
}

export function parseCmd(d: unknown): Cmd | null {
  const o = rec(d);
  if (!o) return null;
  switch (o.c) {
    case 'p': {
      const r = parseReport(o.r);
      return r ? { c: 'p', r } : null;
    }
    case 'u': return { c: 'u', item: int(o.item, 0, 3) };
    case 'h': return { c: 'h', id: int(o.id, 0, 1e9) };
    case 'set': {
      const out: Cmd = { c: 'set' };
      if (o.track !== undefined) out.track = int(o.track, 0, 9);
      if (o.laps !== undefined) out.laps = int(o.laps, 1, 9);
      if (o.bots !== undefined) out.bots = int(o.bots, 0, 2);
      if (o.level !== undefined) out.level = int(o.level, 0, 2);
      return out;
    }
    case 'go': return { c: 'go' };
    case 'again': return { c: 'again' };
    case 'me': return { c: 'me', color: int(o.color, 0, MAX_RACERS - 1) };
    default: return null;
  }
}

export function parseState(o: Record<string, unknown>): StateMsg | null {
  if (!Array.isArray(o.k) || o.k.length > 16) return null;
  const karts: KartRec[] = [];
  for (const row of o.k) {
    if (!Array.isArray(row) || row.length < 8) continue;
    karts.push({ slot: int(row[0], 0, 15), x: num(row[1], -COORD, COORD), z: num(row[2], -COORD, COORD), yaw: num(row[3], -100, 100), vx: num(row[4], -SPEED, SPEED), vz: num(row[5], -SPEED, SPEED), flags: int(row[6], 0, 1023), prog: num(row[7], -1e6, 1e6) });
  }
  const slicks: SlickRec[] = [];
  if (Array.isArray(o.s)) {
    for (const row of o.s.slice(0, 16)) {
      if (Array.isArray(row) && row.length >= 3) slicks.push({ id: int(row[0], 0, 1e9), x: num(row[1], -COORD, COORD), z: num(row[2], -COORD, COORD) });
    }
  }
  return { phase: int(o.p, 0, 3), clock: num(o.c, 0, 1e9), karts, slicks, boxes: int(o.b, 0, 0x7fffffff) };
}

export function parseMeta(o: Record<string, unknown>): MetaMsg | null {
  if (!Array.isArray(o.r) || !Array.isArray(o.pe) || o.r.length > 16 || o.pe.length > 32) return null;
  const racers: RacerMeta[] = [];
  for (const r of o.r) {
    if (!Array.isArray(r) || r.length < 12) continue;
    racers.push({ slot: int(r[0], 0, 15), id: str(r[1], 64), name: str(r[2], 24), bot: r[3] === 1, color: int(r[4], 0, MAX_RACERS - 1), grid: int(r[5], 0, 15), lap: int(r[6], 0, 99), finishMs: num(r[7], -1, 1e9, -1), place: int(r[8], 0, 16), best: num(r[9], -1, 1e9, -1), last: num(r[10], -1, 1e9, -1), present: r[11] === 1 });
  }
  const people: PersonMeta[] = [];
  for (const p of o.pe) {
    if (Array.isArray(p) && p.length >= 3) people.push({ id: str(p[0], 64), name: str(p[1], 24), color: int(p[2], 0, MAX_RACERS - 1) });
  }
  const watchers = Array.isArray(o.w) ? o.w.filter((x): x is string => typeof x === 'string').slice(0, 32) : [];
  return { phase: int(o.p, 0, 3), track: int(o.tr, 0, 9), laps: int(o.l, 1, 9), bots: int(o.b, 0, 2), level: int(o.lv, 0, 2), clock: num(o.c, 0, 1e9), racers, people, watchers, seq: int(o.q, 0, 1e9) };
}

export function parseEvents(o: Record<string, unknown>): EventMsg[] {
  if (!Array.isArray(o.v)) return [];
  const out: EventMsg[] = [];
  for (const row of o.v.slice(0, 24)) {
    if (Array.isArray(row) && typeof row[0] === 'string') out.push({ e: row[0].slice(0, 8), a: row.slice(1, 7).map((v) => num(v, -1e9, 1e9)) });
  }
  return out;
}
