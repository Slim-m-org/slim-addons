import { clamp } from '../../../../web-shared/src/util.ts';

export interface BodyNews { speed: number; sideways: number; onGround: boolean; sliding: boolean; climbing: boolean; sprinting: boolean; aim: number; walked: number }

// The small moves of a head on a running body: it dips on landing, leans into a strafe, and rides each step.
export class HeadMotion {
  // Share of full movement, from the player's settings.
  amount = 1;
  eye = 1.62;
  roll = 0;
  // Extra share of the field of view at a sprint.
  wide = 0;
  private dip = 0;
  private dipV = 0;
  private bump = 0;
  private bumpV = 0;

  land(force: number): void {
    this.dipV -= clamp(force * 0.24, 0, 3);
  }

  flinch(side: number): void {
    this.bumpV += side * 0.5;
  }

  reset(): void {
    this.dip = this.dipV = this.bump = this.bumpV = 0;
  }

  update(dt: number, b: BodyNews, standing: number): void {
    const step = Math.min(dt, 0.05);
    for (let left = step; left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.dipV += (-this.dip * 190 - this.dipV * 19) * h;
      this.dip += this.dipV * h;
      this.bumpV += (-this.bump * 220 - this.bumpV * 18) * h;
      this.bump += this.bumpV * h;
    }
    // Eased by time, not by frame, so that crouching feels the same at any frame rate.
    this.eye += (standing - (b.sliding ? 0.18 : 0) - this.eye) * (1 - Math.exp(-dt * (b.sliding ? 16 : 13)));
    const lean = -b.sideways * 0.0016 * b.speed - (b.sliding ? 0.06 : 0);
    this.roll += (lean - this.roll) * (1 - Math.exp(-dt * 9));
    const wide = (b.sprinting && b.speed > 6 ? 0.055 : 0) + (b.sliding ? 0.085 : 0);
    this.wide += (wide * (1 - b.aim) - this.wide) * (1 - Math.exp(-dt * 8));
  }

  // Offsets for the camera: up, sideways, pitch, roll.
  offsets(b: BodyNews): { up: number; side: number; pitch: number; roll: number } {
    const k = this.amount * (1 - b.aim * 0.85);
    const ride = b.onGround && !b.sliding ? clamp(b.speed / 8, 0, 1) : 0;
    const beat = b.walked * 1.42;
    return {
      up: this.dip * k + (Math.abs(Math.cos(beat)) - 0.6) * 0.034 * ride * k,
      side: Math.cos(beat) * 0.014 * ride * k,
      pitch: this.dip * 0.16 * k - (b.climbing ? 0.03 * k : 0),
      roll: (this.roll + this.bump * 0.12) * this.amount + Math.cos(beat) * 0.0022 * ride * k,
    };
  }
}
