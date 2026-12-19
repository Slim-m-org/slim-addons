// A fleck inside half a metre of the eye is not drawn, and one further off may not grow past a size that reads as a speck from where it is.
export const NEAR_CULL = 0.5;
export const SPECK_PER_METRE = 0.34;

export function fleckScale(size: number, fade: number, dist: number): number {
  if (dist < NEAR_CULL) return 0;
  return fade * Math.min(size, Math.max(1, dist * SPECK_PER_METRE));
}
