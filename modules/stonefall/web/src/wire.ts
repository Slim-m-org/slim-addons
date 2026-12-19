import * as C from './consts.ts';
import { KINDS } from './pieces.ts';
import { isNum } from './util.ts';
import { cut } from '../../../../web-shared/src/util.ts';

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
  level: number;
  wins: number;
  alive: boolean;
  place: number;
  score: number;
  lines: number;
  sent: number;
  late: boolean;
  away: boolean;
  fin: number;
  // A short hash of the relay's member value: the same person on every visit, '' for bots or an older server.
  who: string;
}

export interface Settings { mode: number; bots: number; botLevel: number; rounds: number }
export const DEFAULT_SETTINGS: Settings = { mode: C.MODE_VERSUS, bots: 2, botLevel: C.BOT_MEDIUM, rounds: 3 };

export interface Team { score: number; lines: number; level: number; width: number; rise: number }

export interface StateMsg {
  ep: number;
  ph: number;
  rd: number;
  seed: number;
  mode: number;
  pt: number;
  rw: number;
  win: number;
  settings: Settings;
  members: Member[];
  team: Team;
  // Clocks a new host carries on: co-op rise, sudden death and the co-op combo.
  clk?: [number, number, number];
}

export interface PieceState { kind: number; rot: number; x: number; y: number }

export interface BoardMsg {
  // Set only on a bot's board, which the host sends on its behalf.
  id?: string;
  rd: number;
  g: string;
  p: PieceState | null;
  h: number;
  s: number;
  l: number;
  alive: boolean;
  pn: number;
  c: number;
  tg: string;
  at: number;
  t: number;
  fin: boolean;
}

export type Cmd =
  | { c: 'start' }
  | { c: 'again' }
  | { c: 'lobby' }
  | { c: 'set'; mode?: number; bots?: number; botLevel?: number; rounds?: number };

const int = Math.round;

export function encodeState(s: StateMsg): string {
  return JSON.stringify({
    m: 'st', ep: s.ep, ph: s.ph, rd: s.rd, sd: s.seed, md: s.mode, pt: int(s.pt * 10), rw: s.rw, win: s.win,
    cfg: [s.settings.mode, s.settings.bots, s.settings.botLevel, s.settings.rounds],
    tm: [s.team.score, s.team.lines, s.team.level, s.team.width, s.team.rise],
    ...(s.clk ? { ck: s.clk.map((v) => Math.round(v * 10) / 10) } : {}),
    mem: s.members.map((m) => [m.id, m.slot, m.name, m.bot ? 1 : 0, m.level, m.wins, m.alive ? 1 : 0, m.place, m.score, m.lines, m.sent, m.late ? 1 : 0, m.away ? 1 : 0, m.fin, m.who]),
  });
}

function decodeMember(row: unknown): Member | null {
  if (!Array.isArray(row) || row.length !== 15) return null;
  const [id, slot, name, bot, level, wins, alive, place, score, lines, sent, late, away, fin, who] = row as unknown[];
  if (typeof id !== 'string' || typeof name !== 'string' || typeof who !== 'string') return null;
  const nums = [slot, level, wins, place, score, lines, sent, fin];
  if (!nums.every(isNum) || !isNum(slot) || slot < 0 || slot >= C.MAX_PLAYERS) return null;
  return {
    id: cut(id, 64), slot: Math.floor(slot), name: cut(name, 24), bot: bot === 1, level: level as number, wins: wins as number,
    alive: alive === 1, place: place as number, score: score as number, lines: lines as number, sent: sent as number, late: late === 1, away: away === 1, fin: fin as number, who: cut(who, 12),
  };
}

export function decodeState(o: unknown): StateMsg | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.m !== 'st' || ![r.ep, r.ph, r.rd, r.sd, r.md, r.pt, r.rw, r.win].every(isNum)) return null;
  const cfg = r.cfg;
  const tm = r.tm;
  if (!Array.isArray(cfg) || cfg.length !== 4 || !cfg.every(isNum)) return null;
  if (!Array.isArray(tm) || tm.length !== 5 || !tm.every(isNum)) return null;
  if (!Array.isArray(r.mem) || r.mem.length > C.MAX_PLAYERS) return null;
  const members: Member[] = [];
  for (const row of r.mem) {
    const m = decodeMember(row);
    if (!m) return null;
    members.push(m);
  }
  return {
    ep: r.ep as number, ph: r.ph as number, rd: r.rd as number, seed: r.sd as number, mode: r.md as number, pt: (r.pt as number) / 10, rw: r.rw as number, win: r.win as number,
    settings: { mode: cfg[0], bots: cfg[1], botLevel: cfg[2], rounds: cfg[3] },
    team: { score: tm[0], lines: tm[1], level: tm[2], width: tm[3], rise: tm[4] },
    ...(Array.isArray(r.ck) && r.ck.length === 3 && r.ck.every(isNum) ? { clk: [r.ck[0], r.ck[1], r.ck[2]] as [number, number, number] } : {}),
    members,
  };
}

