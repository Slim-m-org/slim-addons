import { cut } from '../../../../web-shared/src/util.ts';
import * as C from './consts.ts';
import { ENEMY_COUNT, TOWER_COUNT } from './content.ts';
import { LEVELS } from './levels.ts';
import type { Checkpoint, Ev, Phase } from './sim-types.ts';

export const PH_LOBBY = 0;
export const PH_PLAY = 1;
export const PH_RESULTS = 2;

const PHASES: Phase[] = ['build', 'wave', 'won', 'lost'];

export interface Member {
  id: string;
  slot: number;
  name: string;
  bot: boolean;
  away: boolean;
  // A teammate let a bot play this seat until its owner is back.
  cov?: boolean;
  // A short hash of the relay's stable member id; empty when the relay is too old to send one.
  mk: string;
  kills: number;
  dealt: number;
}

export interface Settings { level: number; diff: number; endless: boolean; bots: number }
export const DEFAULT_SETTINGS: Settings = { level: 0, diff: 1, endless: false, bots: 0 };

export type TowerRow = Checkpoint['towers'][number];

export interface StateMsg {
  ep: number;
  v: number;
  ph: number;
  crew: number;
  seed: number;
  settings: Settings;
  members: Member[];
  towers: TowerRow[];
  // How many of each enemy kind got through, for the results screen.
  leaks: number[];
  // Each seat's money when the state was sent, so a new host never pays less than a purchase that is already on the board.
  money: number[];
  // The number of the last snapshot sent before this state, so a new host can tell which of the two is newer.
  sn: number;
}

export interface Snap {
  ep: number;
  n: number;
  ph: number;
  phase: Phase;
  wave: number;
  lives: number;
  buildT: number;
  spawned: number;
  speed: number;
  ready: number;
  money: number[];
  rows: number[];
  events: Ev[];
}

