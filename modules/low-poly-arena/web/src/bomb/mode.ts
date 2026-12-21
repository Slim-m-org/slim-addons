import type { Host, HostEnt } from '../host.ts';
import type { GameMode } from '../modes.ts';
import { PLAYING_BIT, returnedToTeam, setTeamOfEnt, teamOfEnt } from '../teams.ts';
import type { RosterMsg } from '../wire.ts';
import { BOMB_MAP } from './map.ts';
import { BOMB_MAPS } from './layouts.ts';
import { BombMatch } from './match.ts';
import { frameToWire, parseBombSave, saveToWire } from './pack.ts';
import { TEAM_SIZE } from './rules.ts';
import { loadoutOf } from './shop.ts';
import { placeOnTeam } from './sides.ts';

// A room playing this mode says so, and a page from before it reads that as another version.
export const PROTO_BOMB = 12;

export const matchOf = (host: Host): BombMatch => (host.ext.bomb ??= new BombMatch(host)) as BombMatch;

const place = (host: Host, ent: HostEnt): void => placeOnTeam(host, ent, matchOf(host).score);

// Two teams of five take turns attacking with a charge and defending two sites, over rounds with money and a buy menu.
export const BOMB_5V5: GameMode = {
  label: 'Bomb 5v5',
  map: BOMB_MAP,
  maps: [...BOMB_MAPS],
  noDuel: true,
  seats: TEAM_SIZE * 2,
  botFill: TEAM_SIZE * 2,
  fillByPlayers: true,
  ownClock: true,
  noRespawn: true,
  keepWeapon: true,
  proto: PROTO_BOMB,
  teamOf: (_host, ent) => teamOfEnt(ent),
  joined: (host, ent) => place(host, ent),
  onState: (host, ent, msg) => {
    const m = matchOf(host);
    if ((msg.v ?? 0) & 1) m.using.add(ent.slot);
    else m.using.delete(ent.slot);
    // Somebody pressing Play is placed again, now that they count; anyone given back their old team keeps it.
    if (ent.waiting && (msg.f & PLAYING_BIT) !== 0 && !returnedToTeam(ent)) place(host, ent);
  },
  weaponFor: (host, ent) => loadoutOf(matchOf(host).kitOf(ent))[0],
  loadoutFor: (host, ent) => loadoutOf(matchOf(host).kitOf(ent)),
  onRoundStart: (host) => {
    matchOf(host).reset();
    for (const e of host.ents.values()) if (teamOfEnt(e) < 0) place(host, e);
  },
  step: (host, dt) => matchOf(host).step(dt),
  onKill: (host, killer, victim, weapon) => matchOf(host).onKill(killer, victim, weapon),
  won: () => false,
  winnerOf: (host, killer) => killer,
  lateSpawn: (host) => matchOf(host).lateSpawn(),
  spawnAt: (host, ent) => matchOf(host).spawnFor(ent),
  spawned: (host, ent) => matchOf(host).spawned(ent),
  botDropRank: (host, ent) => matchOf(host).botDropRank(ent),
  adoptedEnt: (host, ent, weapon) => matchOf(host).adoptedWeapon(ent, weapon),
  frozen: (host) => matchOf(host).frozen(),
  absorb: (host, victim, amount, head) => matchOf(host).absorb(victim, amount, head),
  buy: (host, ent, item) => {
    if (matchOf(host).buy(ent, item)) host.dirtyRoster();
  },
  botOrder: (host, ent) => matchOf(host).botOrder(ent),
  teamRoster: (_host, list) => list.map((e) => Math.max(0, teamOfEnt(e))),
  teamScores: (host) => [...matchOf(host).score],
  adoptedRoster: (host, roster: RosterMsg) => {
    roster.s.forEach((entry, i) => {
      const ent = host.ents.get(entry.slot);
      const t = roster.tm?.[i];
      if (ent && t !== undefined) setTeamOfEnt(ent, t);
    });
  },
  roundFrame: (host) => frameToWire(matchOf(host).frame()),
  roundSave: (host) => saveToWire(matchOf(host).save()),
  roundAdopted: (host, saved, elapsedMs) => {
    try {
      matchOf(host).restore(parseBombSave(saved), elapsedMs);
    } catch {
      matchOf(host).reset();
    }
  },
};
