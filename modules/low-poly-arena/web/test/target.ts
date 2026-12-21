// Somebody standing, as the hit box draws them, in metres from the ground: the head, the chest and the legs.
const HEAD = { y: 1.62, r: 0.155 };
export const CHEST = { x: 0.23, y0: 0.86, y1: 1.47 };
const LEGS = { x: 0.19, y0: 0, y1: 0.86 };
export const AIM = { body: 1.2, head: HEAD.y };
export type Part = 'head' | 'body' | 'limb';

export function partAt(x: number, y: number): Part | null {
  if (Math.hypot(x, y - HEAD.y) <= HEAD.r) return 'head';
  if (Math.abs(x) <= CHEST.x && y >= CHEST.y0 && y <= CHEST.y1) return 'body';
  if (Math.abs(x) <= LEGS.x && y >= LEGS.y0 && y < LEGS.y1) return 'limb';
  return null;
}

// What the target wears in the 5v5 mode, as the shop sells it.
export type Wear = 'none' | 'armour' | 'helmet';
