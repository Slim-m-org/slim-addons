import { ARMS_RACE } from './armsrace.ts';
import { BOMB_5V5 } from './bomb/mode.ts';
import type { BotOrder } from './bot.ts';
import { kitAdopted, kitLoadout, kitWeapon } from './loadout.ts';
import { TEAM_DEATHMATCH } from './teams.ts';
import type { Host, HostEnt } from './host.ts';
import { SURVIVAL } from './survival/rules.ts';
import type { RosterMsg, StateMsg } from './wire.ts';
import type { Spawn } from './world.ts';

// What a game mode may change about a match. Every hook runs on the host only; leave one out for the usual rules.
export interface GameMode {
  label: string;
  // The weapon in hand at a spawn, when it is not the map's first.
  weaponFor?(host: Host, ent: HostEnt): number;
  // Weapons this player may hold or fire right now, when they are not the map's.
  loadoutFor?(host: Host, ent: HostEnt): number[];
  onRoundStart?(host: Host): void;
  onKill?(host: Host, killer: HostEnt, victim: HostEnt, weapon: number): void;
  // True once somebody has won; the score limit decides otherwise.
  won?(host: Host, killer: HostEnt): boolean;
  step?(host: Host, dt: number): void;
  // A new host takes over somebody who was holding this weapon.
  adoptedEnt?(host: Host, ent: HostEnt, weapon: number): void;
  // The weapons in the order a player climbs them. Further up ranks higher, and every page shows it.
  ladder?: number[];
  // The host decides the weapon: players may not switch.
  fixedLoadout?: boolean;
  // Reloading never runs out.
  infiniteAmmo?: boolean;
  // Not offered on the duel map.
  noDuel?: boolean;
  // Killstreak rewards are earned.
  streaks?: boolean;
  // Choosing the mode moves everyone to this map, and choosing another map leaves the mode.
  map?: number;
  // Every map the mode runs on when it has more than one; `map` is the first and the one it opens on.
  maps?: number[];
  noBots?: boolean;
  // Players cannot hurt each other.
  noPvp?: boolean;
  // Nobody wins a round, and it does not count towards lifetime stats.
  coop?: boolean;
  // How many people play at once; the rest watch.
  seats?: number;
  // A share of the usual reload time, which the host must expect too.
  reloadScale?(host: Host, ent: HostEnt): number;
  onState?(host: Host, ent: HostEnt, msg: StateMsg): void;
  // Something other than a player on a shot's path: the distance it is hit at, or undefined. `seen` is the moment the shooter saw.
  pellet?(host: Host, shooter: HostEnt, o: number[], d: number[], limit: number, seen: number, weapon: number): number | undefined;
  // A grenade went off here, for things other than players.
  blast?(host: Host, by: HostEnt, at: [number, number, number]): void;
  shotEnd?(host: Host, shooter: HostEnt, weapon: number): void;
  // Extra state for each world frame, for the roster, and for a page that has just become the host.
  // Players choose a primary and a secondary weapon, held from their next spawn.
  kits?: boolean;
  // The team a player is on, or -1. Players on one team cannot hurt each other.
  teamOf?(host: Host, ent: HostEnt): number;
  // Somebody entered the room.
  joined?(host: Host, ent: HostEnt): void;
  // Who stands for the winners of a round that ends by the clock or by the score; none is a draw.
  winnerOf?(host: Host, killer?: HostEnt): HostEnt | undefined;
  // Each team's side of the roster and its score, for every page and for a host that takes over.
  teamRoster?(host: Host, list: HostEnt[]): number[];
  teamScores?(host: Host): number[];
  adoptedRoster?(host: Host, roster: RosterMsg): void;
  frame?(host: Host): unknown;
  save?(host: Host): unknown;
  adopted?(host: Host, saved: unknown, seen: unknown): void;
  // A mode of rounds inside the match: it sets the clock itself, nobody comes back until the next round, and the round's state goes out as `rf` and `rs`.
  ownClock?: boolean;
  noRespawn?: boolean;
  // Whether somebody who arrives now walks straight in, or waits for the next round.
  lateSpawn?(host: Host): boolean;
  spawnAt?(host: Host, ent: HostEnt): Spawn | undefined;
  spawned?(host: Host, ent: HostEnt): void;
  // Nobody may move or fire, as at the start of a round.
  frozen?(host: Host): boolean;
  // What is left of a hit after the victim's armour.
  absorb?(host: Host, victim: HostEnt, amount: number, head: boolean): number;
  buy?(host: Host, ent: HostEnt, item: number): void;
  botOrder?(host: Host, ent: HostEnt): BotOrder | null;
  // Whether the host may drop this bot to make room now, as a rank (the highest goes first), or null to keep it for now.
  botDropRank?(host: Host, ent: HostEnt): number | null;
  // Bots keep the weapon they were handed.
  keepWeapon?: boolean;
  // How many players bots fill the room up to, when not the usual.
  botFill?: number;
  // Bots fill only the seats of people who are playing, not those still on the start screen or watching.
  fillByPlayers?: boolean;
  roundFrame?(host: Host): unknown;
  roundSave?(host: Host): unknown;
  roundAdopted?(host: Host, saved: unknown, elapsedMs: number): void;
  // The protocol number a room of this mode says, so a page too old for it says so instead of failing quietly.
  proto?: number;
}

export const MODE_FFA = 0;
// The order is the number on the wire: add new modes at the end.
export const MODES: GameMode[] = [{ label: 'Free for all', streaks: true, kits: true, weaponFor: kitWeapon, loadoutFor: kitLoadout, adoptedEnt: kitAdopted }, ARMS_RACE, SURVIVAL, TEAM_DEATHMATCH, BOMB_5V5];
export const MODE_TDM = 3;
export const MODE_BOMB = 4;

// A weapon's place on the mode's ladder, or -1 when the mode has none.
export const levelOf = (rules: GameMode, weapon: number): number => (rules.ladder ? Math.max(0, rules.ladder.indexOf(weapon)) : -1);

export const modeOf = (id: number): GameMode => MODES[id] ?? MODES[MODE_FFA];

// Whether the mode can run on this map: its own map or any of its own maps.
export const acceptsMap = (rules: GameMode, id: number): boolean => rules.map !== undefined && (rules.maps ? rules.maps.includes(id) : rules.map === id);
// The mode a map belongs to, or -1 when it is free for any mode.
export const mapOwner = (id: number): number => MODES.findIndex((m) => acceptsMap(m, id));
