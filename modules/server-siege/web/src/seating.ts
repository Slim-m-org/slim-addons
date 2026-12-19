import { MAX_SEATS } from './consts.ts';
import type { Member } from './wire.ts';

// People who did not sit last game come first, so the table rotates; the order inside each group is the order they arrived in.
export function seatOrder(members: Member[], sat: ReadonlySet<string>): Member[] {
  const sat0 = (m: Member): number => Number(m.slot >= 0 || sat.has(m.id));
  return members.filter((m) => !m.bot && !m.away).sort((a, b) => sat0(a) - sat0(b));
}

// The people the next start leaves out, in the lobby's roster order.
export function leftOut(members: Member[]): Member[] {
  return seatOrder(members, new Set()).slice(MAX_SEATS);
}

// Only someone who held a seat played the game; a spectator's totals stay as they were.
export const tookSeat = (me: Member | undefined): me is Member => me !== undefined && me.slot >= 0;