export type Cmd =
  | { c: 'start' }
  | { c: 'again' }
  | { c: 'lobby' }
  | { c: 'set'; level?: number; diff?: number; endless?: boolean; bots?: number }
  | { c: 'place'; kind: number; cx: number; cy: number }
  | { c: 'up'; id: number; path: 0 | 1; lvl: number }
  | { c: 'sell'; id: number }
  | { c: 'tgt'; id: number; mode: number }
  | { c: 'give'; to: number; amt: number }
  | { c: 'cover'; slot: number }
  | { c: 'ready'; on: boolean }
  | { c: 'speed'; v: number }
  | { c: 'vis'; hidden: boolean };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const int = (v: unknown, lo: number, hi: number): number | null => (isNum(v) && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

export function encodeState(s: StateMsg): string {
  return JSON.stringify({
    m: 'st', ep: s.ep, v: s.v, ph: s.ph, crew: s.crew, seed: s.seed,
    lk: s.leaks,
    mo: s.money,
    sn: s.sn,
    cfg: [s.settings.level, s.settings.diff, s.settings.endless ? 1 : 0, s.settings.bots],
    mem: s.members.map((m) => [m.id, m.slot, m.name, m.bot ? 1 : 0, m.away ? 1 : 0, m.kills, Math.round(m.dealt), m.mk, ...(m.cov ? [1] : [])]),
    tw: s.towers.flat(),
  });
}

export function decodeState(o: unknown): StateMsg | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.m !== 'st' || !isNum(r.ep) || !isNum(r.v) || !isNum(r.ph) || !isNum(r.crew) || !isNum(r.seed)) return null;
  const cfg = r.cfg;
  if (!Array.isArray(cfg) || cfg.length !== 4 || int(cfg[0], 0, LEVELS.length - 1) === null || int(cfg[1], 0, 2) === null || int(cfg[3], 0, C.MAX_SEATS - 1) === null) return null;
  if (int(r.ph, PH_LOBBY, PH_RESULTS) === null) return null;
  if (!Array.isArray(r.mem) || r.mem.length > 12 || !Array.isArray(r.tw) || r.tw.length > C.MAX_SEATS * C.MAX_TOWERS * 9 || r.tw.length % 9 !== 0) return null;
  const members: Member[] = [];
  for (const row of r.mem) {
    if (!Array.isArray(row) || row.length !== 8) return null;
    const [id, slot, name, bot, away, kills, dealt, mk, cov] = row as unknown[];
    if (typeof id !== 'string' || typeof name !== 'string' || int(slot, -1, C.MAX_SEATS - 1) === null || !isNum(kills) || !isNum(dealt)) return null;
    members.push({ id: cut(id, 64), slot: slot as number, name: cut(name, 24), bot: bot === 1, away: away === 1, ...(cov === 1 ? { cov: true } : {}), mk: typeof mk === 'string' ? cut(mk, 12) : '', kills, dealt });
  }
  const towers: TowerRow[] = [];
  for (let i = 0; i < r.tw.length; i += 9) {
    const row = r.tw.slice(i, i + 9);
    if (!row.every(isNum)) return null;
    const [id, slot, kind, cx, cy, a, b, tgt, extra] = row as number[];
    if (kind < 0 || kind >= TOWER_COUNT || slot < 0 || slot >= C.MAX_SEATS || cx < 0 || cx >= C.COLS || cy < 0 || cy >= C.ROWS) return null;
    towers.push([id, slot, kind, cx, cy, Math.min(3, Math.max(0, a)), Math.min(3, Math.max(0, b)), Math.min(3, Math.max(0, tgt)), Math.min(100000, Math.max(0, Math.floor(extra)))]);
  }
  return {
    ep: r.ep, v: r.v, ph: r.ph, crew: Math.max(1, Math.min(C.MAX_SEATS, r.crew)), seed: r.seed,
    settings: { level: cfg[0], diff: cfg[1], endless: cfg[2] === 1, bots: cfg[3] }, members, towers,
    sn: isNum(r.sn) ? (r.sn as number) : 0,
    money: Array.isArray(r.mo) && r.mo.length <= C.MAX_SEATS && r.mo.every(isNum) ? (r.mo as number[]) : [],
    leaks: Array.isArray(r.lk) && r.lk.length <= 20 && r.lk.every(isNum) ? (r.lk as number[]) : [],
  };
}

// Whole frame must fit one relay message, so events are dropped from the back until it does.
export function encodeSnap(s: Snap): string {
  let events = s.events.slice(0, 40);
  for (;;) {
    const out = JSON.stringify({
      m: 's', ep: s.ep, n: s.n, ph: s.ph, w: s.wave, ps: PHASES.indexOf(s.phase), li: s.lives, bt: Math.round(s.buildT * 10), sp: s.spawned,
      sd: s.speed, rd: s.ready, mo: s.money.map((v) => Math.floor(v)), en: s.rows, e: events,
    });
    if (out.length < C.MAX_FRAME - 160 || events.length === 0) return out;
    events = events.slice(0, Math.floor(events.length / 2));
  }
}

export function decodeSnap(o: unknown): Snap | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.m !== 's' || !isNum(r.ep) || !isNum(r.n) || !isNum(r.ph) || !isNum(r.w) || !isNum(r.ps) || !isNum(r.li) || !isNum(r.bt) || !isNum(r.sp) || !isNum(r.sd) || !isNum(r.rd)) return null;
  if (!Array.isArray(r.mo) || r.mo.length > C.MAX_SEATS || !r.mo.every(isNum)) return null;
  if (!Array.isArray(r.en) || r.en.length > C.MAX_ENEMIES * 5 || r.en.length % 5 !== 0 || !r.en.every(isNum)) return null;
  if (int(r.ph, PH_LOBBY, PH_RESULTS) === null) return null;
  if (!Array.isArray(r.e) || r.e.length > 40 || !r.e.every((x) => Array.isArray(x) && x.length <= 40 && x.every(isNum))) return null;
  const phase = PHASES[r.ps];
  if (!phase) return null;
  const rows = r.en as number[];
  for (let i = 0; i < rows.length; i += 5) if (!Number.isInteger(rows[i + 1]) || rows[i + 1] < 0 || Math.floor(rows[i + 1] / 4) >= ENEMY_COUNT) return null;
  return {
    ep: r.ep, n: r.n, ph: r.ph, phase, wave: r.w, lives: r.li, buildT: r.bt / 10, spawned: r.sp, speed: Math.min(3, Math.max(1, r.sd)), ready: r.rd,
    money: r.mo as number[], rows, events: r.e as Ev[],
  };
}

