export const MAX_FRAME = 4096;
export const SEND_BUDGET_PER_SEC = 45;
export const MAX_PLAYERS = 12;
export const MIN_PLAYERS = 2;

// The drawing surface is a fixed grid of whole numbers, whatever size the screen draws it at.
export const CANVAS_W = 800;
export const CANVAS_H = 600;

// What the sheet may hold at once; ink in use comes back when a drawing is undone, erased or cleared.
export const INK_LEVELS = { tight: 14000, normal: 30000, unlimited: Infinity } as const;
export type InkLevel = keyof typeof INK_LEVELS;
export const INK_CHOICES = ['tight', 'normal', 'unlimited'] as const;
// Brush sizes in canvas units, and the ink spent per unit of line length for each.
export const BRUSH_WIDTHS = [3, 6, 11, 18, 30] as const;
export const BRUSH_COST = [1, 1.25, 1.6, 2.1, 2.9] as const;
export const DEFAULT_WIDTH = 1;
export const FILL_COST = 150;
export const SOLID_AREA_COST = 1 / 60;
// 0 pen, 1 line, 2 rectangle, 3 ellipse, 4 bucket fill, 5 solid rectangle, 6 solid ellipse.
export const KIND_COUNT = 7;
export const PALETTE = [
  0x1b1d2e, 0x6b7280, 0xb8bcc8, 0xffffff, 0xe5484d, 0xf08c2e, 0xf5c542, 0xa8d43f,
  0x46b36b, 0x1f8a70, 0x2fb5c9, 0x3e63dd, 0x1d3a8a, 0x8e4ec6, 0xe0679e, 0xf4b6c2,
  0x8a5a3c, 0xd9a877,
] as const;
export const PAPER = 0xfbf6e6;
export const MAX_STROKES = 800;
export const MAX_ERASE_IDS = 40;
export const HISTORY_KEEP = 200;
export const MAX_POINTS_PER_CHUNK = 120;

export const CHOOSE_MS = 15000;
export const CHOOSE_QUICK_MS = 4000;
export const REVEAL_MS = 6500;
export const RESULTS_MS = 45000;
// Someone looking at the gallery keeps the room from going back to the lobby for this long.
export const HOLD_MS = 60000;
export const ALL_GUESSED_GRACE_MS = 2500;
export const HINT_COST = 40;
export const MAX_HINTS = 2;
export const WORD_CHOICES = 3;
export const MAX_CHAT = 120;
export const CHAT_KEEP = 80;

export const ROUND_CHOICES = [1, 2, 3, 4, 5] as const;
export const TIME_CHOICES = [45, 60, 90, 120] as const;
export const DEFAULT_SETTINGS = { rounds: 3, drawSec: 60, hints: true, words: 'all' as 'all' | 'easy', ink: 'normal' as InkLevel, theme: 'any' as string, custom: 0 };
