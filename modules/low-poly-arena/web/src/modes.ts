import { ARMS_RACE } from './armsrace.ts';
import type { Host, HostEnt } from './host.ts';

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
  adopted?(host: Host, ent: HostEnt, weapon: number): void;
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
}

export const MODE_FFA = 0;
// The order is the number on the wire: add new modes at the end.
export const MODES: GameMode[] = [{ label: 'Free for all', streaks: true }, ARMS_RACE];

// A weapon's place on the mode's ladder, or -1 when the mode has none.
export const levelOf = (rules: GameMode, weapon: number): number => (rules.ladder ? Math.max(0, rules.ladder.indexOf(weapon)) : -1);

export const modeOf = (id: number): GameMode => MODES[id] ?? MODES[MODE_FFA];
