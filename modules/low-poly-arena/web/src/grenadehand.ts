import { raycastWorld } from './combat.ts';
import { FUSE_MS, GRENADES_PER_LIFE, THROW_SPEED, type GrenadeThrow } from './grenades.ts';
import { dirFrom } from './util.ts';
import type { World } from './world.ts';

export type HandPhase = 'idle' | 'draw' | 'cook' | 'throw';

// Seconds to pull the pin, and from letting go of the key to the grenade leaving the hand, and until the hand is free again.
export const DRAW_S = 0.26;
export const RELEASE_S = 0.16;
export const THROW_S = 0.46;
// A throw leaves a little above where the view points, as a lob does.
const LIFT = 0.13;

export interface HandNews { pinned: boolean; release: boolean }

// The player's grenade hand: pull the pin, hold to cook, let go to throw.
export class GrenadeHand {
  count = GRENADES_PER_LIFE;
  phase: HandPhase = 'idle';
  // Seconds in this phase, and milliseconds since the pin came out.
  t = 0;
  cookMs = 0;
  private hostCount = GRENADES_PER_LIFE;
  private held = true;
  private out = false;
  private n = 0;

  get busy(): boolean {
    return this.phase !== 'idle';
  }

  get fuseLeftMs(): number {
    return Math.max(0, FUSE_MS - this.cookMs);
  }

  refill(): void {
    this.count = GRENADES_PER_LIFE;
    this.reset();
  }

  reset(): void {
    this.phase = 'idle';
    this.t = 0;
    this.cookMs = 0;
    this.out = false;
  }

  // The host's count wins when it is lower: a throw it refused is gone. It only ever goes up with a refill.
  sync(hostCount: number): void {
    this.count = hostCount > this.hostCount ? hostCount : Math.min(this.count, hostCount);
    this.hostCount = hostCount;
  }

  step(key: boolean, can: boolean, dt: number): HandNews {
    const news: HandNews = { pinned: false, release: false };
    const press = key && !this.held;
    this.held = key;
    if (this.phase === 'idle') {
      if (press && can && this.count > 0) {
        this.phase = 'draw';
        this.t = 0;
        this.cookMs = 0;
        this.out = false;
        news.pinned = true;
      }
      return news;
    }
    this.t += dt;
    this.cookMs += dt * 1000;
    if (this.phase === 'draw' && this.t >= DRAW_S) this.phase = 'cook';
    if (this.phase === 'cook' && (!key || this.cookMs >= FUSE_MS)) {
      this.phase = 'throw';
      this.t = 0;
    }
    if (this.phase === 'throw') {
      // A grenade cooked to the end goes off in the hand.
      if (!this.out && (this.t >= RELEASE_S || this.cookMs >= FUSE_MS)) {
        this.out = true;
        this.count--;
        news.release = true;
      }
      if (this.t >= THROW_S) this.reset();
    }
    return news;
  }

  // The claim for the throw: out from the eye along the view, with the thrower's own speed added.
  throwFrom(world: World, eye: [number, number, number], yaw: number, pitch: number, vel: [number, number, number]): GrenadeThrow {
    const d = dirFrom(yaw, pitch + LIFT);
    const wall = raycastWorld(world, eye[0], eye[1], eye[2], d[0], d[1], d[2], 0.6);
    const reach = wall ? Math.max(0, wall.t - 0.2) : 0.45;
    const boom = this.cookMs >= FUSE_MS;
    const speed = boom ? 0 : THROW_SPEED;
    const c = (v: number): number => Math.round(v * 100);
    return {
      n: ++this.n & 0xffffff,
      o: [c(eye[0] + d[0] * reach), c(eye[1] + d[1] * reach - 0.1), c(eye[2] + d[2] * reach)],
      v: [c(d[0] * speed + vel[0] * 0.7), c(d[1] * speed + vel[1] * 0.4), c(d[2] * speed + vel[2] * 0.7)],
      fuse: boom ? 0 : Math.round(this.fuseLeftMs),
    };
  }
}
