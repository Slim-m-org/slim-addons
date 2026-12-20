import { MAX_RACERS } from './consts.ts';
import { clamp, cut } from '../../../../web-shared/src/util.ts';
import { LEGACY_TOP_SPEED } from './kart.ts';
import { TRACKS } from './trackdefs.ts';

// What a host may ask of every page: nothing outside this range reaches the physics.
const MIN_TOP = 20;
const MAX_TOP = 60;

export const FLAG_DRIFT_L = 1;
export const FLAG_DRIFT_R = 2;
export const FLAG_BOOST = 4;
export const FLAG_SHIELD = 8;
export const FLAG_SPIN = 16;
export const FLAG_DONE = 32;
export const FLAG_BOT = 64;
export const FLAG_GHOST = 128;
export const ITEM_SHIFT = 8;
export const ITEM_BITS = 15;
export const FLAG_COMET = 4096;
export const FLAGS_MAX = 8191;
// Bits a player's own page reports; the host owns the rest.
export const REPORT_MASK = FLAG_DRIFT_L | FLAG_DRIFT_R | FLAG_BOOST | FLAG_SHIELD | FLAG_SPIN | FLAG_COMET;

export const ITEM_NONE = 0;
export const ITEM_BOOST = 1;
export const ITEM_SHIELD = 2;
export const ITEM_SLICK = 3;
export const ITEM_FLARE = 4;
export const ITEM_SEEKER = 5;
export const ITEM_MINE = 6;
export const ITEM_QUAKE = 7;
export const ITEM_COMET = 8;
export const ITEM_MAX = 8;
export const ITEM_NAMES = ['', 'Boost', 'Shield', 'Slick', 'Flare', 'Seeker', 'Mine', 'Quake', 'Comet'];

// Things the host keeps in flight: one of the item kinds above, with where it is and which way it faces.
export interface PodRec { id: number; kind: number; x: number; z: number; yaw: number; age: number; target: number; owner: number }

export interface Report { x: number; z: number; yaw: number; vx: number; vz: number; flags: number }
export interface KartRec { slot: number; x: number; z: number; yaw: number; vx: number; vz: number; flags: number; prog: number }
export interface SlickRec { id: number; x: number; z: number }
export interface StateMsg { phase: number; clock: number; karts: KartRec[]; slicks: SlickRec[]; pods: PodRec[]; boxes: number; endsAt?: number }
export interface RacerMeta { slot: number; id: string; name: string; bot: boolean; color: number; grid: number; lap: number; finishMs: number; place: number; best: number; last: number; present: boolean; member: string }
export interface PersonMeta { id: string; name: string; color: number; member: string; ver: number }
export interface MetaMsg {
  phase: number; track: number; laps: number; bots: number; level: number; clock: number;
  // The top speed the room races at, which the host decides; a host from before it was a rule sends none.
  top: number;
  // True when the sender said nothing about the top speed, which only a page from before it was a rule does.
  noTop?: boolean;
  racers: RacerMeta[]; people: PersonMeta[]; watchers: string[]; seq: number;
}
export type Cmd =
  | { c: 'p'; r: Report }
  | { c: 'u'; item: number }
  | { c: 'h'; id: number }
  | { c: 'set'; track?: number; laps?: number; bots?: number; level?: number }
  | { c: 'go' }
  | { c: 'again' }
  | { c: 'me'; color: number }
  | { c: 'away'; on: boolean }
  | { c: 'ping'; n: number }
  | { c: 'ver'; v: number };
export interface EventMsg { e: string; a: number[] }

const r2 = (v: number): number => Math.round(v * 100) / 100;
const num = (v: unknown, lo: number, hi: number, def = 0): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def);
const int = (v: unknown, lo: number, hi: number, def = 0): number => Math.round(num(v, lo, hi, def));
const str = (v: unknown, max = 40): string => (typeof v === 'string' ? cut(v, max) : '');
const rec = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

