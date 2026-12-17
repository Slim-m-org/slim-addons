import { MELEE, WEAPONS } from './combat.ts';

// How long one swing is on screen, how much forward speed it adds on the ground, and the pause before the next.
export const SWING_SECONDS = 0.34;
export const LUNGE = 8.5;
// A lunge brings the body up to this speed and no further, so striking again and again is not a way to run.
export const LUNGE_TOP = 9.5;
export const MELEE_COOLDOWN = WEAPONS[MELEE].interval;

// The page's side of the quick strike: a press starts a swing when the last one is over.
export class Melee {
  private cooldown = 0;
  private left = 0;
  private held = false;
  // Swings so far, so that the blade can alternate sides.
  swings = 0;

  get busy(): boolean {
    return this.left > 0;
  }

  // True on the step a new swing starts.
  step(press: boolean, can: boolean, dt: number): boolean {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.left = Math.max(0, this.left - dt);
    const fresh = press && !this.held;
    this.held = press;
    if (!fresh || !can || this.cooldown > 0) return false;
    this.cooldown = MELEE_COOLDOWN;
    this.left = SWING_SECONDS;
    this.swings++;
    return true;
  }

  reset(): void {
    this.cooldown = 0;
    this.left = 0;
  }
}
