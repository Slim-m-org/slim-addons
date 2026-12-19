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
