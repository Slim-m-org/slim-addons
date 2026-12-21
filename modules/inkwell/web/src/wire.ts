import { type Chunk, validChunk, validRub } from './board.ts';
import type { Award } from './awards.ts';
import { DEFAULT_SETTINGS, INK_CHOICES, MAX_CHAT, MAX_ERASE_IDS, MAX_PLAYERS, ROUND_CHOICES, TIME_CHOICES, type InkLevel } from './consts.ts';
import { cleanName } from './util.ts';
import { isFiniteInt } from '../../../../web-shared/src/util.ts';
import { isCustomWord, MAX_CUSTOM_CHARS, MAX_CUSTOM_WORDS } from './custom.ts';
import { THEMES } from './words.ts';

export type Phase = 'lobby' | 'choose' | 'draw' | 'reveal' | 'results';

// Custom words travel in the state so a new host keeps them, which is why there are only a few.

export interface Settings { rounds: number; drawSec: number; hints: boolean; words: 'all' | 'easy'; ink: InkLevel; theme: string; custom: string[] }

// How the points of a finished game were earned, sent only with the results.
export interface Results { awards: Award[]; split: Array<[string, number, number]> }

// What a new host needs besides the public state to carry on a match: tallies for the awards, this turn's payouts, the words played.
export interface Carry {
  turn: number;
  points: number[];
  used: string[];
  tally: Array<[string, number, number, number, number, number, number]>;
}

export const emptyCarry = (): Carry => ({ turn: 0, points: [], used: [], tally: [] });

export interface PlayerView {
  id: string;
  // A short hash of the relay's member id, so a new host can give a returning player their seat.
  key: string;
  name: string;
  score: number;
  // Points won this turn, shown while the answer is up.
  gain: number;
  // How the gain was made up, for the reveal card.
  why: string;
  guessed: boolean;
  here: boolean;
  // Cannot guess until the next turn starts.
  watching: boolean;
  // Hints bought this turn, so a new host keeps charging for them.
  hints: number;
}

export interface PublicState {
  phase: Phase;
  round: number;
  turn: number;
  drawer: string;
  players: PlayerView[];
  // Ids still to draw this round after the current drawer.
  queue: string[];
  settings: Settings;
  // Milliseconds left in this phase.
  left: number;
  // Milliseconds the drawing turn lasts; a harder word runs longer than the base time.
  total: number;
  // Underscores for the hidden word, or the word itself once it is revealed.
  pattern: string;
  note: string;
  host: string;
  results: Results;
}

export type ToHost =
  | { t: 'g'; s: string }
  | { t: 'pick'; i: number }
  | { t: 'hint' }
  | { t: 'sync' }
  | { t: 'hold' }
  | { t: 'word'; w: string }
  | ({ t: 's' } & Chunk)
  | { t: 'u' }
  | { t: 'y' }
  | { t: 'e'; ids: number[] }
  | { t: 'rb'; g: number; r: number; p: number[] }
  | { t: 'x' };

export type FromHost =
  | { t: 'st'; s: PublicState }
  | ({ t: 's'; r?: 1 } & Chunk)
  | { t: 'sb'; c: Chunk[] }
  | { t: 'u' }
  | { t: 'y' }
  | { t: 'e'; ids: number[] }
  | { t: 'rb'; g: number; r: number; p: number[] }
  | { t: 'x' }
  | { t: 'rs' }
  | { t: 'c'; f: string; s: string; h?: 1 }
  | { t: 'ok'; f: string; pts: number }
  | { t: 'near'; s: string }
  | { t: 'sys'; s: string }
  | ({ t: 'cy' } & Carry)
  | { t: 'wd'; words: string[] }
  | { t: 'mine'; w: string }
  | { t: 'hintl'; i: number; ch: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null);

function chunkOf(o: Record<string, unknown>): Chunk | null {
  const p = o.p;
  if (!Array.isArray(p)) return null;
  const c: Chunk = { id: o.id as number, kind: (o.k ?? 0) as number, color: o.c as number, width: o.w as number, at: o.at as number, pts: p as number[] };
  return validChunk(c) ? c : null;
}

export const encodeChunk = (c: Chunk, replay = false): string => JSON.stringify({ t: 's', id: c.id, k: c.kind, c: c.color, w: c.width, at: c.at, p: c.pts, ...(replay ? { r: 1 } : {}) });

const packChunk = (c: Chunk): unknown[] => [c.id, c.kind, c.color, c.width, c.at, c.pts];

export const encodeBatch = (cs: readonly Chunk[]): string => JSON.stringify({ t: 'sb', c: cs.map(packChunk) });

