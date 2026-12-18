import { lineOfSight, type WeaponDef } from './combat.ts';
import type { Pose } from './hitbox.ts';
import { wrapAngle } from './util.ts';
import type { World } from './world.ts';

// A blow lands on anyone whose body is inside a cone in front of the swinger, whatever the height; a body is this wide.
const BODY_R = 0.3;
// Close enough that the swinger is already inside the other's body, so the angle no longer matters.
const INSIDE = 0.45;
// From behind means the victim faces within this angle of the way the blow travels.
const BEHIND_COS = Math.cos((60 * Math.PI) / 180);
// A blow from behind is not a matter of damage tables: it takes the whole of a life.
export const BACKSTAB_DAMAGE = 200;

export interface Contact { dist: number; at: [number, number, number]; behind: boolean }

// Where a blow from `o` along `yaw` meets a body in this pose, or null.
export function coneContact(o: number[], yaw: number, w: WeaponDef, p: Pose): Contact | null {
  const arc = ((w.arc ?? 40) * Math.PI) / 180;
  const top = 1.8 - 0.65 * Math.max(p.crouch, p.slide);
  const y = Math.min(p.y + top, Math.max(p.y + 0.1, o[1]));
  const dx = p.x - o[0];
  const dz = p.z - o[2];
  const flat = Math.hypot(dx, dz);
  if (Math.hypot(flat, y - o[1]) - BODY_R > w.range) return null;
  if (flat > INSIDE) {
    const off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - yaw));
    if (off > arc + Math.atan2(BODY_R, flat)) return null;
  }
  const chest = Math.min(p.y + top - 0.25, Math.max(p.y + 0.4, o[1]));
  const behind = flat > INSIDE && (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / flat > BEHIND_COS;
  return { dist: Math.max(0, flat - BODY_R), at: [p.x, chest, p.z], behind };
}

// The nearest body a blow meets, one that is not behind a wall; host and page both pick with this.
export function swingTarget<K>(world: World, o: number[], yaw: number, w: WeaponDef, cands: Array<{ who: K; pose: Pose }>): { who: K; contact: Contact } | null {
  let best: { who: K; contact: Contact } | null = null;
  for (const { who, pose } of cands) {
    const contact = coneContact(o, yaw, w, pose);
    if (!contact || (best && contact.dist >= best.contact.dist)) continue;
    if (lineOfSight(world, o[0], o[1], o[2], contact.at[0], contact.at[1], contact.at[2])) best = { who, contact };
  }
  return best;
}
