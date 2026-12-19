const REACH = 0.4;
const DEAD = 0.05;
const CURVE = 1.25;

// Steering from where a finger is on the wheel strip: the middle is straight and 40% of the width either side is full lock.
export function stripSteer(x: number, left: number, width: number): number {
  if (width <= 0) return 0;
  const u = (x - (left + width / 2)) / (width * REACH);
  const mag = Math.min(1, Math.abs(u));
  if (mag < DEAD) return 0;
  return Math.sign(u) * Math.pow((mag - DEAD) / (1 - DEAD), CURVE);
}

// The one finger that holds the wheel: a second finger or a palm is ignored, and only the first one's end lets go.
export class WheelFinger {
  private id: number | null = null;

  get held(): boolean { return this.id !== null; }

  take(id: number): boolean {
    if (this.id !== null) return false;
    this.id = id;
    return true;
  }

  owns(id: number): boolean { return this.id === id; }

  release(id: number): boolean {
    if (this.id !== id) return false;
    this.id = null;
    return true;
  }

  drop(): void { this.id = null; }
}

export type HintKind = 'touch' | 'pad' | 'keys';

// The touch hint belongs to a phone, not to any screen that happens to report a touch point.
export function hintKind(touchPadOn: boolean, coarsePointer: boolean, padInUse: boolean): HintKind {
  if (padInUse) return 'pad';
  return touchPadOn && coarsePointer ? 'touch' : 'keys';
}