const COORD = 5000;
const SPEED = 120;

export const encodeReport = (r: Report): string => JSON.stringify({ c: 'p', r: [r2(r.x), r2(r.z), r2(r.yaw), r2(r.vx), r2(r.vz), r.flags] });
export const encodeState = (m: StateMsg): string =>
  JSON.stringify({
    t: 'S', p: m.phase, c: Math.round(m.clock), b: m.boxes, ...(m.endsAt !== undefined && m.endsAt >= 0 ? { e: Math.round(m.endsAt) } : {}),
    k: m.karts.map((k) => [k.slot, r2(k.x), r2(k.z), r2(k.yaw), r2(k.vx), r2(k.vz), k.flags, Math.round(k.prog)]),
    s: m.slicks.map((s) => [s.id, r2(s.x), r2(s.z)]),
    d: m.pods.map((d) => [d.id, d.kind, r2(d.x), r2(d.z), r2(d.yaw), r2(d.age), d.target, d.owner]),
  });
export const encodeMeta = (m: MetaMsg): string =>
  JSON.stringify({
    t: 'M', p: m.phase, tr: m.track, l: m.laps, b: m.bots, lv: m.level, c: Math.round(m.clock), q: m.seq, v: m.top,
    r: m.racers.map((r) => [r.slot, r.id, r.name, r.bot ? 1 : 0, r.color, r.grid, r.lap, Math.round(r.finishMs), r.place, Math.round(r.best), Math.round(r.last), r.present ? 1 : 0, r.member]),
    pe: m.people.map((p) => [p.id, p.name, p.color, p.member, p.ver]),
    w: m.watchers,
  });
export const encodeEvents = (list: EventMsg[]): string => JSON.stringify({ t: 'E', v: list.map((x) => [x.e, ...x.a]) });
export const encodeCmd = (c: Cmd): string => (c.c === 'p' ? encodeReport(c.r) : JSON.stringify(c));

export function parseReport(v: unknown): Report | null {
  if (!Array.isArray(v) || v.length < 6) return null;
  return { x: num(v[0], -COORD, COORD), z: num(v[1], -COORD, COORD), yaw: num(v[2], -100, 100), vx: num(v[3], -SPEED, SPEED), vz: num(v[4], -SPEED, SPEED), flags: int(v[5], 0, FLAGS_MAX) & REPORT_MASK };
}

export function parseCmd(d: unknown): Cmd | null {
  const o = rec(d);
  if (!o) return null;
  switch (o.c) {
    case 'p': {
      const r = parseReport(o.r);
      return r ? { c: 'p', r } : null;
    }
    case 'u': return { c: 'u', item: int(o.item, 0, ITEM_MAX) };
    case 'h': return { c: 'h', id: int(o.id, 0, 1e9) };
    case 'set': {
      const out: Cmd = { c: 'set' };
      if (o.track !== undefined) out.track = int(o.track, 0, TRACKS.length - 1);
      if (o.laps !== undefined) out.laps = int(o.laps, 1, 9);
      if (o.bots !== undefined) out.bots = int(o.bots, 0, 2);
      if (o.level !== undefined) out.level = int(o.level, 0, 2);
      return out;
    }
    case 'go': return { c: 'go' };
    case 'again': return { c: 'again' };
    case 'me': return { c: 'me', color: int(o.color, 0, MAX_RACERS - 1) };
    case 'away': return { c: 'away', on: o.on === true };
    case 'ping': return { c: 'ping', n: int(o.n, 0, 1e9) };
    case 'ver': return { c: 'ver', v: int(o.v, 1, 99, 1) };
    default: return null;
  }
}

