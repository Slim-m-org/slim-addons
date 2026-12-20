import type { Act } from './rules/game.ts';
import type { Level } from './rules/hardbot.ts';
import { isFiniteInt } from '../../../../web-shared/src/util.ts';
import type { Frame } from './view.ts';

export type ToHost =
  | { t: 'sync' }
  | { t: 'a'; a: Act; v?: number }
  | { t: 'u' }
  | { t: 'claim'; i: number }
  | { t: 'have'; tid: string; v: number; gen?: number }
  | { t: 'hid'; on: boolean }
<<<<<<< HEAD
  | { t: 'nudge'; seat?: number }
=======
  | { t: 'nudge' }
>>>>>>> origin/main
  | { t: 'cover'; i: number };

export type FromHost =
  | Frame
  | { t: 'L'; lobby: Lobby }
  | { t: 'end'; why: string }
  | { t: 'Q' }
  | { t: 'Z'; by: string; seat?: number; v?: number }
  | { t: 'Y'; sent: boolean; wait: number }
  | { t: 'M'; n: number };

export interface Lobby {
  tid: string;
  gen?: number;
  rounds: number;
  autopilot: boolean;
  level: Level;
  swap: boolean;
  seats: Array<{ name: string; bot: boolean; pid: string; uid: string }>;
  started: boolean;
  resumable: boolean;
}

const ints = (v: unknown, lo: number, hi: number, max = 40): v is number[] =>
  Array.isArray(v) && v.length <= max && v.every((x) => isFiniteInt(x, lo, hi));

export function parseAct(a: unknown): Act | null {
  if (typeof a !== 'object' || a === null) return null;
  const o = a as Record<string, unknown>;
  switch (o.t) {
    case 'k': return isFiniteInt(o.s, 0, 4) && isFiniteInt(o.i, 0, 1) ? { t: 'k', s: o.s, i: o.i } : null;
    case 'f': return ints(o.p, 0, 20) ? { t: 'f', p: o.p } : null;
    case 'w': return isFiniteInt(o.c, 0, 400) && isFiniteInt(o.h, 0, 3) && ints(o.pay, 0, 40, 4) ? { t: 'w', c: o.c, h: o.h, pay: o.pay } : null;
    case 'n': return ints(o.e, 0, 15, 8) ? { t: 'n', e: o.e } : null;
    case 's': return ints(o.d, -1, 10, 8) ? { t: 's', d: o.d } : null;
    case 'c': return isFiniteInt(o.v, -1, 400) ? { t: 'c', v: o.v } : null;
    default: return null;
  }
}

export function parseToHost(d: unknown): ToHost | null {
  if (typeof d !== 'object' || d === null) return null;
  const o = d as Record<string, unknown>;
  switch (o.t) {
    case 'sync': return { t: 'sync' };
    case 'u': return { t: 'u' };
<<<<<<< HEAD
    case 'nudge': return isFiniteInt(o.seat, 0, 4) ? { t: 'nudge', seat: o.seat } : { t: 'nudge' };
=======
    case 'nudge': return { t: 'nudge' };
>>>>>>> origin/main
    case 'cover': return isFiniteInt(o.i, 0, 7) ? { t: 'cover', i: o.i } : null;
    case 'claim': return isFiniteInt(o.i, 0, 4) ? { t: 'claim', i: o.i } : null;
    case 'have': return typeof o.tid === 'string' && o.tid.length > 0 && o.tid.length <= 12 && isFiniteInt(o.v, 0, 1000000) && okGen(o.gen) ? { t: 'have', tid: o.tid, v: o.v, gen: o.gen as number | undefined } : null;
    case 'hid': return typeof o.on === 'boolean' ? { t: 'hid', on: o.on } : null;
    case 'a': {
      const a = parseAct(o.a);
      return a ? { t: 'a', a, ...(isFiniteInt(o.v, 0, 1000000) ? { v: o.v } : {}) } : null;
    }
    default: return null;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length <= max;
const arr = (v: unknown, max: number): v is unknown[] => Array.isArray(v) && v.length <= max;

const okDiscard = (v: unknown): boolean => v === undefined || ints(v, 0, 400, 120);

const okGen = (v: unknown): boolean => v === undefined || isFiniteInt(v, 0, 1000000);

function validLobby(l: unknown): boolean {
  if (!isObj(l) || !isStr(l.tid, 12) || !isFiniteInt(l.rounds, 1, 6) || !okGen(l.gen) || !arr(l.seats, 5)) return false;
  if (typeof l.autopilot !== 'boolean' || typeof l.swap !== 'boolean' || typeof l.started !== 'boolean' || typeof l.resumable !== 'boolean') return false;
  if (!isStr(l.level, 8)) return false;
  return l.seats.every((x) => isObj(x) && isStr(x.name, 80) && typeof x.bot === 'boolean' && isStr(x.pid, 80) && isStr(x.uid, 80));
}

function validG(f: Record<string, unknown>): boolean {
  const g = f.g;
  if (!isFiniteInt(f.v, 0, 1000000) || !isObj(g) || !arr(g.seats, 5) || !isFiniteInt(g.v, 0, 1000000)) return false;
  if (!arr(g.pantry, 12) || !arr(g.display, 12) || !okDiscard(g.discard) || !arr(g.goals, 8) || !arr(g.weather, 8) || !isObj(g.mods) || !isStr(g.phase, 8)) return false;
  return g.seats.every((x) => isObj(x) && isStr(x.name, 80) && arr(x.food, 4));
}

function validBoard(b: unknown): boolean {
  return arr(b, 4) && b.every((row) => arr(row, 4) && row.every((c) => arr(c, 2) && c.every((n) => isFiniteInt(n, 0, 1000))));
}

// Frames from the host are checked for their shape before any page code reads them.
export function parseFromHost(d: unknown): FromHost | null {
  if (!isObj(d) || typeof d.t !== 'string') return null;
  switch (d.t) {
    case 'Q': return d as FromHost;
    case 'L': return validLobby(d.lobby) ? (d as FromHost) : null;
    case 'G': return validG(d) ? (d as FromHost) : null;
    case 'P': return isFiniteInt(d.v, 0, 1000000) && isFiniteInt(d.i, 0, 4) && validBoard(d.b) ? (d as FromHost) : null;
    case 'H': return isObj(d.p) && isFiniteInt(d.p.seat, -1, 4) && arr(d.p.hand, 40) && isStr(d.p.goal, 40) && arr(d.p.opts, 12) && isFiniteInt(d.p.v, 0, 1000000) ? (d as FromHost) : null;
    case 'N': return isFiniteInt(d.v, 0, 1000000) && arr(d.n, 100) ? (d as FromHost) : null;
    case 'end': return isStr(d.why, 300) ? (d as FromHost) : null;
    case 'Z': return isStr(d.by, 80) && (d.seat === undefined || isFiniteInt(d.seat, 0, 4)) && (d.v === undefined || isFiniteInt(d.v, 0, 1000000)) ? (d as FromHost) : null;
    case 'Y': return typeof d.sent === 'boolean' && isFiniteInt(d.wait, 0, 600000) ? (d as FromHost) : null;
    case 'M': return isFiniteInt(d.n, 0, 1000000) ? (d as FromHost) : null;
    default: return null;
  }
}
