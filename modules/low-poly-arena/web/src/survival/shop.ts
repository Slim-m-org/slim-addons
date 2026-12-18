import { WEAPONS } from '../combat.ts';
import type { HostEnt } from '../host.ts';
import { reloadMul, repairMul, reviveMul, ammoMul, MAX_LIVES } from './cards.ts';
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
  // Reward cards taken, the three on offer now, how many times they can get up on their own, and whether they have asked for the next wave.
  cards: number;
  offer: number[];
  lives: number;
  ready: boolean;
  // Their part in the night, for the end screen: damage dealt, hands given, boards mended, times downed.
  dmg: number;
  revives: number;
  repairs: number;
  downs: number;
  // Three bits a weapon: how far the forge has sharpened it, 0 to 5.
  wl: number;
  tick: number;
  lastHurt: number;
  // The card key held, so that one press is one pick.
  pickHeld: number;
  use: boolean;
  usePrev: boolean;
  repair: number;
}

// A lone player gets two Last Stands and a pair one each, so that a night is fair for any number of people.
export const startLives = (players: number): number => Math.max(0, 3 - players);

export const newPlayer = (slot: number, points: number, lives = 0): Pl => ({
  slot, points, earned: 0, kills: 0, st: 0, down: 0, prog: 0, owned: 1, upg: 0, wl: 0, tick: 0, lastHurt: 99, pickHeld: 0, use: false, usePrev: false, repair: 0,
  cards: 0, offer: [], lives, ready: false, dmg: 0, revives: 0, repairs: 0, downs: 0,
});

const HANDS = 8;
export const FORGE_COSTS = [1200, 2800, 5000, 8000, 12000];
export const FORGE_BOOST = 0.2;
export const forgeLevel = (wl: number, weapon: number): number => (wl >> (3 * weapon)) & 7;
export const forgeCost = (level: number): number => FORGE_COSTS[level] ?? Infinity;
export const forgeMul = (wl: number, weapon: number): number => 1 + FORGE_BOOST * forgeLevel(wl, weapon);
export const reviveSeconds = (p: Pl): number => ((p.upg & HANDS) !== 0 ? 1.5 : 3) * reviveMul(p.cards);
export const repairGap = (p: Pl): number => ((p.upg & HANDS) !== 0 ? 0.35 : 0.7) * repairMul(p.cards);

export function ownedList(owned: number): number[] {
  return WEAPONS.map((_, i) => i).filter((i) => (owned & (1 << i)) !== 0);
}

function spend(p: Pl, cost: number): boolean {
  if (p.points < cost) return false;
  p.points -= cost;
  return true;
}

export const buyDoor = (p: Pl, cost: number): boolean => spend(p, cost);

export function refill(p: Pl, ent: HostEnt): void {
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
    if (!spend(p, have ? Math.round((s.cost / 2) * ammoMul(p.cards)) : s.cost)) return false;
    p.owned |= bit;
    refill(p, ent);
    return true;
  }
  if (s.kind === 'ammo') {
    if (!spend(p, Math.round(s.cost * ammoMul(p.cards)))) return false;
    refill(p, ent);
    return true;
  }
  if (s.kind === 'forge') {
    const level = forgeLevel(p.wl, ent.weapon);
    if (level >= FORGE_COSTS.length || !spend(p, forgeCost(level))) return false;
    p.wl += 1 << (3 * ent.weapon);
    return true;
  }
  if (s.item === LAST_STAND) {
    if (p.lives >= MAX_LIVES || !spend(p, s.cost)) return false;
    p.lives++;
    return true;
  }
  const bit = 1 << s.item;
  if ((p.upg & bit) !== 0 || !spend(p, s.cost)) return false;
  p.upg |= bit;
  return true;
}

// The bench item that is a charge rather than a bit.
export const LAST_STAND = 4;

// Reload time for somebody with these upgrades and cards, as a share of the usual.
export const reloadShare = (p: { upg: number; cards: number }): number => ((p.upg & 4) !== 0 ? 0.6 : 1) * reloadMul(p.cards);
