import { ARENA_GEN, knownArena, playableId } from './arena.ts';
import * as C from './consts.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import { MODES, MODIFIERS, MOD_RANDOM, ARENA_RANDOM } from './rules.ts';
import { TEAM_BASE } from './modes.ts';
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
  team: number;
  // A short hash of the relay's per-person member id, empty when the relay did not send one.
  key: string;
  // Set by the host while the page has gone quiet.
  gone?: boolean;
  // Rounds this match in which the boat they backed after going out went on to win.
  calls?: number;
}

export interface Settings {
  bots: number;
  fill: number;
  target: number;
  arena: number;
  mode: number;
  mod: number;
}

export const BOTS_OFF = 0;
export const BOTS_ALONE = 1;
export const BOTS_FILL = 2;
// An arena id this page has never heard of: drawn as the pond and named as a newer map.
export const ARENA_UNKNOWN = -1;
export const DEFAULT_SETTINGS: Settings = { bots: BOTS_ALONE, fill: 4, target: 5, arena: ARENA_RANDOM, mode: 0, mod: MOD_RANDOM };

export interface StateMsg {
  ep: number;
  ph: number;
  rd: number;
  rw: number;
  win: number;
  // The arena and modifier this round is really using, once any random choice is made.
  ar: number;
  md: number;
  settings: Settings;
  members: Member[];
  // Seats of people who left mid-match, kept so they get them back when they return.
  away: Member[];
  // The name of the away player the match is paused for, or empty.
  wait: string;
  // Why the round ended: one of the RR_ codes.
  rr: number;
  // Per seat, the slot that seat is backing from the water, or -1.
  bk: number[];
  // Seats that asked for another match on the results screen.
  rdy: number[];
}

export const RR_NONE = 0;
export const RR_LAST = 1;
export const RR_LIMIT = 2;
export const RR_RAFT = 3;
export const RR_RAFT_LIMIT = 4;
export const RR_COUNT = 5;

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
  hill: [number, number] | null;
  hillScore: number[];
  hillGoal: number;
  events: Ev[];
}

// `ca` is the arena generation of the page that sent it; a page from before it sends none, which reads as generation 0.
export interface InputMsg { x: number; y: number; d: number; u: number; h: number; v?: number; ca?: number }
export type Cmd =
  | { c: 'start' }
  | { c: 'again' }
  | { c: 'lobby' }
  | { c: 'back'; s: number }
  | { c: 'ready'; on: boolean }
  | { c: 'set'; bots?: number; fill?: number; target?: number; arena?: number; mode?: number; mod?: number };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const int = (v: number, scale: number): number => Math.round(v * scale);
const clampId = (v: number, hi: number): number => Math.max(0, Math.min(hi, Math.floor(v)));

const row = (m: Member): Array<string | number> => [m.id, m.slot, m.name, m.bot ? 1 : 0, m.wins, m.ko, m.falls, m.late ? 1 : 0, m.team, m.key, m.gone ? 1 : 0];

// A round or match winner: nobody yet (-1), a seat, or a team.
const validWinner = (v: number): boolean => Number.isInteger(v) && ((v >= -1 && v < C.MAX_PLAYERS) || (v >= TEAM_BASE && v < TEAM_BASE + C.TEAM_NAMES.length));

function decodeRows(rows: unknown, cap: number): Member[] | null {
  if (!Array.isArray(rows) || rows.length > cap) return null;
  const out: Member[] = [];
  for (const r of rows) {
    if (!Array.isArray(r) || (r.length < 9 || r.length > 11)) return null;
    const [id, slot, name, bot, wins, ko, falls, late, team, key, gone] = r as unknown[];
    if (typeof id !== 'string' || typeof name !== 'string' || !isNum(slot) || !isNum(wins) || !isNum(ko) || !isNum(falls) || !isNum(team)) return null;
    if (slot < 0 || slot >= C.MAX_PLAYERS) return null;
    out.push({ id: cut(id, 64), slot: Math.floor(slot), name: cut(name, 24), bot: bot === 1, wins, ko, falls, late: late === 1, team, key: typeof key === 'string' ? cut(key, 16) : '', ...(gone === 1 ? { gone: true } : {}) });
  }
  return out;
}

// Calls ride beside the member rows, never inside them, so a page from before them still reads every row.
const callsBySeat = (members: Member[]): number[] => {
  const out = new Array<number>(C.MAX_PLAYERS).fill(0);
  for (const m of members) out[m.slot] = Math.min(99, m.calls ?? 0);
  return out;
};

function decodeCalls(v: unknown): number[] {
  const out = new Array<number>(C.MAX_PLAYERS).fill(0);
  if (!Array.isArray(v)) return out;
  for (let i = 0; i < C.MAX_PLAYERS; i++) if (isNum(v[i]) && v[i] > 0) out[i] = Math.min(99, Math.floor(v[i]));
  return out;
}

