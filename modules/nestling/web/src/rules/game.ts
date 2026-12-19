import { BIRDS } from '../data/index.ts';
import { actionSize, validPay, welcomeCost } from './bonus.ts';
import { dec, drawCards, emit, pay, putEgg, resolve, run } from './effects.ts';
import { awardGoal } from './score.ts';
import {
  FULL_TURNS, ROUND_TURNS, SHORT_TURNS, create, mods, note, refillDisplay, refillPantry, reveal, type Game, type Roster,
} from './state.ts';
import { FOODS, HABS, SLOTS, type Food } from './types.ts';

export type Act =
  | { t: 'k'; s: number; i: number }
  | { t: 'f'; p: number[] }
  | { t: 'w'; c: number; h: number; pay: number[] }
  | { t: 'n'; e: number[] }
  | { t: 's'; d: number[] }
  | { t: 'c'; v: number }
  | { t: 'x'; n: string; u: string };

export interface Config { seed: number; roster: Roster[]; rounds: number }

export function newGame(cfg: Config): Game {
  const g = create(cfg.seed, cfg.roster, cfg.rounds);
  g.pend = { seat: -1, kind: 'keep', opts: [0, 1] };
  settle(g);
  return g;
}

function turnsFor(g: Game): number {
  const plan = g.rounds <= 3 ? SHORT_TURNS : g.rounds >= 5 ? FULL_TURNS : ROUND_TURNS;
  return plan[g.round] ?? 4;
}

function startRound(g: Game): void {
  const m = mods(g);
  for (const s of g.seats) {
    s.turns = Math.max(1, turnsFor(g) + m.turns);
    s.disc = m.discount > 0 ? 1 : 0;
  }
  g.active = g.start;
  g.pend = { seat: g.active, kind: 'act', opts: [] };
  g.turnAt = g.v;
  note(g, 'r', g.round);
}

function closeRound(g: Game): void {
  const goal = g.goals[g.round];
  const gain = awardGoal(g, goal);
  g.seats.forEach((s, i) => {
    s.goalPts += gain[i];
  });
  g.gp.push(gain);
  note(g, 'g', g.round, ...gain);
  g.dusk = -1;
  if (g.round + 1 >= g.rounds) {
    g.phase = 'over';
    return;
  }
  g.round++;
  g.start = (g.start + 1) % g.seats.length;
  startRound(g);
}

function nextTurn(g: Game): void {
  const s = g.seats[g.active];
  if (g.extra) {
    g.extra = false;
    g.bonusTurn = true;
    g.pend = { seat: g.active, kind: 'act', opts: [] };
      return;
  }
  g.bonusTurn = false;
  s.turns--;
  const n = g.seats.length;
  for (let k = 1; k <= n; k++) {
    const idx = (g.active + k) % n;
    if (g.seats[idx].turns > 0) {
      g.active = idx;
      g.pend = { seat: idx, kind: 'act', opts: [] };
          return;
    }
  }
  g.dusk = 0;
}

function duskStep(g: Game): void {
  const n = g.seats.length;
  if (g.dusk >= n) {
    closeRound(g);
    return;
  }
  const s = (g.start + g.dusk) % n;
  g.dusk++;
  g.fired = [];
  emit(g, { n: 'dusk', s });
  const per = mods(g).dusk;
  const birds = g.seats[s].board.reduce((x, r) => x + r.length, 0);
  if (per > 0 && birds >= per) g.sp.push({ o: s, b: null, fx: { k: 'food', of: 'any', n: Math.floor(birds / per) } });
}

// Carries the game on until a player has to decide something.
export function settle(g: Game): void {
  if (g.pend?.kind === 'keep' && g.seats.every((s) => s.goal)) g.pend = null;
  for (let guard = 0; guard < 400 && g.phase !== 'over'; guard++) {
    run(g);
    if (g.pend) return;
    if (g.dusk >= 0) {
      duskStep(g);
      continue;
    }
    if (g.open) {
      g.open = false;
      nextTurn(g);
      if (g.pend) return;
      continue;
    }
    if (g.phase === 'setup') {
      if (g.seats.some((s) => !s.goal)) return;
      g.phase = 'turn';
      startRound(g);
      return;
    }
    return;
  }
}

