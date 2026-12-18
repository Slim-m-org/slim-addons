import { TRAPS } from './layout.ts';

// The three floor traps: how long each has left running, how long until it can be pulled again, and who pulled it.
export class Traps {
  readonly cooldown = TRAPS.map(() => 0);
  readonly running = TRAPS.map(() => 0);
  readonly by = TRAPS.map(() => -1);
  readonly pulse = TRAPS.map(() => 0);

  reset(): void {
    for (let i = 0; i < TRAPS.length; i++) this.cooldown[i] = this.running[i] = this.pulse[i] = 0;
    this.by.fill(-1);
  }

  ready(id: number): boolean {
    return this.cooldown[id] <= 0 && this.running[id] <= 0;
  }

  // `cooldownMul` is below one for a Trapper, who gets its traps back sooner.
  fire(id: number, slot: number, cooldownMul: number): boolean {
    if (!this.ready(id)) return false;
    this.running[id] = TRAPS[id].secs;
    this.cooldown[id] = TRAPS[id].cooldown * cooldownMul;
    this.by[id] = slot;
    this.pulse[id] = 0;
    return true;
  }

  step(dt: number): void {
    for (let i = 0; i < TRAPS.length; i++) {
      if (this.running[i] > 0) {
        this.running[i] = Math.max(0, this.running[i] - dt);
        this.pulse[i] += dt;
      } else this.cooldown[i] = Math.max(0, this.cooldown[i] - dt);
    }
  }

  // One number a trap on the wire: 100 plus the seconds it has left while it runs, otherwise the seconds until it is ready.
  frame(): number[] {
    return TRAPS.map((_, i) => (this.running[i] > 0 ? 100 + Math.ceil(this.running[i]) : Math.min(99, Math.ceil(this.cooldown[i]))));
  }

  restore(wire: number[]): void {
    this.reset();
    wire.forEach((v, i) => {
      if (i >= TRAPS.length) return;
      if (v > 100) this.running[i] = v - 100;
      else this.cooldown[i] = v;
    });
  }

  // Whether a spot is inside a trap's zone.
  inside(id: number, x: number, z: number, y: number): boolean {
    const t = TRAPS[id];
    return x >= t.x0 && x <= t.x1 && z >= t.z0 && z <= t.z1 && y < 1.6;
  }
}
