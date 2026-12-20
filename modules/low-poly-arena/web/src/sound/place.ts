export type Spot = [number, number, number];

// 20000 Hz in front of the listener, falling to a muffled 1800 Hz straight behind.
export function behindOpen(at: Spot, ear: Spot, fwd: Spot): number {
  const dx = at[0] - ear[0];
  const dy = at[1] - ear[1];
  const dz = at[2] - ear[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1.5) return 20000;
  const cos = (dx * fwd[0] + dy * fwd[1] + dz * fwd[2]) / len;
  return cos > 0 ? 20000 : 20000 * Math.pow(1800 / 20000, Math.min(1, -cos));
}
