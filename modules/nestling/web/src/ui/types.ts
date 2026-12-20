import type { Seat } from '../rules/state.ts';
import type { Act } from '../rules/game.ts';
import type { BirdOn, Stock } from '../rules/types.ts';
import type { PrivView, PubView, SeatView } from '../view.ts';
import type { CardSheet } from './sheets.ts';

// What the table screen needs from whoever runs the game: a live session or the tutorial.
export interface Model {
  view: PubView | null;
  priv: PrivView | null;
  seat: number;
  act(a: Act): boolean;
  undo(): void;
  claim(i: number): void;
  nudge(): void;
  cover(seat: number): void;
  readonly name: string;
  nudgeLine(): string;
  nudgeWait(): number;
  nudgeNote(): string;
}

export interface Mode {
  k: 'none' | 'forage' | 'nest' | 'study' | 'welcome';
  picks: number[];
  card: number;
  hab: number;
  pay: number[];
}

export const NO_MODE: Mode = { k: 'none', picks: [], card: -1, hab: -1, pay: [] };

export interface Env {
  model: Model;
  cards: CardSheet;
  hints: boolean;
  cue(name: string): void;
}

export const boardOf = (s: SeatView): BirdOn[][] => s.board.map((row) => row.map(([c, eggs]) => ({ c, eggs })));
export const stockOf = (f: number[]): Stock => ({ seed: f[0], berry: f[1], grub: f[2], fish: f[3] });

// Scoring reads only the board, food and goal of a seat, which a public view has.
export const seatLike = (s: SeatView): Seat => ({ ...s, board: boardOf(s), food: stockOf(s.food), hand: [], opts: [] }) as unknown as Seat;
