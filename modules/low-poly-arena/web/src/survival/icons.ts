import { UPGRADES } from './layout.ts';

// One drawn icon per bench perk, in the same line style and each in its own colour.
const SHAPES = [
  '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
  '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
  '<path d="M8 4h8M9 4v4l-4 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-4-9V4"/><path d="M8 14h8"/>',
  '<path d="M7 12V6a1 1 0 0 1 2 0v5M9 11V4a1 1 0 0 1 2 0v7M11 11V5a1 1 0 0 1 2 0v6M13 11V7a1 1 0 0 1 2 0v8c0 4-2 6-5 6s-5-2-5-5v-3a1 1 0 0 1 2 0"/>',
  '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.500-7 10-7 10z"/>',
];
export const PERK_COLORS = ['#ff8a4a', '#58d3ff', '#ffd36a', '#7dff9a', '#ff6a7a'];

// The icon as markup with its name for a screen reader and a tooltip; `i` is the index in UPGRADES.
export function perkIcon(i: number, size = 18): string {
  const name = UPGRADES[i]?.name ?? '';
  return `<svg class="perk" role="img" aria-label="${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${PERK_COLORS[i] ?? '#fff'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><title>${name}</title>${SHAPES[i] ?? ''}</svg>`;
}

// The perks a player holds, in order: the benched ones by bit, and Last Stand while a life is left.
export function heldPerks(upg: number, lives: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 4; i++) if ((upg & (1 << i)) !== 0) out.push(i);
  if (lives > 0) out.push(4);
  return out;
}
