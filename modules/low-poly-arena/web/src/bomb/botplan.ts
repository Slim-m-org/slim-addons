import type { BotOrder } from '../bot.ts';
import type { BombLayout, Spot2, Spot3 } from './layout.ts';
import { HOLDS, QUARRY_LAYOUT, STAGES } from './map.ts';
import { ATTACK } from './rules.ts';

export type { Spot2 };
export { HOLDS, STAGES };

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
  // The map's sites and spots; Quarry Gate when left out.
  layout?: BombLayout;
}

// How far from the charge an attacker still drops what it is doing to stop a defuse.
export const STOP_REACH = 45;

export const STAGE_REACH = 7;
// The attack goes in by this long into the round even if it has not all gathered.
export const PUSH_BY_MS = 30000;

// How near an attacker has to be to a site before the defenders treat it as the one under attack.
export const THREAT_REACH = 16;

const order = (at: Spot3, look: Spot2, near: number, urgent = false, prey?: number): BotOrder => ({ x: at.x, y: at.y ?? 0, z: at.z, look, near, ...(urgent ? { urgent } : {}), ...(prey === undefined ? {} : { prey }) });

// On a map with a second way onto a site, two of the five gather there instead, and the charge stays with the main group.
export function stageFor(l: BombLayout, site: number, index: number, carrier: boolean): Spot3 {
  const flank = l.flanks?.[site];
  return flank && !carrier && index % 5 >= 3 ? flank : l.stages[site];
}

// A ring of spots around a point, one per bot, so a team does not stand in one place.
function around(c: Spot3, index: number, r: number): Spot3 {
  const a = index * 1.3 + 0.4;
  return { ...c, x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r };
}

// Attackers take the charge to their site and guard it once it is down; defenders hold their spots and all go to a planted charge.
export function planFor(v: PlanView): BotOrder {
  const l = v.layout ?? QUARRY_LAYOUT;
  const [attackCentre, defendCentre] = l.centres;
  if (v.side === ATTACK) {
    if (v.planted) {
      if (v.defuser && v.reach) return order(v.planted, v.planted, 2.5, true, v.defuser.slot);
      const at = around(v.planted, v.index, 6);
      // Half the guards watch the charge itself so a defuser is seen at once, the rest watch the way the defenders come.
      const look = v.index % 2 === 0 ? v.planted : defendCentre;
      return order(at, look, 1.5);
    }
    if (v.dropped && v.fetch) return order(v.dropped, v.dropped, 0.4, true);
    const site = l.sites[v.site];
    if (!v.push) return order(around(stageFor(l, v.site, v.index, v.carrier), v.index, 2.5), site.at, 1.5, v.carrier);
    if (v.carrier) return order(site.at, defendCentre, 2, true);
    return order(around(site.at, v.index, 5), defendCentre, 1.5);
  }
  if (v.planted) return order(v.planted, v.planted, 1.1, true);
  const slot = v.index % l.holds.length;
  const hold = l.holds[slot];
  if (v.threat >= 0 && l.rotates[v.threat].includes(slot)) return order(around(l.sites[v.threat].at, v.index, 6), attackCentre, 1.5);
  return order(hold.at, hold.look, 1.2);
}
