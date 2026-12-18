import { type Chunk, validChunk } from './board.ts';
import { DEFAULT_SETTINGS, MAX_CHAT, MAX_PLAYERS, ROUND_CHOICES, TIME_CHOICES } from './consts.ts';
import { cleanName, isFiniteInt } from './util.ts';

export type Phase = 'lobby' | 'choose' | 'draw' | 'reveal' | 'results';

export interface Settings { rounds: number; drawSec: number; hints: boolean; words: 'all' | 'easy' }

export interface PlayerView {
  id: string;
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
  // Underscores for the hidden word, or the word itself once it is revealed.
  pattern: string;
  note: string;
  host: string;
}

export type ToHost =
  | { t: 'g'; s: string }
  | { t: 'pick'; i: number }
  | { t: 'hint' }
  | { t: 'sync' }
  | { t: 'again' }
  | { t: 'word'; w: string }
  | ({ t: 's' } & Chunk)
  | { t: 'u' }
  | { t: 'x' };

export type FromHost =
  | { t: 'st'; s: PublicState }
  | ({ t: 's'; r?: 1 } & Chunk)
  | { t: 'u' }
  | { t: 'x' }
  | { t: 'rs' }
  | { t: 'c'; f: string; s: string; h?: 1 }
  | { t: 'ok'; f: string; pts: number }
  | { t: 'near'; s: string }
  | { t: 'sys'; s: string }
  | { t: 'wd'; words: string[] }
  | { t: 'mine'; w: string }
  | { t: 'hintl'; i: number; ch: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null);

function chunkOf(o: Record<string, unknown>): Chunk | null {
  const p = o.p;
  if (!Array.isArray(p)) return null;
  const c: Chunk = { id: o.id as number, color: o.c as number, width: o.w as number, at: o.at as number, pts: p as number[] };
  return validChunk(c) ? c : null;
}

export const encodeChunk = (c: Chunk, replay = false): string => JSON.stringify({ t: 's', id: c.id, c: c.color, w: c.width, at: c.at, p: c.pts, ...(replay ? { r: 1 } : {}) });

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
    case 'again': return { t: 'again' };
    case 'word': {
      const w = text(d.w, 40);
      return w ? { t: 'word', w } : null;
    }
    case 's': {
      const c = chunkOf(d);
      return c ? { t: 's', ...c } : null;
    }
    case 'u': return { t: 'u' };
    case 'x': return { t: 'x' };
    default: return null;
  }
}

export function cleanSettings(raw: unknown): Settings {
  const o = isObj(raw) ? raw : {};
  const rounds = ROUND_CHOICES.includes(o.rounds as never) ? (o.rounds as number) : DEFAULT_SETTINGS.rounds;
  const drawSec = TIME_CHOICES.includes(o.drawSec as never) ? (o.drawSec as number) : DEFAULT_SETTINGS.drawSec;
  return { rounds, drawSec, hints: o.hints !== false, words: o.words === 'easy' ? 'easy' : 'all' };
}

// Players travel as arrays so a full roster of long names stays inside one relay frame.
export const packPlayer = (p: PlayerView): unknown[] => [p.id, p.name, p.score, p.gain, p.why, p.guessed ? 1 : 0, p.here ? 1 : 0, p.watching ? 1 : 0, p.hints];

export const packState = (s: PublicState): unknown => ({ ...s, players: s.players.map(packPlayer) });

function unpackPlayer(a: unknown[]): unknown {
  const [id, name, score, gain, why, guessed, here, watching, hints] = a;
  return { id, name, score, gain, why, guessed: guessed === 1, here: here !== 0, watching: watching === 1, hints };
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
  const queue = Array.isArray(raw.queue) ? raw.queue.filter((x): x is string => typeof x === 'string' && x.length <= 64).slice(0, MAX_PLAYERS) : [];
  return {
    phase: raw.phase as Phase,
    round: isFiniteInt(raw.round, 0, 99) ? raw.round : 0,
    turn: isFiniteInt(raw.turn, 0, 1e6) ? raw.turn : 0,
    drawer: text(raw.drawer, 64) ?? '',
    players,
    queue,
    settings: cleanSettings(raw.settings),
    left: isFiniteInt(raw.left, 0, 1e7) ? raw.left : 0,
    pattern: text(raw.pattern, 60) ?? '',
    note: text(raw.note, 120) ?? '',
    host: text(raw.host, 64) ?? '',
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
    case 'u': return { t: 'u' };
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