// Eight seats, each -1 or the seat it backs.
function decodeBacks(v: unknown): number[] {
  const out = new Array<number>(C.MAX_PLAYERS).fill(-1);
  if (!Array.isArray(v)) return out;
  for (let i = 0; i < C.MAX_PLAYERS; i++) {
    const n = v[i];
    if (isNum(n) && Number.isInteger(n) && n >= 0 && n < C.MAX_PLAYERS) out[i] = n;
  }
  return out;
}

function decodeSeats(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((n): n is number => isNum(n) && Number.isInteger(n) && n >= 0 && n < C.MAX_PLAYERS))];
}

export function encodeState(s: StateMsg): string {
  return JSON.stringify({
    m: 'st', ep: s.ep, ph: s.ph, rd: s.rd, rw: s.rw, win: s.win, ar: playableId(s.ar, 0), md: s.md,
    cfg: [s.settings.bots, s.settings.fill, s.settings.target, s.settings.arena === ARENA_RANDOM ? ARENA_RANDOM : playableId(s.settings.arena, 0), s.settings.mode, s.settings.mod],
    // The real pair; `ar` and `cfg` above are always ids a page from before the reworked maps can draw.
    nw: [s.ar, s.settings.arena],
    mem: s.members.map(row),
    aw: s.away.map(row),
    wt: s.wait,
    rr: s.rr,
    bk: s.bk,
    rdy: s.rdy,
    cl: callsBySeat(s.members),
  });
}

const isPair = (v: unknown): v is number[] => Array.isArray(v) && v.length === 2 && v.every(isNum);

export function decodeState(o: unknown): StateMsg | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.m !== 'st' || !isNum(r.ep) || !isNum(r.ph) || !isNum(r.rd) || !isNum(r.rw) || !isNum(r.win) || !isNum(r.ar) || !isNum(r.md)) return null;
  const cfg = r.cfg;
  if (!Array.isArray(cfg) || cfg.length !== 6 || !cfg.every(isNum)) return null;
  if (!Number.isInteger(r.ph) || r.ph < PH_LOBBY || r.ph > PH_MATCH_END || !validWinner(r.rw) || !validWinner(r.win)) return null;
  if (![0, 1, 2].includes(cfg[0]) || !Number.isInteger(cfg[1]) || cfg[1] < 2 || cfg[1] > C.MAX_PLAYERS || !(C.WIN_TARGETS as readonly number[]).includes(cfg[2])) return null;
  const [map, setting] = isPair(r.nw) ? r.nw : [r.ar, cfg[3] as number];
  const arenaOf = (id: number): number => (knownArena(id) ? Math.floor(id) : ARENA_UNKNOWN);
  const settingOf = (id: number): number => (knownArena(id) ? Math.floor(id) : ARENA_RANDOM);
  const members = decodeRows(r.mem, C.MAX_PLAYERS);
  const away = r.aw === undefined ? [] : decodeRows(r.aw, C.MAX_PLAYERS);
  if (!members || !away) return null;
  const cl = decodeCalls(r.cl);
  for (const m of members) if (cl[m.slot] > 0) m.calls = cl[m.slot];
  return {
    ep: r.ep, ph: r.ph, rd: r.rd, rw: r.rw, win: r.win,
    ar: arenaOf(map), md: clampId(r.md, MODIFIERS.length - 1),
    settings: { bots: cfg[0], fill: cfg[1], target: cfg[2], arena: settingOf(setting), mode: clampId(cfg[4], MODES.length - 1), mod: clampId(cfg[5], MOD_RANDOM) },
    members,
    away,
    wait: typeof r.wt === 'string' ? cut(r.wt, 24) : '',
    rr: isNum(r.rr) ? clampId(r.rr, RR_COUNT - 1) : RR_NONE,
    bk: decodeBacks(r.bk),
    rdy: decodeSeats(r.rdy),
  };
}

