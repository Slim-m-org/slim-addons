import { blastAt, flightAt, fly, STEP_S, type Flight, type GrenadeThrow } from './grenades.ts';
import type { World } from './world.ts';

export type Spot3 = [number, number, number];

export interface NadeHooks {
  thrown?(at: Spot3, mine: boolean): void;
  bounced?(at: Spot3, speed: number): void;
  boomed?(at: Spot3, slot: number): void;
}

export interface LiveNade {
  slot: number;
  n: number;
  mine: boolean;
  flight: Flight;
  // This page's own clock at the throw.
  start: number;
  next: number;
}

export interface NadePose { slot: number; at: Spot3; age: number; fuseLeft: number }

// The grenades in the air on this page, each drawn along the arc its throw claim gives, so every page sees the same one.
export class NadeField {
  live: LiveNade[] = [];
  private readonly tmp: Spot3 = [0, 0, 0];

  clear(): void {
    this.live = [];
  }

  add(world: World, slot: number, th: GrenadeThrow, start: number, mine: boolean, hooks: NadeHooks): boolean {
    if (this.live.some((g) => g.n === th.n && (g.mine ? mine || g.slot === slot : g.slot === slot))) return false;
    const flight = fly(world, th);
    this.live.push({ slot, n: th.n, mine, flight, start, next: 0 });
    hooks.thrown?.([th.o[0] / 100, th.o[1] / 100, th.o[2] / 100], mine);
    return true;
  }

  step(now: number, hooks: NadeHooks): void {
    for (const g of this.live) {
      const age = (now - g.start) / 1000;
      while (g.next < g.flight.bounces.length && g.flight.bounces[g.next].step * STEP_S <= age) {
        const b = g.flight.bounces[g.next++];
        const at = flightAt(g.flight, b.step * STEP_S, [0, 0, 0]);
        if (age - b.step * STEP_S < 0.5) hooks.bounced?.(at, b.speed);
      }
    }
    const done = this.live.filter((g) => (now - g.start) / 1000 >= g.flight.steps * STEP_S);
    if (done.length === 0) return;
    this.live = this.live.filter((g) => !done.includes(g));
    for (const g of done) if ((now - g.start) / 1000 - g.flight.steps * STEP_S < 1) hooks.boomed?.(blastAt(g.flight), g.slot);
  }

  poses(now: number): NadePose[] {
    return this.live.map((g) => {
      const age = Math.max(0, (now - g.start) / 1000);
      const at = flightAt(g.flight, age, [this.tmp[0], this.tmp[1], this.tmp[2]]);
      return { slot: g.slot, at, age, fuseLeft: g.flight.steps * STEP_S - age };
    });
  }
}
