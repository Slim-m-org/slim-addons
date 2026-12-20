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

// Only bots ever change sides mid-match, so a person never finds themselves on the other team.
export function evenOutBots(host: Host): boolean {
  let moved = false;
  for (;;) {
    const [a, b] = teamSizes(host);
    const from = a > b ? 0 : 1;
    if (Math.abs(a - b) < 2) return moved;
    const bot = [...host.ents.values()].filter((e) => playingEnt(e) && e.kind === 1 && teamOfEnt(e) === from).sort((x, y) => x.kills - y.kills)[0];
    if (!bot) return moved;
    assignTeam(bot, 1 - from);
    moved = true;
  }
}

export const membersOf = (host: Host, team: number): HostEnt[] => contenders(host).filter((e) => teamOfEnt(e) === team).sort((x, y) => x.slot - y.slot);
