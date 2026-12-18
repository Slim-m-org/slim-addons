import * as C from './consts.ts';
import { newBoat } from './sim.ts';
import type { Boat, Ev, Pad, Pickup } from './sim.ts';

export const PH_LOBBY = 0;
export const PH_COUNTDOWN = 1;
export const PH_PLAYING = 2;
export const PH_ROUND_END = 3;
export const PH_MATCH_END = 4;

export interface Member {
  id: string;
  slot: number;
  name: string;
  bot: boolean;
  wins: number;
  ko: number;
  falls: number;
  late: boolean;
}

export interface Settings {
  bots: number;
  fill: number;
  target: number;
}

export const BOTS_OFF = 0;
export const BOTS_ALONE = 1;
export const BOTS_FILL = 2;
export const DEFAULT_SETTINGS: Settings = { bots: BOTS_ALONE, fill: 4, target: 5 };

export interface StateMsg {
  ep: number;
  ph: number;
  rd: number;
  rw: number;
  win: number;
  settings: Settings;
  members: Member[];
}

export interface Snap {
  ep: number;
  n: number;
  t: number;
  ph: number;
  pt: number;
  simT: number;
  ring: number;
  boats: Boat[];
  pickups: Pickup[];
  pads: Pad[];
  events: Ev[];
}

export interface InputMsg { x: number; y: number; d: number; u: number }
export type Cmd =
  | { c: 'start' }
  | { c: 'again' }
  | { c: 'lobby' }
  | { c: 'set'; bots?: number; fill?: number; target?: number };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const int = (v: number, scale: number): number => Math.round(v * scale);

export function encodeState(s: StateMsg): string {
  return JSON.stringify({
    m: 'st', ep: s.ep, ph: s.ph, rd: s.rd, rw: s.rw, win: s.win,
    cfg: [s.settings.bots, s.settings.fill, s.settings.target],
    mem: s.members.map((m) => [m.id, m.slot, m.name, m.bot ? 1 : 0, m.wins, m.ko, m.falls, m.late ? 1 : 0]),
  });
}

export function decodeState(o: unknown): StateMsg | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.m !== 'st' || !isNum(r.ep) || !isNum(r.ph) || !isNum(r.rd) || !isNum(r.rw) || !isNum(r.win)) return null;
  const cfg = r.cfg;
  if (!Array.isArray(cfg) || cfg.length !== 3 || !cfg.every(isNum)) return null;
  if (!Array.isArray(r.mem) || r.mem.length > C.MAX_PLAYERS) return null;
  const members: Member[] = [];
  for (const row of r.mem) {
    if (!Array.isArray(row) || row.length !== 8) return null;
    const [id, slot, name, bot, wins, ko, falls, late] = row as unknown[];
    if (typeof id !== 'string' || typeof name !== 'string' || !isNum(slot) || !isNum(wins) || !isNum(ko) || !isNum(falls)) return null;
    if (slot < 0 || slot >= C.MAX_PLAYERS) return null;
    members.push({ id: id.slice(0, 64), slot: Math.floor(slot), name: name.slice(0, 24), bot: bot === 1, wins, ko, falls, late: late === 1 });
  }
  return {
    ep: r.ep, ph: r.ph, rd: r.rd, rw: r.rw, win: r.win,
    settings: { bots: cfg[0], fill: cfg[1], target: cfg[2] },
    members,
  };
}

export function encodeSnap(s: Snap): string {
  return JSON.stringify({
    m: 's', ep: s.ep, n: s.n, t: int(s.t, 1000), ph: s.ph, pt: int(s.pt, 100), st: int(s.simT, 100), r: int(s.ring, 100),
    b: s.boats.map((b) => [
      b.slot, int(b.x, 100), int(b.y, 100), int(b.vx, 100), int(b.vy, 100), int(b.ang, 100), b.alive ? 1 : 0,
      int(b.sink, 100), int(b.heavy, 10), int(b.magnet, 10), b.item, int(b.dashCd, 100), int(b.dashT, 100), b.hitBy, int(b.hitAge, 10),
    ]),
    k: s.pickups.map((k) => [k.id, k.kind, int(k.x, 10), int(k.y, 10), int(k.age, 10)]),
    p: s.pads.map((p) => [p.id, int(p.x, 10), int(p.y, 10), p.owner, int(p.age, 10)]),
    e: s.events,
  });
}

