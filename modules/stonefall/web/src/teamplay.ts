import * as C from './consts.ts';
import type { Grid } from './grid.ts';
import { cellsOf } from './pieces.ts';
import { levelAt } from './rounds.ts';
import type { Team } from './wire.ts';

export const COOP_BASE = 4;
export const COOP_PER_SEAT = 5;

// The width of the shared board for a number of seats.
export const coopWidth = (seats: number): number => Math.min(24, COOP_BASE + COOP_PER_SEAT * seats);

// Seconds between gravel rows that rise under a co-op team, shorter as the level climbs.
export const riseEvery = (level: number): number => Math.max(C.RISE_MIN, C.RISE_EVERY - level);

// The columns of every lane whose player is out of the round or away; the lanes follow seat order.
export function idleColumns(seated: ReadonlyArray<{ alive: boolean; away: boolean }>, width: number): Set<number> {
  const out = new Set<number>();
  seated.forEach((m, i) => {
    if (m.alive && !m.away) return;
    const [lo, hi] = laneRange(i, seated.length, width);
    for (let x = lo; x < hi; x++) out.add(x);
  });
  return out;
}

// A lane, grown over the idle lanes beside it, so a team that lost a player still has the room to clear rows.
export function laneSpan(lane: number, lanes: number, width: number, idle: ReadonlySet<number>): [number, number] {
  let [lo, hi] = laneRange(lane, lanes, width);
  for (let l = lane - 1; l >= 0; l--) {
    const [a, b] = laneRange(l, lanes, width);
    if (!Array.from({ length: b - a }, (_, i) => a + i).every((x) => idle.has(x))) break;
    lo = a;
  }
  for (let l = lane + 1; l < lanes; l++) {
    const [a, b] = laneRange(l, lanes, width);
    if (!Array.from({ length: b - a }, (_, i) => a + i).every((x) => idle.has(x))) break;
    hi = b;
  }
  return [lo, hi];
}

export function laneRange(lane: number, lanes: number, width: number): [number, number] {
  return [Math.round((width * lane) / lanes), Math.round((width * (lane + 1)) / lanes)];
}

const BASE_POINTS = [0, 100, 300, 500, 800, 1200];

// The team's score, level and combo in co-op, and when a gravel row rises under everyone.
export class TeamTally {
  combo = -1;
  // Seconds since the last gravel row rose.
  since = 0;

  constructor(readonly team: Team) {}

  reset(): void {
    this.combo = -1;
    this.since = 0;
  }

  clear(n: number, perfect: boolean): void {
    if (n === 0) {
      this.combo = -1;
      return;
    }
    this.combo++;
    const t = this.team;
    t.lines += n;
    t.score += Math.round(BASE_POINTS[Math.min(n, 5)] * (1 + t.level * 0.1)) + this.combo * 50 + (perfect ? 2000 : 0);
    t.level = levelAt(C.MODE_COOP, 0, t.lines, t.width);
  }

  // Advances the clock; true when a gravel row is due. It follows time and level, never how fast the team plays.
  tick(dt: number): boolean {
    this.since += dt;
    if (this.since < riseEvery(this.team.level)) return false;
    this.since = 0;
    this.team.rise++;
    return true;
  }
}

// Whether every cell of a placed piece is inside the board and free.
export function fitsShared(grid: Grid, kind: number, cells: ReadonlyArray<readonly [number, number]>): boolean {
  return kind >= 0 && kind < 9 && cells.every(([x, y]) => x >= 0 && x < grid.w && y >= 0 && y < grid.h && !grid.solid(x, y));
}

// Whether a falling piece holds the cell.
export function pieceHolds(p: { kind: number; rot: number; x: number; y: number }, x: number, y: number): boolean {
  return cellsOf(p.kind, p.rot).some(([cx, cy]) => p.x + cx === x && p.y + cy === y);
}
