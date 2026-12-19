import * as C from '../src/consts.ts';
import { Host } from '../src/host.ts';

export interface CoopRun { seconds: number; lines: number; over: boolean }

// A co-op match of bots only, stepped headless until the team falls or the limit passes.
export function playCoop(bots: number, level: number, seed: number, limit: number, ghosts = 0): CoopRun {
  const sent: string[] = [];
  const host = new Host('me', { send: (_, j) => { sent.push(j); return true; }, board: () => {}, rubble: () => {}, seed }, 1);
  host.settings = { ...host.settings, mode: C.MODE_COOP, bots, botLevel: level, rounds: 1 };
  for (let i = 0; i < ghosts; i++) host.addHuman(`ghost${i}`, `Ghost ${i}`);
  host.command({ c: 'set', mode: C.MODE_COOP, bots, botLevel: level, rounds: 1 });
  host.members = host.members.filter((m) => m.bot || m.id.startsWith('ghost'));
  host.command({ c: 'start' });
  let t = 0;
  for (; t < limit + C.COUNTDOWN && host.ph <= 2; t += 1 / 30) {
    host.update(1 / 30);
    sent.length = 0;
  }
  return { seconds: Math.max(0, t - C.COUNTDOWN), lines: host.team.lines, over: host.ph > 2 };
}