function beginAction(g: Game): void {
  if (!g.open) g.turnAt = g.v - 1;
  g.fired = [];
  g.open = true;
  g.pend = null;
}

function validPick(list: number[], len: number): boolean {
  return new Set(list).size === list.length && list.every((i) => Number.isInteger(i) && i >= 0 && i < len);
}

function actForage(g: Game, a: Extract<Act, { t: 'f' }>): string | null {
  const s = g.seats[g.active];
  const n = Math.min(actionSize('forage', s.board, mods(g)), g.pantry.length);
  if (a.p.length !== n || !validPick(a.p, g.pantry.length)) return 'bad forage';
  beginAction(g);
  const foods: Food[] = a.p.map((i) => g.pantry[i]);
  for (const i of [...a.p].sort((x, y) => y - x)) {
    const f = g.pantry.splice(i, 1)[0];
    s.food[f]++;
  }
  refillPantry(g);
  note(g, 'a', g.active, 0, ...foods.map((f) => FOODS.indexOf(f)));
  emit(g, { n: 'forage', s: g.active, food: foods });
  return null;
}

function actNest(g: Game, a: Extract<Act, { t: 'n' }>): string | null {
  const s = g.seats[g.active];
  const want = actionSize('nest', s.board, mods(g));
  const cap = s.board.flatMap((r, h) => r.map((_, i) => BIRDS[s.board[h][i].c].cap - s.board[h][i].eggs));
  const room = cap.reduce((x, y) => x + y, 0);
  if (a.e.length !== Math.min(want, room)) return 'bad nest';
  const used = new Map<number, number>();
  for (const t of a.e) {
    const [h, i] = dec(t);
    if (!s.board[h]?.[i]) return 'no bird there';
    used.set(t, (used.get(t) ?? 0) + 1);
    if ((used.get(t) ?? 0) > BIRDS[s.board[h][i].c].cap - s.board[h][i].eggs) return 'nest is full';
  }
  beginAction(g);
  note(g, 'a', g.active, 1);
  emit(g, { n: 'nest', s: g.active });
  for (const t of a.e) putEgg(g, g.active, ...dec(t));
  return null;
}

function actStudy(g: Game, a: Extract<Act, { t: 's' }>): string | null {
  const s = g.seats[g.active];
  const n = actionSize('study', s.board, mods(g));
  const fromDisplay = a.d.filter((d) => d >= 0);
  if (a.d.length !== Math.min(n, g.deck.length + g.display.length)) return 'bad study';
  const blind = a.d.length - fromDisplay.length;
  if (!validPick(fromDisplay, g.display.length) || a.d.some((d) => d < -1) || blind > g.deck.length + g.discard.length) return 'bad pick';
  beginAction(g);
  for (const d of a.d) if (d < 0) drawCards(g, g.active, 1);
  for (const d of [...fromDisplay].sort((x, y) => y - x)) s.hand.push(g.display.splice(d, 1)[0]);
  refillDisplay(g);
  reveal(g);
  note(g, 'a', g.active, 2, a.d.length);
  emit(g, { n: 'study', s: g.active });
  return null;
}

export function welcomeOptions(g: Game, seat: number, c: number): number[] {
  const s = g.seats[seat];
  if (!s.hand.includes(c)) return [];
  return BIRDS[c].habs.map((h) => HABS.indexOf(h)).filter((h) => s.board[h].length < SLOTS);
}

