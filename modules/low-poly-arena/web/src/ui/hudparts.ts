// The people in the match, with the person looking first and the rest in the order they came.
export const whoOrder = <T extends { me?: boolean }>(rows: T[]): T[] => [...rows.filter((r) => r.me), ...rows.filter((r) => !r.me)];

// A red glow pinned to the screen edge on the side a blow came from; a bearing of 0 is straight ahead and a positive one is to the left.
export function flashGradient(bearing: number): string {
  const x = 50 - 62 * Math.sin(bearing);
  const y = 50 - 62 * Math.cos(bearing);
  return `radial-gradient(ellipse 55% 55% at ${x.toFixed(1)}% ${y.toFixed(1)}%, rgba(255,40,30,.8), rgba(255,40,30,0) 100%)`;
}
