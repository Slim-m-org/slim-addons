import * as C from './consts.ts';

export interface ClearInfo { rows: number; combo: number; b2b: boolean; perfect: boolean }

const BASE = [0, 0, 1, 2, 4, 6];

// Gravel a clear sends: more for big clears, a run of clears and back-to-back big ones, and a wiped quarry.
export function attackFor(c: ClearInfo): number {
  if (c.rows <= 0) return 0;
  const base = BASE[Math.min(c.rows, BASE.length - 1)];
  const run = c.combo >= 1 ? Math.min(5, Math.floor((c.combo + 1) / 2)) : 0;
  const chain = c.b2b && c.rows >= 3 ? 1 : 0;
  return base + run + chain + (c.perfect ? 6 : 0);
}

export const CLEAR_NAMES = ['', 'Chip', 'Split', 'Crack', 'Quake', 'Landslide'];

export function scoreFor(c: ClearInfo, level: number): number {
  const base = [0, 100, 300, 500, 800, 1200][Math.min(c.rows, 5)];
  const chain = c.b2b && c.rows >= 3 ? 1.5 : 1;
  const run = c.combo >= 1 ? 50 * c.combo : 0;
  return Math.round(base * chain * (1 + level * 0.1) + run * (level + 1)) + (c.perfect ? 2000 : 0);
}

// Takes `n` rows of cover off the oldest incoming gravel first; returns what is left to send.
export function cancel(incoming: Array<{ n: number }>, n: number): number {
  let left = n;
  while (left > 0 && incoming.length > 0) {
    const first = incoming[0];
    const take = Math.min(first.n, left);
    first.n -= take;
    left -= take;
    if (first.n <= 0) incoming.shift();
  }
  return left;
}

export interface Rival {
  id: string;
  alive: boolean;
  height: number;
  score: number;
  target: string;
  // Gravel already waiting for them to take.
  pending: number;
}

// Who a player's gravel goes to. `chosen` is an id the player picked by hand.
export function pickTarget(mode: number, self: string, rivals: Rival[], chosen: string, rand: () => number): string {
  const alive = notBuried(rivals.filter((r) => r.alive && r.id !== self));
  if (alive.length === 0) return '';
  const manual = alive.find((r) => r.id === chosen);
  if (mode === C.TARGET_MANUAL && manual) return manual.id;
  const pool = pickPool(mode, self, alive);
  return pool[Math.floor(rand() * pool.length)].id;
}

// Whoever already has a heap waiting is left alone, unless everybody does.
function notBuried(alive: Rival[]): Rival[] {
  const open = alive.filter((r) => r.pending < C.PENDING_CAP);
  return open.length > 0 ? open : alive;
}

// A bot's pick: anybody, but the taller the quarry the likelier, so a pile-on spreads out.
export function spreadTarget(self: string, rivals: Rival[], rand: () => number): string {
  const alive = notBuried(rivals.filter((r) => r.alive && r.id !== self));
  if (alive.length === 0) return '';
  const weights = alive.map((r) => (r.height + 2) ** 2);
  let at = rand() * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < alive.length; i++) {
    at -= weights[i];
    if (at < 0) return alive[i].id;
  }
  return alive[alive.length - 1].id;
}

function pickPool(mode: number, self: string, alive: Rival[]): Rival[] {
  if (mode === C.TARGET_ATTACKERS) {
    const on = alive.filter((r) => r.target === self);
    return on.length > 0 ? on : alive;
  }
  if (mode === C.TARGET_WEAKEST) {
    const top = Math.max(...alive.map((r) => r.height));
    return alive.filter((r) => r.height === top);
  }
  if (mode === C.TARGET_LEADER) {
    const best = Math.max(...alive.map((r) => r.score));
    return alive.filter((r) => r.score === best);
  }
  return alive;
}

// How tall a quarry stands: from its own grid when run here, else from the last board it sent.
export function rivalHeight(grid: { h: number; top(): number } | undefined, board: { g: string } | undefined): number {
  if (grid) return grid.h - grid.top();
  return board ? Math.ceil(board.g.length / C.COLS) : 0;
}
