export const MAX_FRAME = 4096;
export const SEND_BUDGET_PER_SEC = 45;
export const MAX_PLAYERS = 12;
export const MIN_PLAYERS = 2;

// The drawing surface is a fixed grid of whole numbers, whatever size the screen draws it at.
export const CANVAS_W = 800;
export const CANVAS_H = 600;

export const INK_MAX = 8000;
export const UNDO_REFUND = 0.5;
// Ink spent per unit of line length, for the thin, medium and thick brush.
export const BRUSH_WIDTHS = [3, 7, 14] as const;
export const BRUSH_COST = [1, 1.5, 2.4] as const;
export const COLORS = ['#1b1d2e', '#e5484d', '#f08c2e', '#f5c542', '#46b36b', '#2fb5c9', '#3e63dd', '#8e4ec6', '#e0679e', '#8a5a3c', '#9aa0b4', '#fbf6e6'] as const;
export const MAX_STROKES = 400;
export const MAX_POINTS_PER_CHUNK = 120;

export const CHOOSE_MS = 15000;
export const CHOOSE_QUICK_MS = 4000;
export const REVEAL_MS = 6500;
export const RESULTS_MS = 45000;
export const ALL_GUESSED_GRACE_MS = 2500;
export const GUESS_BASE = 400;
export const HINT_COST = 60;
export const MAX_HINTS = 2;
export const WORD_CHOICES = 3;
export const MAX_CHAT = 120;
export const CHAT_KEEP = 80;

export const ROUND_CHOICES = [1, 2, 3, 4, 5] as const;
export const TIME_CHOICES = [45, 60, 90, 120] as const;
export const DEFAULT_SETTINGS = { rounds: 3, drawSec: 60, hints: true, words: 'all' as 'all' | 'easy' };
