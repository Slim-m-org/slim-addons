import { ANVIL, BLADE, HUSH, LMG, MARKSMAN, PISTOL, RIFLE, SHOTGUN, SMG, SPINDLE, TRIAD } from './combat.ts';
import type { Host, HostEnt } from './host.ts';

// A player's two weapons: the one in hand at a spawn, and the one on the other key.
export type Kit = [number, number];

export const PRIMARIES: readonly number[] = [RIFLE, SMG, TRIAD, MARKSMAN, SPINDLE, LMG];
export const SECONDARIES: readonly number[] = [SHOTGUN, PISTOL, ANVIL, HUSH, BLADE];
// The Arena's own two weapons, so a player who never chooses plays what they always did.
export const DEFAULT_KIT: Kit = [RIFLE, SHOTGUN];

export function validKit(primary: number, secondary: number): boolean {
  return PRIMARIES.includes(primary) && SECONDARIES.includes(secondary);
}

// An older save, or one a page wrote by hand, may hold anything.
export function cleanKit(primary: unknown, secondary: unknown): Kit | null {
  return typeof primary === 'number' && typeof secondary === 'number' && validKit(primary, secondary) ? [primary, secondary] : null;
}

interface Chosen { pending: Kit; active: Kit | null }
const chosen = new WeakMap<HostEnt, Chosen>();

const usesKits = (host: Host, ent: HostEnt): boolean => ent.kind === 0 && !host.world.duel && host.rules.kits === true;

// The page asked for these; they are held from the next spawn, or at once for somebody the host has no record of.
// `held` is what the page has in hand now. It wins, since a choice can cross a spawn or a change of host on the way.
export function chooseKit(host: Host, ent: HostEnt, primary: number, secondary: number, held?: Kit): void {
  if (!usesKits(host, ent) || !validKit(primary, secondary)) return;
  const rec = chosen.get(ent) ?? { pending: [primary, secondary] as Kit, active: null };
  rec.pending = [primary, secondary];
  if (held && validKit(held[0], held[1])) rec.active = held;
  rec.active ??= rec.pending;
  chosen.set(ent, rec);
}

// What the player may hold now. Somebody the host has not heard from yet (a new host, a new player) keeps what they have in hand.
export function kitLoadout(host: Host, ent: HostEnt): number[] {
  const base = host.world.loadout;
  if (!usesKits(host, ent)) return base;
  const rec = chosen.get(ent);
  if (rec?.active) return [...rec.active];
  const held = [...PRIMARIES, ...SECONDARIES].includes(ent.weapon) && !base.includes(ent.weapon) ? [ent.weapon] : [];
  return [...base, ...held];
}

// A spawn is when the chosen kit takes over, and its first weapon is in hand.
export function kitWeapon(host: Host, ent: HostEnt): number {
  if (!usesKits(host, ent)) return host.world.loadout[0];
  const rec = chosen.get(ent);
  if (rec) rec.active = rec.pending;
  return rec?.active?.[0] ?? host.world.loadout[0];
}

// A new host puts somebody who held one of these back in hand; anything else is the map's.
export function kitAdopted(_host: Host, ent: HostEnt, weapon: number): void {
  if ([...PRIMARIES, ...SECONDARIES].includes(weapon)) ent.weapon = weapon;
}
