// Where the buttons of the on screen pad sit: a big one under the right thumb, and the others on two arcs around it.

export interface Spot { right: number; bottom: number; size: number }

export const MAIN_SIZE = 86;
export const ARC_SIZE = 50;
const MAIN_AT = 56;
const ARCS = [{ radius: 90, from: -14, to: 104 }, { radius: 148, from: -9, to: 99 }] as const;
export const STICK_R = 58;
const DEAD = 0.14;

export const mainSpot = (): Spot => ({ right: MAIN_AT, bottom: MAIN_AT, size: MAIN_SIZE });

/** The centres of `count` buttons on an arc, the first one lowest and furthest left. A pad with one arc has room for bigger ones. */
export function arcSpots(arc: 0 | 1, count: number, size = ARC_SIZE): Spot[] {
  const { radius, from, to } = ARCS[arc];
  const step = (to - from) / Math.max(count, 2);
  return Array.from({ length: count }, (_, i) => {
    const a = ((count < 4 ? from + step * (i + 0.5) : from + ((to - from) * i) / (count - 1)) * Math.PI) / 180;
    return { right: MAIN_AT + Math.cos(a) * radius, bottom: MAIN_AT + Math.sin(a) * radius, size };
  });
}

/** How much the pad grows or shrinks with the screen, so a thumb finds the same things on a small phone and a tablet. */
export function padScale(width: number, height: number): number {
  return Math.min(1.1, Math.max(0.82, Math.min(height / 360, width / 660)));
}

/** A push of the stick as a vector no longer than one, with a small middle that does nothing. */
export function stickVector(dx: number, dy: number, radius = STICK_R, dead = DEAD): [number, number] {
  const len = Math.hypot(dx, dy) / radius;
  if (len <= dead) return [0, 0];
  const k = Math.min(1, (len - dead) / (1 - dead)) / (len * radius);
  return [dx * k, dy * k];
}