export function parseState(o: Record<string, unknown>): StateMsg | null {
  if (!Array.isArray(o.k) || o.k.length > 16) return null;
  const karts: KartRec[] = [];
  for (const row of o.k) {
    if (!Array.isArray(row) || row.length < 8) continue;
    karts.push({ slot: int(row[0], 0, 15), x: num(row[1], -COORD, COORD), z: num(row[2], -COORD, COORD), yaw: num(row[3], -100, 100), vx: num(row[4], -SPEED, SPEED), vz: num(row[5], -SPEED, SPEED), flags: int(row[6], 0, FLAGS_MAX), prog: num(row[7], -1e6, 1e6) });
  }
  const slicks: SlickRec[] = [];
  if (Array.isArray(o.s)) {
    for (const row of o.s.slice(0, 16)) {
      if (Array.isArray(row) && row.length >= 3) slicks.push({ id: int(row[0], 0, 1e9), x: num(row[1], -COORD, COORD), z: num(row[2], -COORD, COORD) });
    }
  }
  const pods: PodRec[] = [];
  if (Array.isArray(o.d)) {
    for (const row of o.d.slice(0, 16)) {
      if (!Array.isArray(row) || row.length < 8) continue;
      pods.push({ id: int(row[0], 0, 1e9), kind: int(row[1], 4, 7), x: num(row[2], -COORD, COORD), z: num(row[3], -COORD, COORD), yaw: num(row[4], -100, 100), age: num(row[5], 0, 1000), target: int(row[6], -1, 15, -1), owner: int(row[7], -1, 15, -1) });
    }
  }
  return { phase: int(o.p, 0, 3), clock: num(o.c, 0, 1e9), karts, slicks, pods, boxes: int(o.b, 0, 0x7fffffff), endsAt: typeof o.e === 'number' ? num(o.e, 0, 1e9) : -1 };
}

export function parseMeta(o: Record<string, unknown>): MetaMsg | null {
  if (!Array.isArray(o.r) || !Array.isArray(o.pe) || o.r.length > 16 || o.pe.length > 32) return null;
  const racers: RacerMeta[] = [];
  for (const r of o.r) {
    if (!Array.isArray(r) || r.length < 12) continue;
    racers.push({ slot: int(r[0], 0, 15), id: str(r[1], 64), name: str(r[2], 24), bot: r[3] === 1, color: int(r[4], 0, MAX_RACERS - 1), grid: int(r[5], 0, 15), lap: int(r[6], 0, 99), finishMs: num(r[7], -1, 1e9, -1), place: int(r[8], 0, 16), best: num(r[9], -1, 1e9, -1), last: num(r[10], -1, 1e9, -1), present: r[11] === 1, member: typeof r[12] === 'string' ? r[12].slice(0, 16) : '' });
  }
  const people: PersonMeta[] = [];
  for (const p of o.pe) {
    if (Array.isArray(p) && p.length >= 3) people.push({ id: str(p[0], 64), name: str(p[1], 24), color: int(p[2], 0, MAX_RACERS - 1), member: typeof p[3] === 'string' ? p[3].slice(0, 16) : '', ver: int(p[4], 1, 99, 1) });
  }
  const watchers = Array.isArray(o.w) ? o.w.filter((x): x is string => typeof x === 'string' && x.length <= 64).slice(0, 32) : [];
  return { phase: int(o.p, 0, 3), track: int(o.tr, 0, TRACKS.length - 1), laps: int(o.l, 1, 9), bots: int(o.b, 0, 2), level: int(o.lv, 0, 2), clock: num(o.c, 0, 1e9), top: num(o.v, MIN_TOP, MAX_TOP, LEGACY_TOP_SPEED), ...(o.v === undefined ? { noTop: true } : {}), racers, people, watchers, seq: int(o.q, 0, 1e9) };
}

export function parseEvents(o: Record<string, unknown>): EventMsg[] {
  if (!Array.isArray(o.v)) return [];
  const out: EventMsg[] = [];
  for (const row of o.v.slice(0, 24)) {
    if (Array.isArray(row) && typeof row[0] === 'string') out.push({ e: cut(row[0], 8), a: Array.from({ length: 6 }, (_, i) => num(row[i + 1], -1e9, 1e9)) });
  }
  return out;
}
