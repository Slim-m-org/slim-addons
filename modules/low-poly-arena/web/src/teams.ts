import type { Host, HostEnt } from './host.ts';
import { kitAdopted, kitLoadout, kitWeapon } from './loadout.ts';
import type { GameMode } from './modes.ts';
import { BALANCE_MS, TEAM_LIMIT } from './teamdefs.ts';
import type { RosterMsg } from './wire.ts';

// The same bit as FLAG_PLAYING; wire.ts cannot be imported here without a cycle through modes.ts, and a test keeps the two equal.
export const PLAYING_BIT = 64;

interface Tally { score: [number, number]; sinceBalance: number }

// A team belongs to one entity for as long as it is in the room, so a slot that is reused starts clean.
const teams = new WeakMap<HostEnt, number>();

const tally = (host: Host): Tally => (host.ext.tdm ??= { score: [0, 0], sinceBalance: 0 }) as Tally;
const playing = (e: HostEnt): boolean => !e.waiting && !e.queued;

function sizes(host: Host, skip?: HostEnt): [number, number] {
  const n: [number, number] = [0, 0];
  for (const e of host.ents.values()) {
    const t = teams.get(e);
    if (e !== skip && playing(e) && t !== undefined) n[t]++;
  }
  return n;
}

// The smaller team, then the one behind on score, then a coin.
function place(host: Host, ent: HostEnt): void {
  const [a, b] = sizes(host, ent);
  const s = tally(host).score;
  const t = a !== b ? (a < b ? 0 : 1) : s[0] !== s[1] ? (s[0] < s[1] ? 0 : 1) : host.random() < 0.5 ? 0 : 1;
  teams.set(ent, t);
}

// Moves bots first, then people who are down, until the teams differ by at most one. `anyone` is for a round start, when all respawn.
function balance(host: Host, anyone: boolean): boolean {
  let moved = false;
  for (;;) {
    const [a, b] = sizes(host);
    if (Math.abs(a - b) < 2) return moved;
    const from = a > b ? 0 : 1;
    const pool = [...host.ents.values()].filter((e) => playing(e) && teams.get(e) === from);
    const byKills = (x: HostEnt, y: HostEnt): number => x.kills - y.kills;
    const pick = pool.filter((e) => e.kind === 1).sort(byKills)[0] ?? pool.filter((e) => anyone || !e.alive).sort(byKills)[0];
    if (!pick) return moved;
    teams.set(pick, 1 - from);
    moved = true;
  }
}

// Somebody given back their old team keeps it when they press Play.
const returned = new WeakSet<HostEnt>();

export const setTeamOfEnt = (ent: HostEnt, team: number): void => {
  teams.set(ent, team);
  returned.add(ent);
};

export const teamOfEnt = (ent: HostEnt): number => teams.get(ent) ?? -1;

// A team the host chose, which a later placement may still change.
export const assignTeam = (ent: HostEnt, team: number): void => {
  teams.set(ent, team);
};

export const returnedToTeam = (ent: HostEnt): boolean => returned.has(ent);

export const TEAM_DEATHMATCH: GameMode = {
  label: 'Team deathmatch',
  streaks: true,
  noDuel: true,
  kits: true,
  weaponFor: kitWeapon,
  loadoutFor: kitLoadout,
  adoptedEnt: kitAdopted,
  teamOf: (_host, ent) => teamOfEnt(ent),
  joined: (host, ent) => place(host, ent),
  onState: (host, ent, msg) => {
    if (ent.waiting && (msg.f & PLAYING_BIT) !== 0 && !returned.has(ent)) place(host, ent);
  },
  onRoundStart: (host) => {
    tally(host).score = [0, 0];
    for (const e of host.ents.values()) if (!teams.has(e)) place(host, e);
    balance(host, true);
  },
  onKill: (host, killer) => {
    const t = teams.get(killer);
    if (t !== undefined) tally(host).score[t]++;
  },
  won: (host, killer) => {
    const t = teams.get(killer);
    return t !== undefined && tally(host).score[t] >= TEAM_LIMIT;
  },
  winnerOf: (host) => {
    const s = tally(host).score;
    if (s[0] === s[1]) return undefined;
    const lead = s[0] > s[1] ? 0 : 1;
    return [...host.ents.values()].filter((e) => playing(e) && teams.get(e) === lead).sort((x, y) => y.kills - x.kills || x.deaths - y.deaths)[0];
  },
  step: (host, dt) => {
    const t = tally(host);
    t.sinceBalance += dt * 1000;
    if (t.sinceBalance < BALANCE_MS) return;
    t.sinceBalance = 0;
    if (balance(host, false)) host.dirtyRoster();
  },
  teamRoster: (_host, list) => list.map((e) => teams.get(e) ?? 0),
  teamScores: (host) => [...tally(host).score],
  adoptedRoster: (host, roster: RosterMsg) => {
    roster.s.forEach((entry, i) => {
      const ent = host.ents.get(entry.slot);
      const t = roster.tm?.[i];
      if (ent && t !== undefined) teams.set(ent, t);
    });
    if (roster.ts) tally(host).score = [roster.ts[0] ?? 0, roster.ts[1] ?? 0];
  },
};
