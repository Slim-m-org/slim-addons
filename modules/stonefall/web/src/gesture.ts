// Finger tracking for the board: how fast the finger last moved up or down, judged over its quickest recent stretch.
export interface Sample { t: number; y: number }

const WINDOW_MS = 260;
const MIN_SPAN_MS = 8;

// Pixels per millisecond downward (negative is up) over the quickest stretch of at least 8 ms in the last quarter second.
export function quickest(trail: readonly Sample[], now: number): number {
  const recent = trail.filter((s) => now - s.t <= WINDOW_MS);
  let best = 0;
  for (let i = 0; i < recent.length; i++) {
    for (let j = i + 1; j < recent.length; j++) {
      const span = recent[j].t - recent[i].t;
      if (span < MIN_SPAN_MS) continue;
      const v = (recent[j].y - recent[i].y) / span;
      if (Math.abs(v) > Math.abs(best)) best = v;
    }
  }
  return best;
}

export type Flick = 'hard' | 'hold' | null;

const FAST = 0.45;

// A flick is a long enough move that had a fast stretch in it; a slow pull is a soft drop, never a flick.
export function flickOf(dy: number, dx: number, cell: number, speed: number): Flick {
  const vertical = Math.abs(dy) > Math.abs(dx) * 1.5;
  if (!vertical) return null;
  if (dy > cell * 3 && speed > FAST) return 'hard';
  if (dy < -cell * 2.5 && speed < -FAST) return 'hold';
  return null;
}
