import { PISTOL, WEAPONS } from '../combat.ts';
import type { HostEnt } from '../host.ts';
import { trapCooldownMul } from './cards.ts';
import type { SurvivalGame } from './game.ts';
import { CRATE_COST, DOORS, LAMP_COST, STATIONS, needsPower } from './layout.ts';
import { QUEST_ROPE } from './layoutdef.ts';
import { BOX_NONE, BOX_ROLLING, BOX_ROLL_SECS, BOX_WAIT_SECS, buyDoor, buyStation, refill, repairGap, takeWeapon, type Pl } from './shop.ts';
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
  if (s.kind === 'crate') crate(p, ent);
  else buyStation(p, ent, s.id);
}

// The rifle everybody starts with, the pistol, and the sentry, strike and thrust that are never held.
const NOT_IN_CRATE = new Set([0, PISTOL, 8, 9, 10]);

// What the crate can give this player: nothing a wall of this map sells, and nothing they carry.
export function cratePool(owned: number): number[] {
  const sold = new Set(STATIONS.filter((s) => s.kind === 'wall').map((s) => s.item));
  return WEAPONS.map((_, i) => i).filter((i) => !NOT_IN_CRATE.has(i) && !sold.has(i) && (owned & (1 << i)) === 0);
}

// The first press pays and starts it picking; once it holds something out, the next press takes it. Walking off leaves it.
function crate(p: Pl, ent: HostEnt): void {
  if (p.box === BOX_ROLLING) return;
  if (p.box !== BOX_NONE) {
    takeWeapon(p, ent.weapon, p.box);
    p.box = BOX_NONE;
    refill(p, ent);
    return;
  }
  if (p.points < CRATE_COST || cratePool(p.owned).length === 0) return;
  p.points -= CRATE_COST;
  p.box = BOX_ROLLING;
  p.boxT = BOX_ROLL_SECS;
}

export function stepCrate(game: SurvivalGame, p: Pl, dt: number): void {
  if (p.box === BOX_NONE) return;
  p.boxT -= dt;
  if (p.boxT > 0 && p.st === 0) return;
  const pool = cratePool(p.owned);
  if (p.box === BOX_ROLLING && p.st === 0 && pool.length > 0) {
    p.box = pool[Math.floor(game.host.random() * pool.length)];
    p.boxT = BOX_WAIT_SECS;
  } else p.box = BOX_NONE;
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

