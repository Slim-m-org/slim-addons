import * as C from './consts.ts';
import type { Member } from './wire.ts';

export interface Verdict { over: boolean; winner: number }

const seated = (ms: Member[]): Member[] => ms.filter((m) => !m.late);

// Whether the round is finished, and who won it (a slot, or -1 for nobody).
export function verdict(mode: number, members: Member[], clock: number): Verdict {
  const seats = seated(members);
  if (mode === C.MODE_VERSUS) {
    const alive = seats.filter((m) => m.alive);
    if (seats.length >= 2 && alive.length > 1) return { over: false, winner: -1 };
    if (seats.length < 2 && alive.length > 0) return { over: false, winner: -1 };
    if (alive.length === 1) return { over: true, winner: alive[0].slot };
    const last = seats.filter((m) => m.place <= 2);
    return { over: true, winner: bestBy(last, (m) => m.sent, true) };
  }
  if (mode === C.MODE_RACE) {
    const done = seats.filter((m) => m.lines >= C.RACE_LINES);
    if (done.length > 0) return { over: true, winner: done.sort((a, b) => a.fin - b.fin)[0].slot };
    return { over: seats.every((m) => !m.alive), winner: bestBy(seats, (m) => m.lines, true) };
  }
  if (mode === C.MODE_TIMED) {
    const over = clock >= C.TIMED_SECONDS + 1.5 || (clock >= C.TIMED_SECONDS && seats.every((m) => m.fin > 0 || !m.alive));
    return over ? { over, winner: bestBy(seats, (m) => m.score, true) } : { over: false, winner: -1 };
  }
  const over = seats.length > 0 && seats.every((m) => !m.alive);
  return { over, winner: -1 };
}

// The best by a key; a tie goes to whoever sent more gravel (when `byRowsSent`), else it is nobody's.
function bestBy(ms: Member[], key: (m: Member) => number, byRowsSent = false): number {
  if (ms.length === 0) return -1;
  const order = (a: Member, b: Member): number => key(b) - key(a) || (byRowsSent ? b.sent - a.sent : 0);
  const sorted = [...ms].sort(order);
  if (sorted.length > 1 && order(sorted[0], sorted[1]) === 0) return -1;
  return key(sorted[0]) > 0 || (byRowsSent && sorted[0].sent > 0) ? sorted[0].slot : -1;
}

// Final order for the results table, best first.
export function ranking(mode: number, members: Member[]): Member[] {
  const seats = seated(members);
  if (mode === C.MODE_VERSUS) {
    return [...seats].sort((a, b) => b.wins - a.wins || a.place - b.place || b.score - a.score);
  }
  if (mode === C.MODE_RACE) {
    return [...seats].sort((a, b) => Number(b.lines >= C.RACE_LINES) - Number(a.lines >= C.RACE_LINES) || (a.fin || 1e9) - (b.fin || 1e9) || b.lines - a.lines);
  }
  return [...seats].sort((a, b) => b.score - a.score);
}

// Seats on a shared board of a given width (four plus five a seat).
export const seatsOnBoard = (width: number): number => Math.max(1, Math.round((width - 4) / 5));

// The level climbs with rows cleared; a bigger team clears more rows, so each level asks for more of them.
export function levelAt(mode: number, clock: number, teamLines: number, width = C.COLS): number {
  if (mode === C.MODE_COOP) return Math.min(C.COOP_MAX_LEVEL, Math.floor(teamLines / (4 * seatsOnBoard(width))));
  if (mode === C.MODE_VERSUS) return Math.min(15, Math.floor(clock / 30));
  return 0;
}

// Whether a knocked out player may start over: in a race while nobody has finished, in a timed round while there is time worth having.
export function rerunAllowed(mode: number, clock: number, members: Member[]): boolean {
  if (mode === C.MODE_TIMED) return clock < C.TIMED_SECONDS - C.RERUN_MIN_LEFT;
  return mode === C.MODE_RACE && members.every((m) => m.lines < C.RACE_LINES);
}

// Gravel a round past its time limit sends to everyone still standing; more as it drags on.
export const suddenRows = (clock: number): number => 1 + Math.floor(Math.max(0, clock - C.SUDDEN_AT) / 30);

// A match counts for a seated player whose own quarry ran: somebody who joined at the results screen, or only watched, has played nothing.
export const playedMatch = (me: Member | undefined, ranQuarry: boolean): boolean => !!me && !me.late && ranQuarry;
