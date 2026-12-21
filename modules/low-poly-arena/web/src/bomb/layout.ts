import type { Rect } from '../mapkit/parts.ts';
import type { Spawn } from '../world.ts';

export type { Rect };
export interface Spot2 { x: number; z: number }
// A spot that may be on an upper floor.
export interface Spot3 extends Spot2 { y?: number }
export interface Site { name: string; zone: Rect; at: { x: number; z: number }; color: number; floor?: number }
export interface Hold { at: Spot3; look: Spot2 }

// Everything the 5v5 mode needs to know about the map it is on: where each side starts, the sites, and where the bots wait and gather.
export interface BombLayout {
  map: number;
  sites: readonly Site[];
  attack: readonly Spawn[];
  defend: readonly Spawn[];
  // The middle of each side's spawn, attack first: where the buy area is and where guards look.
  centres: readonly Spot2[];
  // Where the defenders wait for an attack, and which of them leave their spot when each site is hit.
  holds: readonly Hold[];
  rotates: readonly (readonly number[])[];
  // Where the attack gathers before it goes onto each site.
  stages: readonly Spot3[];
  // The staging point of each site's other way in, which some of the attack takes when the map has one.
  flanks?: readonly Spot3[];
  // How near the site attackers must be before the defenders rotate to it; a map with far-apart sites asks for more.
  threatReach?: number;
  // A spot on the way to each site where attackers seen are called out, so the defence rotates before they reach it.
  calls?: readonly Spot3[];
}

export const inZone = (r: Rect, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

// The site at a spot, or -1; a site on the ground floor does not count somebody standing on a floor above it.
export function siteIn(l: BombLayout, x: number, z: number, y = 0): number {
  return l.sites.findIndex((s) => inZone(s.zone, x, z) && Math.abs(y - (s.floor ?? 0)) < 2);
}
