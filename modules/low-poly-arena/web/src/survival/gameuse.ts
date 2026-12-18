import { WEAPONS } from '../combat.ts';
import type { HostEnt } from '../host.ts';
import { trapCooldownMul } from './cards.ts';
import type { SurvivalGame } from './game.ts';
import { CRATE_COST, DOORS, STATIONS, TRAPS } from './layout.ts';
import { buyDoor, buyStation, refill, repairGap, type Pl } from './shop.ts';
import type { UseTarget } from './use.ts';
import { REPAIR_POINTS } from './waves.ts';

// What pressing the use key at a door, a stand or a trap does for a player.
export function useStation(game: SurvivalGame, p: Pl, ent: HostEnt, target: UseTarget): void {
  if (target.kind === 'door') {
    const door = DOORS[target.id];
    if (!buyDoor(p, door.cost)) return;
    game.doors |= 1 << door.id;
    game.applyWorld();
    return;
  }
  if (target.kind !== 'station') return;
  const s = STATIONS[target.id];
  if (s.kind === 'trap') {
    if (p.points < s.cost || !game.traps.ready(s.item)) return;
    p.points -= s.cost;
    game.traps.fire(s.item, p.slot, trapCooldownMul(p.cards));
    return;
  }
  if (s.kind === 'plate') {
    if (game.iron || p.points < s.cost) return;
    p.points -= s.cost;
    game.iron = true;
    return;
  }
  if (s.kind === 'crate') crate(game, p, ent);
  else buyStation(p, ent, s.id);
}

// The weapons past these are the sentry, the strike and the thrust, which nobody holds.
const CARRIED = 8;

// A weapon you do not have, drawn at random; once you have them all it is only a refill.
function crate(game: SurvivalGame, p: Pl, ent: HostEnt): void {
  if (p.points < CRATE_COST) return;
  p.points -= CRATE_COST;
  const unowned = WEAPONS.map((_, i) => i).filter((i) => i < CARRIED && (p.owned & (1 << i)) === 0);
  if (unowned.length > 0) p.owned |= 1 << unowned[Math.floor(game.host.random() * unowned.length)];
  refill(p, ent);
}

export function useBoards(game: SurvivalGame, p: Pl, op: number, dt: number): void {
  if (game.boards[op] >= 4 || game.repairHeld(op)) return;
  p.repair += dt;
  if (p.repair < repairGap(p)) return;
  p.repair = 0;
  game.boards[op]++;
  game.pay(p, game.iron ? REPAIR_POINTS * 2 : REPAIR_POINTS);
  p.repairs++;
  game.applyWorld();
}

export const trapName = (item: number): string => TRAPS[item].name;
