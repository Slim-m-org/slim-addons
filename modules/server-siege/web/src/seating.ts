import { MAX_SEATS, WAVES } from './consts.ts';
import { PH_PLAY } from './wire.ts';
import type { Member, StateMsg } from './wire.ts';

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

// What someone without a seat is told: a new seat opens between waves unless the table is full, a seat is being kept, or this is the last wave.
export function watchText(st: StateMsg, wave: number): string {
  const kept = st.members.some((m) => m.slot >= 0 && m.away && !m.bot);
  const last = !st.settings.endless && wave >= WAVES;
  if (st.crew < MAX_SEATS && !kept && !last) return 'You are watching. You join the crew when this wave is over.';
  return 'You are watching. You play as soon as a seat opens, or when the next game starts.';
}

export interface CrewSeen { seed: number; crew: number }

// The line everyone sees when a seat was opened in a running game; null when nothing changed or another game began.
export function joinNotice(before: CrewSeen | null, st: StateMsg, you: string): string | null {
  if (!before || st.ph !== PH_PLAY || st.seed !== before.seed || st.crew <= before.crew) return null;
  const fresh = st.members.filter((x) => x.slot >= before.crew).sort((a, b) => Number(b.id === you) - Number(a.id === you) || a.slot - b.slot);
  const names = fresh.map((x) => (x.id === you ? 'You' : x.name));
  const last = names.pop() ?? 'Someone';
  const who = names.length ? `${names.join(', ')} and ${last}` : last;
  return `${who} joined the crew. Waves are now sized for ${st.crew} players.`;
}

export interface PageLook { hidden: boolean; onMenu: boolean; played: boolean; seated: boolean }

// Someone who has not pressed Play yet is not playing; a seated player who looks at the menu still is.
export const pageAway = (p: PageLook): boolean => p.hidden || (p.onMenu && !(p.played && p.seated));
