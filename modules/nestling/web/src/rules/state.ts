import { BIRDS } from '../data/index.ts';
import { GOALS, PRIVATE, WEATHER } from '../data/season.ts';
import { FOODS, HABS, SLOTS, type BirdOn, type Food, type Mods, type Stock } from './types.ts';
import type { Fx } from './types.ts';

export type Choice = number;
export interface Seat {
  name: string;
  bot: boolean;
  hand: number[];
  food: Stock;
  board: BirdOn[][];
  goal: string;
  opts: string[];
  bonus: number;
  goalPts: number;
  turns: number;
  disc: number;
}
export type PendKind = 'keep' | 'act' | 'food' | 'egg' | 'pantry' | 'yn' | 'card';
export interface Pend { seat: number; kind: PendKind; opts: number[]; pay?: boolean; job?: Job }
export interface Job { o: number; b: [number, number] | null; fx: Fx; noEcho?: boolean }
// A note is one public line of what happened: [kind, seat, ...numbers].
export type Note = Array<string | number>;
export interface Settings { rounds: number }
export interface Game {
  seed: number;
  rs: number;
  rounds: number;
  seats: Seat[];
  deck: number[];
  discard: number[];
  display: number[];
  bag: Food[];
  pantry: Food[];
  weather: string[];
  goals: string[];
  round: number;
  start: number;
  active: number;
  phase: 'setup' | 'turn' | 'over';
  pend: Pend | null;
  q: Job[];
  sp: Job[];
  fired: string[];
  extra: boolean;
  bonusTurn: boolean;
  dusk: number;
  open: boolean;
  lastBy: number;
  v: number;
  reveal: number;
  turnAt: number;
  notes: Note[];
  best: number[];
  gp: number[][];
}

export const ROUND_TURNS = [5, 5, 4, 4];
export const SHORT_TURNS = [5, 4, 4];
export const FULL_TURNS = [6, 6, 5, 5, 4, 4];
export const DISPLAY = 3;
export const PANTRY = 5;
export const BAG_PER_FOOD = 7;
export const START_HAND = 5;

export function rnd(g: { rs: number }): number {
  g.rs = (g.rs + 0x6d2b79f5) >>> 0;
  let t = g.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function shuffled<T>(g: Game, items: T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd(g) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const emptyStock = (): Stock => ({ seed: 0, berry: 0, grub: 0, fish: 0 });
export const total = (s: Stock): number => s.seed + s.berry + s.grub + s.fish;

export function mods(g: Game): Mods {
  const base: Mods = { forage: 0, nest: 0, study: 0, discount: 0, turns: 0, dusk: 0, doubleHab: '' };
  const w = WEATHER.find((x) => x.id === g.weather[g.round]);
  return { ...base, ...w?.mods };
}

export function note(g: Game, ...n: Note): void {
  g.notes.push(n);
}

export function reveal(g: Game): void {
  g.reveal = g.v;
}

export function draw1(g: Game): number | null {
  if (g.deck.length === 0 && g.discard.length > 0) {
    g.deck = shuffled(g, g.discard);
    g.discard = [];
  }
  reveal(g);
  return g.deck.pop() ?? null;
}

export function refillPantry(g: Game): void {
  while (g.pantry.length < PANTRY && g.bag.length > 0) {
    const i = Math.floor(rnd(g) * g.bag.length);
    g.pantry.push(g.bag.splice(i, 1)[0]);
    reveal(g);
  }
}

export function refillDisplay(g: Game): void {
  while (g.display.length < DISPLAY) {
    const c = draw1(g);
    if (c === null) return;
    g.display.push(c);
  }
}

function newSeat(name: string, bot: boolean): Seat {
  const food = emptyStock();
  for (const f of FOODS) food[f] = 1;
  return { name, bot, hand: [], food, board: HABS.map(() => []), goal: '', opts: [], bonus: 0, goalPts: 0, turns: 0, disc: 0 };
}

export interface Roster { name: string; bot: boolean; uid?: string }

export function create(seed: number, roster: Roster[], rounds: number): Game {
  const g: Game = {
    seed, rs: seed >>> 0, rounds, seats: roster.map((r) => newSeat(r.name, r.bot)), deck: [], discard: [], display: [],
    bag: [], pantry: [], weather: [], goals: [], round: 0, start: 0, active: 0, phase: 'setup', pend: null, q: [], sp: [], fired: [],
    extra: false, bonusTurn: false, dusk: -1, open: false, lastBy: -1, v: 0, reveal: 0, turnAt: 0, notes: [], best: [], gp: [],
  };
  g.best = g.seats.map(() => 0);
  g.deck = shuffled(g, BIRDS.map((_, i) => i));
  for (const f of FOODS) for (let i = 0; i < BAG_PER_FOOD; i++) g.bag.push(f);
  g.weather = shuffled(g, WEATHER.map((w) => w.id)).slice(0, rounds);
  g.goals = shuffled(g, GOALS.map((x) => x.id)).slice(0, rounds);
  g.start = Math.floor(rnd(g) * g.seats.length);
  const privs = shuffled(g, PRIVATE.map((p) => p.id));
  g.seats.forEach((s, i) => {
    for (let k = 0; k < START_HAND; k++) s.hand.push(g.deck.pop() as number);
    s.opts = [privs[i * 2], privs[i * 2 + 1]];
    if (s.bot) s.goal = s.opts[0];
  });
  refillPantry(g);
  refillDisplay(g);
  g.reveal = 0;
  return g;
}

export const slotCount = (s: Seat): number => s.board.reduce((n, r) => n + r.length, 0);
export const SLOT_MAX = SLOTS;
