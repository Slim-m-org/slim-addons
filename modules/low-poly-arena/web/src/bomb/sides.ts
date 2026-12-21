import type { Host, HostEnt } from '../host.ts';
import { assignTeam, teamOfEnt } from '../teams.ts';

export const playingEnt = (e: HostEnt): boolean => !e.waiting && !e.queued;

export const contenders = (host: Host): HostEnt[] => [...host.ents.values()].filter(playingEnt);

export function teamSizes(host: Host, skip?: HostEnt): [number, number] {
  const n: [number, number] = [0, 0];
  for (const e of host.ents.values()) {
    const t = teamOfEnt(e);
    if (e !== skip && playingEnt(e) && t >= 0) n[t]++;
  }
  return n;
}

// A newcomer joins the smaller team; a tie goes to the team that is behind, then to a coin.
export function placeOnTeam(host: Host, ent: HostEnt, score: readonly number[]): void {
  const [a, b] = teamSizes(host, ent);
  const t = a !== b ? (a < b ? 0 : 1) : score[0] !== score[1] ? (score[0] < score[1] ? 0 : 1) : host.random() < 0.5 ? 0 : 1;
  assignTeam(ent, t);
}

// Bots change sides first, and a person only when no bot can, so teams never differ by two or more. Returns whether anybody moved.
export function evenOutTeams(host: Host): boolean {
  let moved = false;
  for (;;) {
    const [a, b] = teamSizes(host);
    const from = a > b ? 0 : 1;
    if (Math.abs(a - b) < 2) return moved;
    const pool = [...host.ents.values()].filter((e) => playingEnt(e) && teamOfEnt(e) === from);
    const bot = pool.filter((e) => e.kind === 1).sort((x, y) => x.kills - y.kills)[0];
    const last = pool.filter((e) => e.kind === 0).sort((x, y) => y.seatOrder - x.seatOrder)[0];
    const pick = bot ?? last;
    if (!pick) return moved;
    assignTeam(pick, 1 - from);
    moved = true;
  }
}

export const membersOf = (host: Host, team: number): HostEnt[] => contenders(host).filter((e) => teamOfEnt(e) === team).sort((x, y) => x.slot - y.slot);
