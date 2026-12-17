import type { Body } from './physics.ts';
import type { World, Zipline } from './world.ts';

export const ZIP_SPEED = 13;
// Feet to hands: the rider's body hangs this far under the cable.
export const ZIP_HANG = 2.12;
// How far the hands may be from a cable for a grab to take.
export const ZIP_REACH = 1.9;
// A ride lets go this far before the post, so the body is never inside it.
export const ZIP_ENDS = 1.0;
// The host believes a rider this close to a cable, measured from the hands.
export const ZIP_TOL = 2.7;
const HANDS = 1.8;

export interface Cable { ax: number; ay: number; az: number; ux: number; uy: number; uz: number; len: number }

const cables = new WeakMap<Zipline, Cable>();

export function cableOf(z: Zipline): Cable {
  let c = cables.get(z);
  if (!c) {
    const dx = z.x1 - z.x0;
    const dy = z.y1 - z.y0;
    const dz = z.z1 - z.z0;
    const len = Math.hypot(dx, dy, dz) || 1;
    c = { ax: z.x0, ay: z.y0, az: z.z0, ux: dx / len, uy: dy / len, uz: dz / len, len };
    cables.set(z, c);
  }
  return c;
}

export function nearestOnCable(c: Cable, x: number, y: number, z: number): { s: number; dist: number } {
  const s = Math.max(0, Math.min(c.len, (x - c.ax) * c.ux + (y - c.ay) * c.uy + (z - c.az) * c.uz));
  return { s, dist: Math.hypot(c.ax + c.ux * s - x, c.ay + c.uy * s - y, c.az + c.uz * s - z) };
}

// Whether a body at these feet could be hanging from any cable of the map.
export function onCable(world: World, x: number, y: number, z: number): boolean {
  return world.ziplines.some((l) => nearestOnCable(cableOf(l), x, y + ZIP_HANG, z).dist <= ZIP_TOL);
}

export interface ZipInput { zip?: boolean; jump: boolean }
export interface ZipNews { drove: boolean; attached: boolean; left: 'jump' | 'drop' | 'end' | null }

const NONE: ZipNews = { drove: false, attached: false, left: null };

// The ride along a cable. While it holds the body, normal movement is skipped and the body follows the cable.
export class ZipRide {
  active = false;
  line = -1;
  s = 0;
  dir: 1 | -1 = 1;
  // How far the body still is from where the cable carries it; it closes within a moment after a grab.
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private jumpWas = true;
  private zipWas = true;

  reset(): void {
    this.active = false;
    this.line = -1;
  }

  step(world: World, b: Body, inp: ZipInput, yaw: number, dt: number): ZipNews {
    const press = !!inp.zip && !this.zipWas;
    const jump = inp.jump && !this.jumpWas;
    this.zipWas = !!inp.zip;
    this.jumpWas = inp.jump;
    if (!this.active) return press && this.grab(world, b, yaw) ? { drove: true, attached: true, left: null } : NONE;
    if (jump || press) return this.leave(b, jump ? 'jump' : 'drop');
    const c = cableOf(world.ziplines[this.line]);
    this.s += this.dir * ZIP_SPEED * dt;
    const end = this.dir > 0 ? this.s >= c.len - ZIP_ENDS : this.s <= ZIP_ENDS;
    this.s = Math.max(ZIP_ENDS, Math.min(c.len - ZIP_ENDS, this.s));
    this.place(c, b, dt);
    return end ? this.leave(b, 'end') : { drove: true, attached: false, left: null };
  }

  // The cable within reach of the hands, the way it would carry the body, and where on it the grab lands.
  static reach(world: World, b: Body, yaw: number): { line: number; s: number; dir: 1 | -1 } | null {
    let best = -1;
    let at = 0;
    let bd = ZIP_REACH;
    world.ziplines.forEach((l, i) => {
      const r = nearestOnCable(cableOf(l), b.x, b.y + HANDS, b.z);
      if (r.dist < bd) {
        bd = r.dist;
        best = i;
        at = r.s;
      }
    });
    if (best < 0) return null;
    const c = cableOf(world.ziplines[best]);
    const face = -Math.sin(yaw) * c.ux - Math.cos(yaw) * c.uz;
    // Looking across the cable, ride downhill.
    const dir = Math.abs(face) > 0.05 ? (face > 0 ? 1 : -1) : c.uy <= 0 ? 1 : -1;
    const room = dir > 0 ? c.len - ZIP_ENDS - at : at - ZIP_ENDS;
    return room < 1 ? null : { line: best, s: Math.max(ZIP_ENDS, Math.min(c.len - ZIP_ENDS, at)), dir };
  }

  private grab(world: World, b: Body, yaw: number): boolean {
    const r = ZipRide.reach(world, b, yaw);
    if (!r) return false;
    const c = cableOf(world.ziplines[r.line]);
    this.line = r.line;
    this.s = r.s;
    this.dir = r.dir;
    this.active = true;
    this.ox = b.x - (c.ax + c.ux * this.s);
    this.oy = b.y - (c.ay + c.uy * this.s - ZIP_HANG);
    this.oz = b.z - (c.az + c.uz * this.s);
    b.climb = null;
    b.sliding = false;
    b.crouch = false;
    return true;
  }

  private place(c: Cable, b: Body, dt: number): void {
    const k = Math.exp(-14 * dt);
    this.ox *= k;
    this.oy *= k;
    this.oz *= k;
    b.x = c.ax + c.ux * this.s + this.ox;
    b.y = c.ay + c.uy * this.s - ZIP_HANG + this.oy;
    b.z = c.az + c.uz * this.s + this.oz;
    b.vx = c.ux * ZIP_SPEED * this.dir;
    b.vy = c.uy * ZIP_SPEED * this.dir;
    b.vz = c.uz * ZIP_SPEED * this.dir;
    b.onGround = false;
    b.crouch = false;
    b.sliding = false;
  }

  private leave(b: Body, how: 'jump' | 'drop' | 'end'): ZipNews {
    this.active = false;
    b.coyote = 0;
    b.buffer = 0;
    b.jumpHeld = true;
    if (how === 'jump') b.vy += 5.2;
    return { drove: false, attached: false, left: how };
  }
}
