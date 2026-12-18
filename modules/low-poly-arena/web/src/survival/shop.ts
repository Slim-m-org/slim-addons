import { WEAPONS } from '../combat.ts';
import type { HostEnt } from '../host.ts';
import { STATIONS } from './layout.ts';

// One player's purse and gear. `st` is 0 on their feet, 1 down, 2 out until the next wave.
export interface Pl {
  slot: number;
  points: number;
  earned: number;
  kills: number;
  st: number;
  down: number;
  prog: number;
  // Bits of weapons held, and bits of upgrades bought (Hot Core 1, Frostmail 2, Quick Kettle 4, Steady Hands 8).
  owned: number;
  upg: number;
  // Three bits a weapon: how far the forge has sharpened it, 0 to 5.
  wl: number;
  tick: number;
  lastHurt: number;
  use: boolean;
  usePrev: boolean;
  repair: number;
}

export const newPlayer = (slot: number, points: number): Pl => ({
  slot, points, earned: 0, kills: 0, st: 0, down: 0, prog: 0, owned: 1, upg: 0, wl: 0, tick: 0, lastHurt: 99, use: false, usePrev: false, repair: 0,
});

const HANDS = 8;
export const FORGE_COSTS = [1200, 2800, 5000, 8000, 12000];
export const FORGE_BOOST = 0.2;
export const forgeLevel = (wl: number, weapon: number): number => (wl >> (3 * weapon)) & 7;
export const forgeCost = (level: number): number => FORGE_COSTS[level] ?? Infinity;
export const forgeMul = (wl: number, weapon: number): number => 1 + FORGE_BOOST * forgeLevel(wl, weapon);
export const reviveSeconds = (p: Pl): number => ((p.upg & HANDS) !== 0 ? 1.5 : 3);
export const repairGap = (p: Pl): number => ((p.upg & HANDS) !== 0 ? 0.35 : 0.7);

export function ownedList(owned: number): number[] {
  return WEAPONS.map((_, i) => i).filter((i) => (owned & (1 << i)) !== 0);
}

function spend(p: Pl, cost: number): boolean {
  if (p.points < cost) return false;
  p.points -= cost;
  return true;
}

export const buyDoor = (p: Pl, cost: number): boolean => spend(p, cost);

function refill(p: Pl, ent: HostEnt): void {
  ent.mag = WEAPONS.map((w) => w.mag);
  ent.reloadUntil = WEAPONS.map(() => 0);
  p.tick = (p.tick + 1) & 15;
}

// A wall sells its weapon once and its ammunition at half price after that; a crate sells ammunition; a bench sells an upgrade once; the forge sharpens the weapon in hand, five times at most.
export function buyStation(p: Pl, ent: HostEnt, id: number): boolean {
  const s = STATIONS[id];
  if (s.kind === 'wall') {
    const bit = 1 << s.item;
    const have = (p.owned & bit) !== 0;
    if (!spend(p, have ? Math.round(s.cost / 2) : s.cost)) return false;
    p.owned |= bit;
    refill(p, ent);
    return true;
  }
  if (s.kind === 'ammo') {
    if (!spend(p, s.cost)) return false;
    refill(p, ent);
    return true;
  }
  if (s.kind === 'forge') {
    const level = forgeLevel(p.wl, ent.weapon);
    if (level >= FORGE_COSTS.length || !spend(p, forgeCost(level))) return false;
    p.wl += 1 << (3 * ent.weapon);
    return true;
  }
  const bit = 1 << s.item;
  if ((p.upg & bit) !== 0 || !spend(p, s.cost)) return false;
  p.upg |= bit;
  return true;
}
