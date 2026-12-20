import { describeFx } from './rules/describe.ts';
import { breakdown, type Breakdown } from './rules/score.ts';
import { canUndo, waitingOn } from './rules/game.ts';
import { mods, type Game, type Note } from './rules/state.ts';
import type { Mods } from './rules/types.ts';

export interface SeatView {
  name: string;
  bot: boolean;
  away: boolean;
  open: boolean;
  handN: number;
  food: number[];
  board: number[][][];
  turns: number;
  bonus: number;
  goalPts: number;
  goal: string;
}

export interface PendView { seat: number; kind: string; opts: number[]; pay: boolean; text: string; src: number[] | null }

export interface PubView {
  v: number;
  tid: string;
  phase: 'setup' | 'turn' | 'over';
  rounds: number;
  round: number;
  start: number;
  active: number;
  pend: PendView | null;
  waiting: number[];
  swap: boolean;
  pantry: number[];
  display: number[];
  deckN: number;
  discard?: number[];
  weather: string[];
  goals: string[];
  mods: Mods;
  disc: number[];
  seats: SeatView[];
  undo: number;
  scores: Breakdown[] | null;
  chains: number[];
  goalPts: number[][];
}

function pendText(p: NonNullable<Game['pend']>): string {
  if (!p.job) return '';
  return p.pay ? 'Pay 1 food' : describeFx(p.job.fx);
}

function pendView(p: NonNullable<Game['pend']>): PendView {
  const b = p.job?.b;
  return { seat: p.seat, kind: p.kind, opts: p.opts, pay: !!p.pay, text: pendText(p), src: b ? [p.job?.o ?? 0, b[0], b[1]] : null };
}

const FOOD_ORDER = ['seed', 'berry', 'grub', 'fish'] as const;

export function snapshot(g: Game, tid: string, away: boolean[], swap: boolean, open: boolean[]): PubView {
  const over = g.phase === 'over';
  const undoSeat = g.lastBy >= 0 && canUndo(g, g.lastBy) ? g.lastBy : -1;
  return {
    v: g.v,
    tid,
    phase: g.phase,
    rounds: g.rounds,
    round: g.round,
    start: g.start,
    active: g.active,
    pend: g.pend ? pendView(g.pend) : null,
    waiting: waitingOn(g),
    swap,
    pantry: g.pantry.map((f) => FOOD_ORDER.indexOf(f)),
    display: g.display.slice(),
    deckN: g.deck.length,
    discard: g.discard.slice(),
    weather: g.weather,
    goals: g.goals,
    mods: mods(g),
    disc: g.seats.map((s) => s.disc),
    seats: g.seats.map((s, i) => ({
      name: s.name,
      bot: s.bot,
      away: !!away[i],
      open: !!open[i],
      handN: s.hand.length,
      food: FOOD_ORDER.map((f) => s.food[f]),
      board: s.board.map((row) => row.map((b) => [b.c, b.eggs])),
      turns: s.turns,
      bonus: s.bonus,
      goalPts: s.goalPts,
      goal: over ? s.goal : '',
    })),
    undo: undoSeat,
    scores: over ? g.seats.map((_, i) => breakdown(g, i)) : null,
    chains: over ? g.best.slice() : [],
    goalPts: over ? g.gp.map((r) => r.slice()) : [],
  };
}

export interface PrivView { v: number; seat: number; hand: number[]; goal: string; opts: string[] }

export function privateView(g: Game, seat: number): PrivView {
  const s = g.seats[seat];
  return { v: g.v, seat, hand: s ? s.hand.slice() : [], goal: s?.goal ?? '', opts: s && !s.goal ? s.opts : [] };
}

export type Frame =
  | { t: 'G'; v: number; g: Omit<PubView, 'seats'> & { seats: Array<Omit<SeatView, 'board'>> } }
  | { t: 'P'; v: number; i: number; b: number[][][] }
  | { t: 'H'; p: PrivView }
  | { t: 'N'; v: number; n: Note[] };

// The public table as several frames, each small enough for one message.
export function frames(view: PubView): Frame[] {
  const seats = view.seats.map(({ board: _board, ...rest }) => rest);
  const out: Frame[] = [{ t: 'G', v: view.v, g: { ...view, seats } }];
  view.seats.forEach((s, i) => out.push({ t: 'P', v: view.v, i, b: s.board }));
  return out;
}

// Puts a view back together; it is complete once every seat's board of the same version has arrived.
export class Assembler {
  private g: Extract<Frame, { t: 'G' }> | null = null;
  private readonly boards = new Map<number, number[][][]>();

  feed(f: Frame): PubView | null {
    if (f.t === 'G') {
      this.g = f;
      this.boards.clear();
    } else if (f.t === 'P' && this.g && f.v === this.g.v) this.boards.set(f.i, f.b);
    return this.done();
  }

  private done(): PubView | null {
    const g = this.g;
    if (!g || this.boards.size < g.g.seats.length) return null;
    const seats = g.g.seats.map((s, i) => ({ ...s, board: this.boards.get(i) ?? [] }));
    this.g = null;
    this.boards.clear();
    return { ...g.g, seats };
  }
}
