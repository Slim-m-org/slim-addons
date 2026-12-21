import type { BotOrder } from '../bot.ts';
import { SITES, SPAWN_CENTRES } from './map.ts';
import { ATTACK } from './rules.ts';

export interface Spot2 { x: number; z: number }

// Where the defenders wait for an attack, and where they look: two on each site and one in the middle street.
export const HOLDS: ReadonlyArray<{ at: Spot2; look: Spot2 }> = [
  { at: { x: -24, z: -22 }, look: { x: -33, z: -12 } },
  { at: { x: 22, z: -24 }, look: { x: 33, z: -12 } },
  { at: { x: 0, z: -22 }, look: { x: 0, z: 10 } },
  { at: { x: -20, z: -30 }, look: { x: -17, z: -14 } },
  { at: { x: 21, z: -30 }, look: { x: 17, z: -14 } },
];

// Which holds leave their spot when a site is hit: the middle and one from the other site, so that one still watches it.
const ROTATES: readonly (readonly number[])[] = [[2, 4], [2, 3]];

// Everything a bot's order is worked out from, so the choice can be tested without a host.
export interface PlanView {
  side: number;
  // This bot's place among the living bots of its side, counted from 0.
  index: number;
  carrier: boolean;
  // The attackers' site for this round.
  site: number;
  planted: { x: number; z: number } | null;
  // A charge lying on the ground, and whether this bot is the attacker nearest to it.
  dropped: { x: number; y?: number; z: number } | null;
  fetch: boolean;
  // A site the attackers have been seen pushing onto, or -1.
  threat: number;
  // The attack has gathered at its staging point and goes in.
  push: boolean;
  // A defender working on the planted charge, and whether this bot is close enough to do something about it.
  defuser: { slot: number } | null;
  reach: boolean;
}

// How far from the charge an attacker still drops what it is doing to stop a defuse.
export const STOP_REACH = 45;

// Where the attack gathers before it goes onto each site: at the near end of the lane that leads there.
export const STAGES: readonly Spot2[] = [{ x: -33.5, z: 9 }, { x: 34, z: 20 }];
export const STAGE_REACH = 7;
// The attack goes in by this long into the round even if it has not all gathered.
export const PUSH_BY_MS = 30000;

// How near an attacker has to be to a site before the defenders treat it as the one under attack.
export const THREAT_REACH = 16;

const order = (at: Spot2 & { y?: number }, look: Spot2, near: number, urgent = false, prey?: number): BotOrder => ({ x: at.x, y: at.y ?? 0, z: at.z, look, near, ...(urgent ? { urgent } : {}), ...(prey === undefined ? {} : { prey }) });

// A ring of spots around a point, one per bot, so a team does not stand in one place.
function around(c: Spot2, index: number, r: number): Spot2 {
  const a = index * 1.3 + 0.4;
  return { x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r };
}

// Attackers take the charge to their site and guard it once it is down; defenders hold their spots and all go to a planted charge.
export function planFor(v: PlanView): BotOrder {
  if (v.side === ATTACK) {
    if (v.planted) {
      if (v.defuser && v.reach) return order(v.planted, v.planted, 2.5, true, v.defuser.slot);
      const at = around(v.planted, v.index, 6);
      // Half the guards watch the charge itself so a defuser is seen at once, the rest watch the way the defenders come.
      const look = v.index % 2 === 0 ? v.planted : SPAWN_CENTRES[1];
      return order(at, look, 1.5);
    }
    if (v.dropped && v.fetch) return order(v.dropped, v.dropped, 0.4, true);
    const site = SITES[v.site];
    if (!v.push) return order(around(STAGES[v.site], v.index, 2.5), site.at, 1.5, v.carrier);
    if (v.carrier) return order(site.at, SPAWN_CENTRES[1], 2, true);
    return order(around(site.at, v.index, 5), SPAWN_CENTRES[1], 1.5);
  }
  if (v.planted) return order(v.planted, v.planted, 1.1, true);
  const slot = v.index % HOLDS.length;
  const hold = HOLDS[slot];
  if (v.threat >= 0 && ROTATES[v.threat].includes(slot)) return order(around(SITES[v.threat].at, v.index, 6), SPAWN_CENTRES[0], 1.5);
  return order(hold.at, hold.look, 1.2);
}
