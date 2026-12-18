import { BLADE, MELEE, STAB, WEAPONS } from './combat.ts';

// How long one swing is on screen, how much forward speed it adds on the ground, and the pause before the next.
export const SWING_SECONDS = 0.34;
export const LUNGE = 8.5;
// The blade carries the swinger further, and a heavy thrust furthest.
export const LUNGE_BLADE = 11;
export const LUNGE_STAB = 13;
// A person with the blade in hand runs this much faster.
export const BLADE_PACE = 1.14;
// How far ahead a target may be for a swing to pull the swinger towards it, and how far to the side, in radians.
export const LUNGE_SEEK = 4.2;
export const LUNGE_CONE = 0.7;
// A lunge brings the body up to this speed and no further, so striking again and again is not a way to run.
export const LUNGE_TOP = 9.5;
export const lungeOf = (kind: number): number => (kind === STAB ? LUNGE_STAB : kind === BLADE ? LUNGE_BLADE : LUNGE);
export const swingSeconds = (kind: number): number => (kind === STAB ? 0.5 : SWING_SECONDS);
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
  step(press: boolean, can: boolean, dt: number, kind = MELEE): boolean {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.left = Math.max(0, this.left - dt);
    const fresh = press && !this.held;
    this.held = press;
    if (!fresh || !can || this.cooldown > 0) return false;
    this.cooldown = WEAPONS[kind].interval;
    this.left = swingSeconds(kind);
    this.swings++;
    return true;
  }

  reset(): void {
    this.cooldown = 0;
    this.left = 0;
  }
}
