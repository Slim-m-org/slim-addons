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
}

export const MODE_FFA = 0;
// The order is the number on the wire: add new modes at the end.
export const MODES: GameMode[] = [{ label: 'Free for all' }];

export const modeOf = (id: number): GameMode => MODES[id] ?? MODES[MODE_FFA];
