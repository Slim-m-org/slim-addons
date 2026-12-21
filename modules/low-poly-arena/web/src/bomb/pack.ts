import { WEAPONS } from '../combat.ts';
import { MAX_SLOTS } from '../consts.ts';
import { ARMOR_MAX, NADES_MAX, type Kit5 } from './shop.ts';
import { MAX_MONEY } from './rules.ts';

// The phases of one round: waiting for both sides to have somebody, buying, under way, the charge down, and the pause after.
export const PH_WAIT = 0;
export const PH_BUY = 1;
export const PH_LIVE = 2;
export const PH_PLANTED = 3;
export const PH_OVER = 4;

export interface KitRec { slot: number; kit: Kit5 }

// What every page is told each frame. Positions are in centimetres.
export interface BombFrame {
  ph: number;
  r: number;
  // Which team attacks this round, and the rounds each team has won.
  att: number;
  sc: [number, number];
  // Tenths of a second since the round went live, for the buy window.
  lv: number;
  car: number;
  drop: [number, number, number] | null;
  // The site the charge is on and where.
  pl: [number, number, number, number] | null;
  // Who is planting (0) or defusing (1) and how far along, in percent.
  wk: [number, number, number] | null;
  // Who won the last round and why, while the pause after it lasts.
  end: [number, number] | null;
  // Each round's result so far: the winning team times four plus the reason.
  h: number[];
  k: KitRec[];
}

// What a host that takes over needs beyond the frame.
export interface BombSave extends BombFrame {
  left: number;
  st: [number, number];
  site: number;
  by: number;
}

const MAX_ROUNDS = 400;
const MAX_WEAPON = WEAPONS.length - 1;

function int(v: unknown, lo: number, hi: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('num');
  const r = Math.round(v);
  if (r < lo || r > hi) throw new Error('range');
  return r;
}

function list(v: unknown, max: number): unknown[] {
  if (!Array.isArray(v) || v.length > max) throw new Error('arr');
  return v;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const slot = (v: unknown): number => int(v, -1, MAX_SLOTS - 1);
const cm = (v: unknown): number => int(v, -12000, 12000);

const kitToWire = (r: KitRec): number[] => [r.slot, r.kit.money, r.kit.prim, r.kit.sec, Math.round(r.kit.armor), (r.kit.helmet ? 1 : 0) | (r.kit.defuser ? 2 : 0), r.kit.nades];

function kitFromWire(v: unknown): KitRec {
  const a = list(v, 7);
  if (a.length !== 7) throw new Error('kit');
  const flags = int(a[5], 0, 3);
  return {
    slot: int(a[0], 0, MAX_SLOTS - 1),
    kit: { money: int(a[1], 0, MAX_MONEY), prim: int(a[2], -1, MAX_WEAPON), sec: int(a[3], 0, MAX_WEAPON), armor: int(a[4], 0, ARMOR_MAX), helmet: (flags & 1) !== 0, defuser: (flags & 2) !== 0, nades: int(a[6], 0, NADES_MAX) },
  };
}

export function frameToWire(f: BombFrame): Record<string, unknown> {
  return { ph: f.ph, r: f.r, att: f.att, sc: f.sc, lv: f.lv, car: f.car, drop: f.drop, pl: f.pl, wk: f.wk, end: f.end, h: f.h, k: f.k.map(kitToWire) };
}

function tupleOf(v: unknown, n: number, each: (x: unknown, i: number) => number): number[] {
  const a = list(v, n);
  if (a.length !== n) throw new Error('tuple');
  return a.map((x, i) => each(x, i));
}

// Every peer message is hostile input: a clean frame, or an exception the caller turns into a dropped message.
export function parseBombFrame(v: unknown): BombFrame {
  if (!isObj(v)) throw new Error('rf');
  return {
    ph: int(v.ph, PH_WAIT, PH_OVER),
    r: int(v.r, 1, MAX_ROUNDS),
    att: int(v.att, 0, 1),
    sc: tupleOf(v.sc, 2, (x) => int(x, 0, MAX_ROUNDS)) as [number, number],
    lv: int(v.lv, 0, 36000),
    car: slot(v.car),
    drop: v.drop === null || v.drop === undefined ? null : (tupleOf(v.drop, 3, cm) as [number, number, number]),
    pl: v.pl === null || v.pl === undefined ? null : (tupleOf(v.pl, 4, (x, i) => (i === 0 ? int(x, 0, 1) : cm(x))) as [number, number, number, number]),
    wk: v.wk === null || v.wk === undefined ? null : (tupleOf(v.wk, 3, (x, i) => (i === 0 ? int(x, 0, MAX_SLOTS - 1) : i === 1 ? int(x, 0, 1) : int(x, 0, 100))) as [number, number, number]),
    end: v.end === null || v.end === undefined ? null : (tupleOf(v.end, 2, (x) => int(x, 0, 3)) as [number, number]),
    h: list(v.h, MAX_ROUNDS).map((x) => int(x, 0, 7)),
    k: list(v.k, MAX_SLOTS).map(kitFromWire),
  };
}

export function saveToWire(s: BombSave): Record<string, unknown> {
  return { ...frameToWire(s), left: Math.max(0, Math.round(s.left)), st: s.st, site: s.site, by: s.by };
}

export function parseBombSave(v: unknown): BombSave {
  const f = parseBombFrame(v);
  const o = v as Record<string, unknown>;
  return { ...f, left: int(o.left, 0, 3600000), st: tupleOf(o.st, 2, (x) => int(x, 0, 99)) as [number, number], site: int(o.site, 0, 1), by: slot(o.by) };
}