// 'rs' is the same board sent back to the page it came from, after a return.
export function encodeBoard(b: BoardMsg, id?: string, kind: 'b' | 'rs' = 'b'): string {
  return JSON.stringify({
    m: kind, ...(id ? { id } : {}), rd: b.rd, g: b.g, p: b.p ? [b.p.kind, b.p.rot, b.p.x, b.p.y] : 0, h: b.h, s: b.s, l: b.l, a: b.alive ? 1 : 0, pn: b.pn, c: b.c, tg: b.tg, at: b.at, t: int(b.t * 10), f: b.fin ? 1 : 0,
  });
}

function decodePiece(v: unknown): PieceState | null | undefined {
  if (v === 0) return null;
  if (!Array.isArray(v) || v.length !== 4 || !v.every(isNum)) return undefined;
  const [kind, rot, x, y] = v;
  const sane = Number.isInteger(kind) && kind >= 0 && kind < KINDS && Number.isInteger(rot) && rot >= 0 && rot < 4;
  if (!sane || !Number.isInteger(x) || !Number.isInteger(y) || x < -4 || x > 28 || y < -4 || y > C.ROWS + 2) return undefined;
  return { kind, rot, x, y };
}

export function decodeBoard(o: unknown, kind: 'b' | 'rs' = 'b'): BoardMsg | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.m !== kind || typeof r.g !== 'string' || r.g.length > 24 * C.ROWS || typeof r.tg !== 'string') return null;
  if (![r.rd, r.h, r.s, r.l, r.a, r.pn, r.c, r.at, r.t, r.f].every(isNum)) return null;
  if (!Number.isInteger(r.h) || (r.h as number) < -1 || (r.h as number) >= KINDS) return null;
  const p = decodePiece(r.p);
  if (p === undefined) return null;
  return {
    id: typeof r.id === 'string' ? cut(r.id, 64) : undefined,
    rd: r.rd as number, g: r.g, p, h: r.h as number, s: r.s as number, l: r.l as number, alive: r.a === 1, pn: r.pn as number, c: r.c as number,
    tg: cut(r.tg, 64), at: r.at as number, t: (r.t as number) / 10, fin: r.f === 1,
  };
}

export interface CoopGrid { rd: number; g: string; score: number; lines: number; level: number; combo: number }

export const encodeCoop = (c: CoopGrid): string => JSON.stringify({ m: 'cg', rd: c.rd, g: c.g, s: c.score, l: c.lines, k: c.level, c: c.combo });

export function decodeCoop(o: unknown): CoopGrid | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.m !== 'cg' || typeof r.g !== 'string' || r.g.length > 24 * C.ROWS) return null;
  if (![r.rd, r.s, r.l, r.k, r.c].every(isNum)) return null;
  return { rd: r.rd as number, g: r.g, score: r.s as number, lines: r.l as number, level: r.k as number, combo: r.c as number };
}

export const encodeLock = (rd: number, kind: number, cells: ReadonlyArray<readonly [number, number]>): string =>
  JSON.stringify({ m: 'lk', rd, k: kind, c: cells.flat() });

export interface LockMsg { rd: number; kind: number; cells: Array<[number, number]> }

export function decodeLock(o: Record<string, unknown>): LockMsg | null {
  if (!isNum(o.rd) || !isNum(o.k) || !Array.isArray(o.c) || o.c.length < 6 || o.c.length > 10 || o.c.length % 2 !== 0 || !o.c.every(isNum)) return null;
  const cells: Array<[number, number]> = [];
  for (let i = 0; i < o.c.length; i += 2) cells.push([Math.floor(o.c[i]), Math.floor(o.c[i + 1])]);
  return { rd: o.rd, kind: Math.floor(o.k), cells };
}

export const encodeAttack = (to: string, n: number): string => JSON.stringify({ m: 'at', to, n });
export const encodeRubble = (n: number, from: string): string => JSON.stringify({ m: 'rb', n, from });
export const encodeCmd = (c: Cmd): string => JSON.stringify({ m: 'cmd', ...c });

export function decodeCmd(o: Record<string, unknown>): Cmd | null {
  if (o.c === 'start' || o.c === 'again' || o.c === 'lobby') return { c: o.c };
  if (o.c !== 'set') return null;
  const out: { c: 'set'; mode?: number; bots?: number; botLevel?: number; rounds?: number } = { c: 'set' };
  if (isNum(o.mode) && Number.isInteger(o.mode) && o.mode >= 0 && o.mode < C.MODE_NAMES.length) out.mode = o.mode;
  if (isNum(o.bots) && Number.isInteger(o.bots) && o.bots >= 0 && o.bots <= C.MAX_PLAYERS - 1) out.bots = o.bots;
  if (isNum(o.botLevel) && Number.isInteger(o.botLevel) && o.botLevel >= 0 && o.botLevel <= 2) out.botLevel = o.botLevel;
  if (isNum(o.rounds) && (C.WIN_TARGETS as readonly number[]).includes(o.rounds)) out.rounds = o.rounds;
  return out;
}

export function cleanName(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
  return cut(s || 'Player', 24) || 'Player';
}

// The settings a lobby command actually names.
export function settingsOf(c: Extract<Cmd, { c: 'set' }>): Partial<Settings> {
  const out: Partial<Settings> = {};
  if (c.mode !== undefined) out.mode = c.mode;
  if (c.bots !== undefined) out.bots = c.bots;
  if (c.botLevel !== undefined) out.botLevel = c.botLevel;
  if (c.rounds !== undefined) out.rounds = c.rounds;
  return out;
}
