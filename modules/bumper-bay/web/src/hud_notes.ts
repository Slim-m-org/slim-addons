import * as C from './consts.ts';
import { callers } from './modes.ts';
import { MODE_HILL, MODE_TEAMS } from './rules.ts';
import { RR_LAST, RR_LIMIT, RR_RAFT, RR_RAFT_LIMIT } from './wire.ts';
import type { Member, StateMsg } from './wire.ts';

const list = (names: string[]): string => (names.length <= 2 ? names.join(' and ') : `${names[0]}, ${names[1]} and ${names.length - 2} more`);

// Why the round went to its winner, in a few words.
export function reasonText(rr: number, team: boolean): string {
  if (rr === RR_LAST) return team ? 'Last team afloat' : 'Last boat afloat';
  if (rr === RR_LIMIT) return team ? 'Time ran out. The better placed team wins.' : 'Time ran out. The boat furthest from the edge wins.';
  if (rr === RR_RAFT) return 'Held the raft long enough';
  if (rr === RR_RAFT_LIMIT) return 'Held the raft the longest';
  return '';
}

// Who needs one more round to take the match, or empty.
export function matchPoint(st: StateMsg): string {
  const want = st.settings.target - 1;
  const live = st.members.filter((m) => !m.late && m.wins === want);
  if (live.length === 0 || st.win >= 0) return '';
  if (st.settings.mode === MODE_TEAMS) {
    const teams = new Set(live.filter((m) => m.team >= 0).map((m) => m.team));
    return list([...teams].sort((a, b) => a - b).map((t) => C.TEAM_NAMES[t]));
  }
  return list(live.map((m) => m.name));
}

// The people who backed the round's winner from the water.
export function calledIt(st: StateMsg): string {
  if (st.settings.mode === MODE_HILL || st.rw < 0) return '';
  const who = callers(st.members, st.bk, st.rw).map((slot) => st.members.find((m) => m.slot === slot)?.name ?? '');
  return who.length ? `Called it: ${list(who.filter(Boolean))}` : '';
}

export function backedBy(members: Member[], backs: readonly number[], slot: number): Member[] {
  return members.filter((m) => !m.bot && backs[m.slot] === slot && m.slot !== slot);
}

// The next boat afloat after the one backed now, going round, or -1 when none is left.
export function nextPick(afloat: readonly number[], current: number): number {
  const slots = [...afloat].sort((a, b) => a - b);
  if (slots.length === 0) return -1;
  return slots.find((s) => s > current) ?? slots[0];
}

// What a boat that is out is told to do.
export function outPrompt(st: StateMsg, me: number, afloat: readonly number[], touch: boolean, watching: boolean): string {
  const lead = watching ? 'You are watching.' : 'You are out.';
  if (st.settings.mode === MODE_HILL) return watching ? 'You are watching. You join the next round.' : 'You are back in a moment.';
  if (afloat.length === 0) return watching ? 'You are watching. You join the next round.' : `${lead} Watch the rest of the round.`;
  const how = touch ? 'Tap a boat' : 'Click a boat or press Q';
  const again = touch ? 'Tap' : 'Click';
  const pick = st.bk[me] ?? -1;
  if (pick < 0) return `${lead} ${how} to back it.`;
  const name = st.members.find((m) => m.slot === pick)?.name ?? 'a boat';
  return afloat.includes(pick) ? `You back ${name}. ${again} another boat to switch.` : `${name} is out. ${how} to back another.`;
}

// Who wants another match; the host is left out of the count, since it is the one who starts it.
export function rematchText(st: StateMsg, hostId: string, host: boolean): string {
  const guests = st.members.filter((x) => !x.bot && x.id !== hostId);
  const asked = guests.filter((x) => st.rdy.includes(x.slot)).map((x) => x.name);
  const who = list(asked);
  const verb = asked.length === 1 ? 'wants' : 'want';
  const lead = asked.length ? `${who} ${verb} another match.` : '';
  if (host) return guests.length > 0 && asked.length >= guests.length ? 'Everyone wants another match.' : lead;
  return `${lead} Only the host starts the next match.`.trim();
}

// Whether this page is a spectator right now: out of a round, or watching one it joined late. The raft brings boats back, so nobody there is one.
export function isSpectating(playing: boolean, mode: number, member: { late: boolean } | undefined, boat: { alive: boolean } | undefined): boolean {
  return playing && mode !== MODE_HILL && !!member && (member.late || !boat?.alive);
}