// Mines on the road as [tower id, x, y] in tenths of a cell, so a new host can put them back.
export type MineRow = [number, number, number];

export function encodeMines(rows: MineRow[]): string {
  return JSON.stringify({ m: 'mz', mi: rows.slice(0, 120).flat() });
}

export function decodeMines(o: unknown): MineRow[] | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.m !== 'mz' || !Array.isArray(r.mi) || r.mi.length % 3 !== 0 || r.mi.length > 360 || !r.mi.every(isNum)) return null;
  const out: MineRow[] = [];
  for (let i = 0; i < r.mi.length; i += 3) out.push([r.mi[i], r.mi[i + 1], r.mi[i + 2]]);
  return out;
}

// Short and stable, so the host snapshot can carry who owns each seat without the relay's whole member id.
export function memberKey(member: string | undefined): string {
  if (!member) return '';
  let h = 2166136261;
  for (const c of member) h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 16777619) >>> 0;
  return h.toString(36).padStart(7, '0');
}

export function encodeCmd(c: Cmd): string {
  return JSON.stringify({ m: 'cmd', ...c });
}

export function decodeCmd(o: Record<string, unknown>): Cmd | null {
  switch (o.c) {
    case 'start': case 'again': case 'lobby': return { c: o.c };
    case 'set': {
      const out: { c: 'set'; level?: number; diff?: number; endless?: boolean; bots?: number } = { c: 'set' };
      const level = int(o.level, 0, 1);
      const diff = int(o.diff, 0, 2);
      const bots = int(o.bots, 0, C.MAX_SEATS - 1);
      if (level !== null) out.level = level;
      if (diff !== null) out.diff = diff;
      if (bots !== null) out.bots = bots;
      if (typeof o.endless === 'boolean') out.endless = o.endless;
      return out;
    }
    case 'place': {
      const kind = int(o.kind, 0, TOWER_COUNT - 1);
      const cx = int(o.cx, 0, C.COLS - 1);
      const cy = int(o.cy, 0, C.ROWS - 1);
      return kind === null || cx === null || cy === null ? null : { c: 'place', kind, cx, cy };
    }
    case 'up': {
      const id = int(o.id, 1, 1e9);
      const path = int(o.path, 0, 1);
      const lvl = int(o.lvl, 0, 3);
      return id === null || path === null || lvl === null ? null : { c: 'up', id, path: path as 0 | 1, lvl };
    }
    case 'sell': {
      const id = int(o.id, 1, 1e9);
      return id === null ? null : { c: 'sell', id };
    }
    case 'tgt': {
      const id = int(o.id, 1, 1e9);
      const mode = int(o.mode, 0, 3);
      return id === null || mode === null ? null : { c: 'tgt', id, mode };
    }
    case 'give': {
      const to = int(o.to, 0, C.MAX_SEATS - 1);
      const amt = int(o.amt, 1, 100000);
      return to === null || amt === null ? null : { c: 'give', to, amt };
    }
    case 'cover': {
      const slot = int(o.slot, 0, C.MAX_SEATS - 1);
      return slot === null ? null : { c: 'cover', slot };
    }
    case 'ready': return typeof o.on === 'boolean' ? { c: 'ready', on: o.on } : null;
    case 'vis': return typeof o.hidden === 'boolean' ? { c: 'vis', hidden: o.hidden } : null;
    case 'speed': {
      const v = int(o.v, 1, 3);
      return v === null ? null : { c: 'speed', v };
    }
    default: return null;
  }
}

export function cleanName(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
  return cut(s, 24) || 'Player';
}