export function encodeSnap(s: Snap): string {
  return JSON.stringify({
    m: 's', ep: s.ep, n: s.n, t: int(s.t, 1000), ph: s.ph, pt: int(s.pt, 100), st: int(s.simT, 100), r: int(s.ring, 100),
    b: s.boats.map((b) => [
      b.slot, int(b.x, 100), int(b.y, 100), int(b.vx, 100), int(b.vy, 100), int(b.ang, 100), b.alive ? 1 : 0,
      int(b.sink, 100), int(b.heavy, 10), int(b.turbo, 10), int(b.bubble, 10), int(b.pogo, 10), int(b.buoy, 10), int(b.anchor, 10), b.item,
      int(b.dashCd, 100), int(b.dashT, 100), int(b.hopCd, 100), int(b.z, 100), int(b.vz, 10), b.hitBy, int(b.hitAge, 10),
    ]),
    k: s.pickups.map((k) => [k.id, k.kind, int(k.x, 10), int(k.y, 10), int(k.age, 10)]),
    p: s.pads.map((p) => [p.id, int(p.x, 10), int(p.y, 10), p.owner, int(p.age, 10)]),
    hl: s.hill ? [int(s.hill[0], 10), int(s.hill[1], 10)] : [],
    hs: s.hillScore.map((v) => int(v, 10)),
    hg: int(s.hillGoal, 10),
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
  const b = rows(r.b, 22, C.MAX_PLAYERS);
  const k = rows(r.k, 5, 16);
  const p = rows(r.p, 5, 32);
  const e = rows(r.e, 1, 40);
  const hl = rows([r.hl], 0, 1);
  const hs = rows([r.hs], C.MAX_PLAYERS, 1);
  if (!b || !k || !p || !e || !hl || !hs) return null;
  const boats: Boat[] = [];
  for (const q of b) {
    if (q[0] < 0 || q[0] >= C.MAX_PLAYERS) return null;
    const boat = newBoat(q[0], q[1] / 100, q[2] / 100, q[5] / 100);
    boat.vx = q[3] / 100; boat.vy = q[4] / 100; boat.alive = q[6] === 1; boat.sink = q[7] / 100;
    boat.heavy = q[8] / 10; boat.turbo = q[9] / 10; boat.bubble = q[10] / 10; boat.pogo = q[11] / 10; boat.buoy = q[12] / 10; boat.anchor = q[13] / 10;
    boat.item = q[14]; boat.dashCd = q[15] / 100; boat.dashT = q[16] / 100; boat.hopCd = q[17] / 100; boat.z = q[18] / 100; boat.vz = q[19] / 10;
    boat.hitBy = q[20]; boat.hitAge = q[21] / 10;
    boats.push(boat);
  }
  return {
    ep: r.ep, n: r.n, t: r.t / 1000, ph: r.ph, pt: r.pt / 100, simT: r.st / 100, ring: r.r / 100, boats,
    pickups: k.map((q) => ({ id: q[0], kind: q[1], x: q[2] / 10, y: q[3] / 10, age: q[4] / 10 })),
    pads: p.map((q) => ({ id: q[0], x: q[1] / 10, y: q[2] / 10, owner: q[3], age: q[4] / 10 })),
    hill: hl[0].length >= 2 ? [hl[0][0] / 10, hl[0][1] / 10] : null,
    hillScore: hs[0].map((v) => v / 10),
    hillGoal: isNum(r.hg) && r.hg > 0 ? r.hg / 10 : C.HILL_GOAL,
    events: e,
  };
}

export function encodeInput(i: InputMsg): string {
  return JSON.stringify({ m: 'in', x: int(i.x, 100), y: int(i.y, 100), d: i.d, u: i.u, h: i.h, ca: ARENA_GEN, ...(i.v === 0 ? { v: 0 } : {}) });
}

export function decodeInput(o: Record<string, unknown>): InputMsg | null {
  if (!isNum(o.x) || !isNum(o.y) || !isNum(o.d) || !isNum(o.u)) return null;
  return { x: Math.max(-1, Math.min(1, o.x / 100)), y: Math.max(-1, Math.min(1, o.y / 100)), d: Math.floor(o.d), u: Math.floor(o.u), h: isNum(o.h) ? Math.floor(o.h) : 0, ca: isNum(o.ca) ? Math.max(0, Math.floor(o.ca)) : 0, ...(o.v === 0 ? { v: 0 } : {}) };
}

export function encodeCmd(c: Cmd): string {
  return JSON.stringify({ m: 'cmd', ...c });
}

export function decodeCmd(o: Record<string, unknown>): Cmd | null {
  if (o.c === 'start' || o.c === 'again' || o.c === 'lobby') return { c: o.c };
  if (o.c === 'back') return isNum(o.s) && Number.isInteger(o.s) && o.s >= 0 && o.s < C.MAX_PLAYERS ? { c: 'back', s: o.s } : null;
  if (o.c === 'ready') return { c: 'ready', on: o.on !== false };
  if (o.c !== 'set') return null;
  const out: { c: 'set'; bots?: number; fill?: number; target?: number; arena?: number; mode?: number; mod?: number } = { c: 'set' };
  if (isNum(o.bots) && [0, 1, 2].includes(o.bots)) out.bots = o.bots;
  if (isNum(o.fill) && Number.isInteger(o.fill) && o.fill >= 2 && o.fill <= C.MAX_PLAYERS) out.fill = o.fill;
  if (isNum(o.target) && (C.WIN_TARGETS as readonly number[]).includes(o.target)) out.target = o.target;
  if (isNum(o.arena) && Number.isInteger(o.arena) && (knownArena(o.arena) || o.arena === ARENA_RANDOM)) out.arena = o.arena;
  if (isNum(o.mode) && Number.isInteger(o.mode) && o.mode >= 0 && o.mode < MODES.length) out.mode = o.mode;
  if (isNum(o.mod) && Number.isInteger(o.mod) && o.mod >= 0 && o.mod <= MOD_RANDOM) out.mod = o.mod;
  return out;
}

export function cleanName(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
  return cut(s, 24) || 'Player';
}
