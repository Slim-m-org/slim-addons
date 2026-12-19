import * as C from './consts.ts';
import { MODE_HILL, MODE_TEAMS } from './rules.ts';
import type { Boat, Sim } from './sim.ts';
import { RR_LAST, RR_LIMIT, RR_NONE, RR_RAFT, RR_RAFT_LIMIT } from './wire.ts';
import type { Member } from './wire.ts';

export const TEAM_BASE = 100;

export const isTeamWin = (v: number): boolean => v >= TEAM_BASE;

export interface Verdict { over: boolean; winner: number; reason: number }

// Balances the two teams, people first, and returns the slots in team order so a team starts together.
export function assignTeams(members: Member[]): number[] {
  const order = [...members].sort((a, b) => Number(a.bot) - Number(b.bot) || a.slot - b.slot);
  const size = [0, 0];
  for (const m of order) {
    m.team = size[0] <= size[1] ? 0 : 1;
    size[m.team]++;
  }
  return [...members].sort((a, b) => a.team - b.team || a.slot - b.slot).map((m) => m.slot);
}

export function clearTeams(members: Member[]): void {
  for (const m of members) m.team = -1;
}

// How safely afloat a boat is: its distance to the nearest edge, so the one furthest from falling counts as ahead.
const safety = (sim: Sim, b: Boat): number => sim.inside(b.x, b.y);

// At the round limit the boat or team that is better placed wins; only an empty pond is a draw.
function atLimit(mode: number, sim: Sim, members: Member[]): Verdict {
  const live = sim.alive();
  if (live.length === 0) return { over: true, winner: -1, reason: RR_NONE };
  if (mode !== MODE_TEAMS) return { over: true, winner: [...live].sort((a, b) => safety(sim, b) - safety(sim, a) || a.slot - b.slot)[0].slot, reason: RR_LIMIT };
  const score = [0, 0];
  const count = [0, 0];
  for (const b of live) {
    const t = members.find((m) => m.slot === b.slot)?.team ?? 0;
    count[t]++;
    score[t] += safety(sim, b);
  }
  const team = count[0] !== count[1] ? Number(count[1] > count[0]) : Number(score[1] > score[0]);
  return { over: true, winner: TEAM_BASE + team, reason: RR_LIMIT };
}

// Whether a round is decided, and by whom: a slot, TEAM_BASE plus a team, or -1 for nobody.
export function verdict(mode: number, sim: Sim, members: Member[]): Verdict {
  const live = sim.alive();
  if (mode === MODE_HILL) return hillVerdict(sim);
  if (mode === MODE_TEAMS) {
    const teams = new Set(live.map((b) => members.find((m) => m.slot === b.slot)?.team ?? -1));
    if (teams.size > 1) return sim.t >= C.ROUND_LIMIT ? atLimit(mode, sim, members) : { over: false, winner: -1, reason: RR_NONE };
    const only = [...teams][0];
    return { over: true, winner: only === undefined || only < 0 ? -1 : TEAM_BASE + only, reason: only === undefined || only < 0 ? RR_NONE : RR_LAST };
  }
  if (live.length > 1) return sim.t >= C.ROUND_LIMIT ? atLimit(mode, sim, members) : { over: false, winner: -1, reason: RR_NONE };
  return { over: true, winner: live.length === 1 ? live[0].slot : -1, reason: live.length === 1 ? RR_LAST : RR_NONE };
}

function hillVerdict(sim: Sim): Verdict {
  let best = -1;
  let top = 0;
  sim.hillScore.forEach((v, slot) => { if (v > top) { top = v; best = slot; } });
  if (top >= sim.hillGoal) return { over: true, winner: best, reason: RR_RAFT };
  if (sim.t >= C.HILL_LIMIT) return { over: true, winner: best, reason: best < 0 ? RR_NONE : RR_RAFT_LIMIT };
  return { over: false, winner: -1, reason: RR_NONE };
}

export const slotsOnTeam = (members: Member[], team: number): Member[] => members.filter((m) => m.team === team && !m.late);

const onWinner = (members: Member[], slot: number, winner: number): boolean => {
  if (winner < 0) return false;
  if (!isTeamWin(winner)) return slot === winner;
  return members.find((m) => m.slot === slot)?.team === winner - TEAM_BASE;
};

// The seats that backed the winner of the round, each from the water.
export function callers(members: Member[], backs: readonly number[], winner: number): number[] {
  const out: number[] = [];
  members.forEach((m) => {
    const pick = backs[m.slot] ?? -1;
    if (!m.bot && pick >= 0 && pick !== m.slot && onWinner(members, pick, winner)) out.push(m.slot);
  });
  return out;
}
