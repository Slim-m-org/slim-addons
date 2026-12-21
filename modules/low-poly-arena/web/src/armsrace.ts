import { ANVIL, BLADE, HUSH, LMG, MELEE, MARKSMAN, PISTOL, RIFLE, SHOTGUN, SMG, SNIPER, SPINDLE, STAB, TRIAD } from './combat.ts';
import type { GameMode } from './modes.ts';

// The fixed order every player climbs. The weapon in hand is the whole state: the level is where it sits in this list.
export const ARMS_ORDER = [PISTOL, ANVIL, SMG, TRIAD, RIFLE, SHOTGUN, SPINDLE, MARKSMAN, HUSH, LMG, SNIPER, BLADE];
const LAST = ARMS_ORDER.length - 1;

const weaponAt = (level: number): number => ARMS_ORDER[Math.min(level, LAST)];

export const ARMS_RACE: GameMode = {
  label: 'Arms race',
  fixedLoadout: true,
  infiniteAmmo: true,
  noDuel: true,
  ladder: ARMS_ORDER,
  weaponFor: (_host, ent) => weaponAt(ent.level ?? 0),
  loadoutFor: (_host, ent) => [weaponAt(ent.level ?? 0)],
  adoptedEnt: (_host, ent, weapon) => {
    ent.level = Math.max(0, ARMS_ORDER.indexOf(weapon));
    ent.weapon = weaponAt(ent.level);
  },
  onRoundStart: (host) => {
    for (const e of host.ents.values()) {
      e.level = 0;
      e.weapon = ARMS_ORDER[0];
    }
  },
  // A quick strike with a gun counts on the board but moves nobody on the ladder, so it can neither skip a level nor take one.
  onKill: (_host, killer, victim, weapon) => {
    if (weapon === MELEE) return;
    killer.level = (killer.level ?? 0) + 1;
    killer.weapon = weaponAt(killer.level);
    if (weapon !== BLADE && weapon !== STAB) return;
    victim.level = Math.max(0, (victim.level ?? 0) - 1);
    victim.weapon = weaponAt(victim.level);
  },
  // Past the last level means a kill with the last weapon.
  won: (_host, killer) => (killer.level ?? 0) > LAST,
};