function actWelcome(g: Game, a: Extract<Act, { t: 'w' }>): string | null {
  const s = g.seats[g.active];
  const def = BIRDS[a.c];
  if (!def || !s.hand.includes(a.c)) return 'not in hand';
  const hab = HABS[a.h];
  if (!hab || !def.habs.includes(hab) || s.board[a.h].length >= SLOTS) return 'cannot live there';
  const cost = welcomeCost(def, s.board, mods(g), s.disc, hab);
  if (!validPay(cost, a.pay, s.food)) return 'wrong payment';
  beginAction(g);
  s.hand.splice(s.hand.indexOf(a.c), 1);
  FOODS.forEach((f, i) => {
    for (let k = 0; k < a.pay[i]; k++) pay(g, g.active, f);
  });
  if (s.disc > 0) s.disc--;
  s.board[a.h].push({ c: a.c, eggs: 0 });
  const slot = s.board[a.h].length - 1;
  note(g, 'w', g.active, a.c, a.h, slot);
  emit(g, { n: 'play', s: g.active, b: [a.h, slot] });
  emit(g, { n: 'welcome', s: g.active, hab, size: def.size, b: [a.h, slot] });
  return null;
}

function actKeep(g: Game, a: Extract<Act, { t: 'k' }>): string | null {
  const s = g.seats[a.s];
  if (g.phase !== 'setup' || !s || s.goal || (a.i !== 0 && a.i !== 1)) return 'cannot keep';
  s.goal = s.opts[a.i];
  return null;
}

function actChoice(g: Game, a: Extract<Act, { t: 'c' }>): string | null {
  const p = g.pend;
  if (!p?.job) return 'nothing to decide';
  const skip = (p.kind === 'card' || p.kind === 'yn') && (a.v < 0 || (p.kind === 'yn' && a.v === 0));
  if (!skip && !p.opts.includes(a.v)) return 'not an option';
  resolve(g, skip ? (p.kind === 'yn' ? 0 : -1) : a.v);
  return null;
}

// Who may act now: the seat the game is waiting on, or anyone who still has to pick a goal.
export function waitingOn(g: Game): number[] {
  if (g.phase === 'over' || !g.pend) return [];
  if (g.pend.kind === 'keep') return g.seats.map((s, i) => (s.goal ? -1 : i)).filter((i) => i >= 0);
  return [g.pend.seat];
}

// A person sitting down in a seat mid-game; it changes only the seat's name, never the position.
function claimSeat(g: Game, a: Extract<Act, { t: 'x' }>, by: number): string | null {
  const s = g.seats[by];
  if (!s) return 'no such seat';
  s.name = a.n;
  s.bot = false;
  return null;
}

export function apply(g: Game, a: Act, by: number): string | null {
  if (a.t === 'x') return claimSeat(g, a, by);
  if (g.phase === 'over' || !g.pend) return 'the game is not waiting';
  const p = g.pend;
  if (a.t === 'k') {
    if (p.kind !== 'keep' || by !== a.s) return 'not your choice';
  } else if (p.seat !== by) return 'not your turn';
  const prevBy = g.lastBy;
  g.v++;
  g.lastBy = by;
  let err: string | null;
  if (a.t === 'k') err = actKeep(g, a);
  else if (a.t === 'c') err = actChoice(g, a);
  else if (p.kind !== 'act') err = 'finish the choice first';
  else if (a.t === 'f') err = actForage(g, a);
  else if (a.t === 'n') err = actNest(g, a);
  else if (a.t === 's') err = actStudy(g, a);
  else err = actWelcome(g, a);
  if (err) {
    g.v--;
    g.lastBy = prevBy;
    return err;
  }
  settle(g);
  return null;
}

export function canUndo(g: Game, by: number): boolean {
  return g.phase !== 'over' && g.lastBy === by && g.v > g.turnAt && g.reveal !== g.v && g.phase === 'turn';
}

export function replay(cfg: Config, log: Array<{ a: Act; by: number }>): Game {
  const g = newGame(cfg);
  for (const e of log) {
    const err = apply(g, e.a, e.by);
    if (err) throw new Error(`replay failed at ${g.v}: ${err}`);
  }
  g.notes = [];
  return g;
}
