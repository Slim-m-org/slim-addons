import { forwardSpeed, giveBoost, type Kart } from './kart.ts';

export const DRAFT_NEAR = 5;
export const DRAFT_FAR = 20;
export const DRAFT_HALF_WIDTH = 2.6;
export const DRAFT_CHARGE_MS = 800;
export const DRAFT_COOLDOWN_MS = 2500;
const DRAFT_MIN_SPEED = 16;
const DRAFT_BOOST_S = 0.9;
const DRAFT_BOOST_MUL = 1.12;

export interface Ahead { x: number; z: number; vx: number; vz: number }

// Tailing a kart close behind in a straight line charges a short tow that pulls you along.
export class Draft {
  private since = -1;
  private readyAt = 0;

  reset(): void {
    this.since = -1;
    this.readyAt = 0;
  }

  // Returns true on the frame the tow kicks in.
  update(k: Kart, others: Iterable<Ahead>, now: number): boolean {
    if (!this.tailing(k, others) || now < this.readyAt) {
      this.since = -1;
      return false;
    }
    if (this.since < 0) this.since = now;
    if (now - this.since < DRAFT_CHARGE_MS) return false;
    this.since = -1;
    this.readyAt = now + DRAFT_COOLDOWN_MS;
    giveBoost(k, DRAFT_BOOST_S, DRAFT_BOOST_MUL);
    return true;
  }

  private tailing(k: Kart, others: Iterable<Ahead>): boolean {
    if (k.spinT > 0 || k.offroad || forwardSpeed(k) < DRAFT_MIN_SPEED) return false;
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    for (const o of others) {
      const dx = o.x - k.x;
      const dz = o.z - k.z;
      const along = dx * fx + dz * fz;
      const across = Math.abs(dx * fz - dz * fx);
      if (along < DRAFT_NEAR || along > DRAFT_FAR || across > DRAFT_HALF_WIDTH) continue;
      if (o.vx * fx + o.vz * fz >= DRAFT_MIN_SPEED * 0.75) return true;
    }
    return false;
  }
}
