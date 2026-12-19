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
  if (st.settings.mode === MODE_TEAMS) return live.some((m) => m.team >= 0) ? C.TEAM_NAMES[live.find((m) => m.team >= 0)!.team] : '';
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

// What a boat that is out is told to do.
export function outPrompt(st: StateMsg, me: number, rivalsAfloat: number, touch: boolean, watching: boolean): string {
  const lead = watching ? 'You are watching.' : 'You are out.';
  if (st.settings.mode === MODE_HILL) return watching ? 'You are watching. You join the next round.' : 'You are back in a moment.';
  if (rivalsAfloat <= 0) return watching ? 'You are watching. You join the next round.' : `${lead} Watch the rest of the round.`;
  const pick = st.bk[me] ?? -1;
  if (pick >= 0) {
    const name = st.members.find((m) => m.slot === pick)?.name ?? 'a boat';
    return `You back ${name}. Tap another boat to switch.`.replace('Tap', touch ? 'Tap' : 'Click');
  }
  return `${lead} ${touch ? 'Tap' : 'Click'} a boat to back it.`;
}