function rows(v: unknown, width: number, max: number): number[][] | null {
  if (!Array.isArray(v) || v.length > max) return null;
  for (const r of v) if (!Array.isArray(r) || r.length < width || !r.every(isNum)) return null;
  return v as number[][];
}

export function decodeSnap(o: unknown): Snap | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.m !== 's' || !isNum(r.ep) || !isNum(r.n) || !isNum(r.t) || !isNum(r.ph) || !isNum(r.pt) || !isNum(r.st) || !isNum(r.r)) return null;
  const b = rows(r.b, 15, C.MAX_PLAYERS);
  const k = rows(r.k, 5, 16);
  const p = rows(r.p, 5, 32);
  const e = rows(r.e, 1, 40);
  if (!b || !k || !p || !e) return null;
  const boats: Boat[] = [];
  for (const q of b) {
    if (q[0] < 0 || q[0] >= C.MAX_PLAYERS) return null;
    const boat = newBoat(q[0], q[1] / 100, q[2] / 100, q[5] / 100);
    boat.vx = q[3] / 100; boat.vy = q[4] / 100; boat.alive = q[6] === 1; boat.sink = q[7] / 100;
    boat.heavy = q[8] / 10; boat.magnet = q[9] / 10; boat.item = q[10]; boat.dashCd = q[11] / 100; boat.dashT = q[12] / 100;
    boat.hitBy = q[13]; boat.hitAge = q[14] / 10;
    boats.push(boat);
  }
  return {
    ep: r.ep, n: r.n, t: r.t / 1000, ph: r.ph, pt: r.pt / 100, simT: r.st / 100, ring: r.r / 100, boats,
    pickups: k.map((q) => ({ id: q[0], kind: q[1], x: q[2] / 10, y: q[3] / 10, age: q[4] / 10 })),
    pads: p.map((q) => ({ id: q[0], x: q[1] / 10, y: q[2] / 10, owner: q[3], age: q[4] / 10 })),
    events: e,
  };
}

export function encodeInput(i: InputMsg): string {
  return JSON.stringify({ m: 'in', x: int(i.x, 100), y: int(i.y, 100), d: i.d, u: i.u });
}

export function decodeInput(o: Record<string, unknown>): InputMsg | null {
  if (!isNum(o.x) || !isNum(o.y) || !isNum(o.d) || !isNum(o.u)) return null;
  return { x: Math.max(-1, Math.min(1, o.x / 100)), y: Math.max(-1, Math.min(1, o.y / 100)), d: Math.floor(o.d), u: Math.floor(o.u) };
}

export function encodeCmd(c: Cmd): string {
  return JSON.stringify({ m: 'cmd', ...c });
}

export function decodeCmd(o: Record<string, unknown>): Cmd | null {
  if (o.c === 'start' || o.c === 'again' || o.c === 'lobby') return { c: o.c };
  if (o.c !== 'set') return null;
  const out: { c: 'set'; bots?: number; fill?: number; target?: number } = { c: 'set' };
  if (isNum(o.bots) && [0, 1, 2].includes(o.bots)) out.bots = o.bots;
  if (isNum(o.fill) && Number.isInteger(o.fill) && o.fill >= 2 && o.fill <= C.MAX_PLAYERS) out.fill = o.fill;
  if (isNum(o.target) && (C.WIN_TARGETS as readonly number[]).includes(o.target)) out.target = o.target;
  return out;
}

export function cleanName(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
  return (s || 'Player').slice(0, 24);
}
