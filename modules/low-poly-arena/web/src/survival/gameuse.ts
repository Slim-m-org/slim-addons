import { WEAPONS } from '../combat.ts';
import type { HostEnt } from '../host.ts';
import { trapCooldownMul } from './cards.ts';
import type { SurvivalGame } from './game.ts';
import { CRATE_COST, DOORS, LAMP_COST, STATIONS, needsPower } from './layout.ts';
import { QUEST_ROPE } from './layoutdef.ts';
import { buyDoor, buyStation, refill, repairGap, takeWeapon, type Pl } from './shop.ts';
import type { UseTarget } from './use.ts';
import { REPAIR_POINTS } from './waves.ts';

// The bell rope is held, not pressed.
export const isRope = (t: UseTarget): boolean => t.kind === 'station' && STATIONS[t.id].kind === 'quest' && STATIONS[t.id].item === QUEST_ROPE;

// What pressing the use key at a door, a stand or a trap does for a player.
export function useStation(game: SurvivalGame, p: Pl, ent: HostEnt, target: UseTarget): void {
  if (target.kind === 'door') {
    const door = DOORS[target.id];
    if (!buyDoor(p, door.cost)) return;
    game.openDoors([door.id, ...(door.with ?? [])]);
    return;
  }
  if (target.kind !== 'station') return;
  const s = STATIONS[target.id];
  if (needsPower(s) && game.grid < 1) return;
  if (s.kind === 'power') {
    if (game.grid >= 1 || p.points < s.cost) return;
    p.points -= s.cost;
    game.grid = 1;
    return;
  }
  if (s.kind === 'quest') {
    game.quest.use(game, s);
    return;
  }
  if (s.kind === 'lamp') {
    if (game.grid !== 1 || p.points < LAMP_COST) return;
    p.points -= LAMP_COST;
    game.grid = 2;
    return;
  }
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

// The sentry, the strike and the thrust are never held; every other weapon can be bought or drawn.
const NOT_CARRIED = new Set([8, 9, 10]);

// A weapon you do not have, drawn at random; once you have them all it is only a refill.
function crate(game: SurvivalGame, p: Pl, ent: HostEnt): void {
  if (p.points < CRATE_COST) return;
  p.points -= CRATE_COST;
  const unowned = WEAPONS.map((_, i) => i).filter((i) => !NOT_CARRIED.has(i) && (p.owned & (1 << i)) === 0);
  if (unowned.length > 0) takeWeapon(p, ent.weapon, unowned[Math.floor(game.host.random() * unowned.length)]);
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

