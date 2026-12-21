import { SIM_DT } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { MAP_COUNT, worldOf } from '../src/maps.ts';
import { MODE_BOMB } from '../src/modes.ts';
import { matchOf } from '../src/bomb/mode.ts';
import type { BombMatch } from '../src/bomb/match.ts';
import { PLAYING_BIT, teamOfEnt } from '../src/teams.ts';
import { BOMB_REV } from '../src/wire.ts';

// A host in the 5v5 mode with a seeded dice, and helpers to move its clock and its people.
export function bombHost(bots: number, ...names: string[]): { h: Host; m: BombMatch; ents: HostEnt[] } {
  let s = 11;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(worldOf(0), { rnd, bots });
  h.stress = false;
  const ents: HostEnt[] = [];
  for (const n of names) {
    h.addHuman(n, n);
    h.handleState(n, { n: 1, p: [0, 0, 0, 0, 0], f: PLAYING_BIT, w: 0, rc: h.byPeer(n)!.rc, sh: [], bz: BOMB_REV, mk: MAP_COUNT });
    ents.push(h.byPeer(n)!);
  }
  h.setMode(MODE_BOMB);
  return { h, m: matchOf(h), ents };
}

export function run(h: Host, ms: number, each?: () => void): void {
  for (let i = 0; i < ms / 1000 / SIM_DT - 1e-6; i++) {
    each?.();
    h.step(SIM_DT);
    if (i % 3 === 0) h.buildSnapshot();
  }
}

export function stand(e: HostEnt, x: number, z: number, y = 0): void {
  e.body.x = x;
  e.body.y = y;
  e.body.z = z;
  e.body.vx = 0;
  e.body.vz = 0;
}

export const onTeam = (h: Host, team: number): HostEnt[] => [...h.ents.values()].filter((e) => teamOfEnt(e) === team && !e.waiting && !e.queued);