// Chunks that fit one frame together, for a player catching up on a busy picture.
export function batchChunks(cs: readonly Chunk[], limit = 3600): Chunk[][] {
  const out: Chunk[][] = [];
  let cur: Chunk[] = [];
  let size = 20;
  for (const c of cs) {
    const n = JSON.stringify(packChunk(c)).length + 1;
    if (cur.length && size + n > limit) {
      out.push(cur);
      cur = [];
      size = 20;
    }
    cur.push(c);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

function unpackBatch(raw: unknown): Chunk[] | null {
  if (!Array.isArray(raw) || raw.length > 200) return null;
  const out: Chunk[] = [];
  for (const a of raw) {
    if (!Array.isArray(a) || a.length !== 6 || !Array.isArray(a[5])) return null;
    const c: Chunk = { id: a[0], kind: a[1], color: a[2], width: a[3], at: a[4], pts: a[5] };
    if (!validChunk(c)) return null;
    out.push(c);
  }
  return out;
}

function parseRub(d: Record<string, unknown>): { t: 'rb'; g: number; r: number; p: number[] } | null {
  const { g, r, p } = d;
  return Array.isArray(p) && validRub(g as number, r as number, p as number[]) ? { t: 'rb', g: g as number, r: r as number, p: p as number[] } : null;
}

function idList(v: unknown): number[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_ERASE_IDS) return null;
  return v.every((x) => isFiniteInt(x, 0, 1e6)) ? (v as number[]) : null;
}

export function parseToHost(d: unknown): ToHost | null {
  if (!isObj(d)) return null;
  switch (d.t) {
    case 'g': {
      const s = text(d.s, MAX_CHAT * 2);
      return s ? { t: 'g', s } : null;
    }
    case 'pick': return isFiniteInt(d.i, 0, 5) ? { t: 'pick', i: d.i } : null;
    case 'hint': return { t: 'hint' };
    case 'sync': return { t: 'sync' };
    case 'hold': return { t: 'hold' };
    case 'word': {
      const w = text(d.w, 40);
      return w ? { t: 'word', w } : null;
    }
    case 's': {
      const c = chunkOf(d);
      return c ? { t: 's', ...c } : null;
    }
    case 'u': return { t: 'u' };
    case 'y': return { t: 'y' };
    case 'e': {
      const ids = idList(d.ids);
      return ids ? { t: 'e', ids } : null;
    }
    case 'rb': return parseRub(d);
    case 'x': return { t: 'x' };
    default: return null;
  }
}

export function cleanSettings(raw: unknown): Settings {
  const o = isObj(raw) ? raw : {};
  const rounds = ROUND_CHOICES.includes(o.rounds as never) ? (o.rounds as number) : DEFAULT_SETTINGS.rounds;
  const drawSec = TIME_CHOICES.includes(o.drawSec as never) ? (o.drawSec as number) : DEFAULT_SETTINGS.drawSec;
  const ink = INK_CHOICES.includes(o.ink as never) ? (o.ink as InkLevel) : DEFAULT_SETTINGS.ink;
  const theme = typeof o.theme === 'string' && (THEMES as readonly string[]).includes(o.theme) ? o.theme : 'any';
  return { rounds, drawSec, hints: o.hints !== false, words: o.words === 'easy' ? 'easy' : 'all', ink, theme, custom: cleanCustom(o.custom) };
}

function cleanCustom(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  let chars = 0;
  for (const w of raw) {
    if (!isCustomWord(w) || out.includes(w) || chars + w.length > MAX_CUSTOM_CHARS) continue;
    out.push(w);
    chars += w.length;
    if (out.length >= MAX_CUSTOM_WORDS) break;
  }
  return out;
}

const int = (v: unknown, max: number): v is number => isFiniteInt(v, 0, max);

function cleanCarry(d: Record<string, unknown>): Carry | null {
  if (!int(d.turn, 1e6) || !Array.isArray(d.points) || d.points.length > MAX_PLAYERS || !Array.isArray(d.used) || d.used.length > 80 || !Array.isArray(d.tally) || d.tally.length > MAX_PLAYERS) return null;
  const points = d.points.filter((v): v is number => int(v, 1e5));
  const used = d.used.filter((w): w is string => typeof w === 'string' && w.length <= 40);
  const tally: Carry['tally'] = [];
  for (const a of d.tally) {
    if (Array.isArray(a) && a.length === 7 && typeof a[0] === 'string' && a[0].length <= 64 && a.slice(1).every((v) => int(v, 1e8))) tally.push(a as Carry['tally'][number]);
  }
  return { turn: d.turn, points, used, tally };
}

export const emptyResults = (): Results => ({ awards: [], split: [] });

const AWARD_KINDS = ['artist', 'eye', 'first', 'fast'];

function cleanResults(raw: unknown): Results {
  if (!isObj(raw)) return emptyResults();
  const awards: Award[] = [];
  if (Array.isArray(raw.awards)) {
    for (const a of raw.awards.slice(0, 4)) {
      if (Array.isArray(a) && AWARD_KINDS.includes(a[0]) && typeof a[1] === 'string' && a[1].length <= 64 && isFiniteInt(a[2], 0, 1e7)) awards.push([a[0], a[1], a[2]]);
    }
  }
  const split: Results['split'] = [];
  if (Array.isArray(raw.split)) {
    for (const a of raw.split.slice(0, MAX_PLAYERS)) {
      if (Array.isArray(a) && typeof a[0] === 'string' && a[0].length <= 64 && isFiniteInt(a[1], 0, 1e7) && isFiniteInt(a[2], 0, 1e7)) split.push([a[0], a[1], a[2]]);
    }
  }
  return { awards, split };
}

// Players travel as arrays so a full roster of long names stays inside one relay frame.
export const packPlayer = (p: PlayerView): unknown[] => [p.id, p.name, p.score, p.gain, p.why, p.guessed ? 1 : 0, p.here ? 1 : 0, p.watching ? 1 : 0, p.hints, p.key];

export const packState = (s: PublicState): unknown => ({ ...s, players: s.players.map(packPlayer) });

function unpackPlayer(a: unknown[]): unknown {
  const [id, name, score, gain, why, guessed, here, watching, hints, key] = a;
  return { id, name, score, gain, why, guessed: guessed === 1, here: here !== 0, watching: watching === 1, hints, key };
}

function cleanPlayer(raw: unknown): PlayerView | null {
  const v = Array.isArray(raw) ? unpackPlayer(raw) : raw;
  if (!isObj(v)) return null;
  const id = text(v.id, 64);
  if (!id) return null;
  return {
    id,
    name: cleanName(v.name),
    score: isFiniteInt(v.score, -1e6, 1e6) ? v.score : 0,
    gain: isFiniteInt(v.gain, 0, 1e5) ? v.gain : 0,
    why: text(v.why, 80) ?? '',
    guessed: v.guessed === true,
    here: v.here !== false,
    watching: v.watching === true,
    hints: isFiniteInt(v.hints, 0, 2) ? v.hints : 0,
    key: typeof v.key === 'string' && /^[a-z0-9]{0,14}$/.test(v.key) ? v.key : '',
  };
}

const PHASES: Phase[] = ['lobby', 'choose', 'draw', 'reveal', 'results'];

export function cleanState(raw: unknown): PublicState | null {
  if (!isObj(raw) || !PHASES.includes(raw.phase as Phase) || !Array.isArray(raw.players) || raw.players.length > MAX_PLAYERS) return null;
  const players: PlayerView[] = [];
  for (const p of raw.players) {
    const c = cleanPlayer(p);
    if (c) players.push(c);
  }
  const settings = cleanSettings(raw.settings);
  const queue = Array.isArray(raw.queue) ? raw.queue.filter((x): x is string => typeof x === 'string' && x.length <= 64).slice(0, MAX_PLAYERS) : [];
  return {
    phase: raw.phase as Phase,
    round: isFiniteInt(raw.round, 0, 99) ? raw.round : 0,
    turn: isFiniteInt(raw.turn, 0, 1e6) ? raw.turn : 0,
    drawer: text(raw.drawer, 64) ?? '',
    players,
    queue,
    settings,
    left: isFiniteInt(raw.left, 0, 1e7) ? raw.left : 0,
    total: isFiniteInt(raw.total, 1, 1e7) ? raw.total : settings.drawSec * 1000,
    pattern: text(raw.pattern, 60) ?? '',
    note: text(raw.note, 120) ?? '',
    host: text(raw.host, 64) ?? '',
    results: cleanResults(raw.results),
  };
}

export function parseFromHost(d: unknown): FromHost | null {
  if (!isObj(d)) return null;
  switch (d.t) {
    case 'st': {
      const s = cleanState(d.s);
      return s ? { t: 'st', s } : null;
    }
    case 's': {
      const c = chunkOf(d);
      return c ? { t: 's', ...c, ...(d.r === 1 ? { r: 1 as const } : {}) } : null;
    }
    case 'sb': {
      const c = unpackBatch(d.c);
      return c ? { t: 'sb', c } : null;
    }
    case 'u': return { t: 'u' };
    case 'y': return { t: 'y' };
    case 'e': {
      const ids = idList(d.ids);
      return ids ? { t: 'e', ids } : null;
    }
    case 'rb': return parseRub(d);
    case 'x': return { t: 'x' };
    case 'rs': return { t: 'rs' };
    case 'c': {
      const f = text(d.f, 64);
      const s = text(d.s, MAX_CHAT * 2);
      return f && s ? { t: 'c', f, s, ...(d.h === 1 ? { h: 1 as const } : {}) } : null;
    }
    case 'ok': {
      const f = text(d.f, 64);
      return f ? { t: 'ok', f, pts: isFiniteInt(d.pts, 0, 1e5) ? d.pts : 0 } : null;
    }
    case 'near':
    case 'sys': {
      const s = text(d.s, 160);
      return s ? { t: d.t, s } : null;
    }
    case 'cy': {
      const c = cleanCarry(d);
      return c ? { t: 'cy', ...c } : null;
    }
    case 'wd': {
      if (!Array.isArray(d.words) || d.words.length > 6) return null;
      const words = d.words.filter((w): w is string => typeof w === 'string' && w.length <= 40);
      return words.length ? { t: 'wd', words } : null;
    }
    case 'mine': {
      const w = text(d.w, 40);
      return w ? { t: 'mine', w } : null;
    }
    case 'hintl': {
      const ch = text(d.ch, 2);
      return isFiniteInt(d.i, 0, 60) && ch ? { t: 'hintl', i: d.i, ch } : null;
    }
    default: return null;
  }
}
