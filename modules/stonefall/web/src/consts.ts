export const COLS = 9;
export const VISIBLE = 18;
export const HIDDEN = 4;
export const ROWS = VISIBLE + HIDDEN;
export const MAX_PLAYERS = 8;
export const COOP_MAX = 4;
export const PREVIEW = 5;

export const MAX_FRAME = 4096;
export const SEND_BUDGET_PER_SEC = 45;
export const BOARD_HZ = 8;
export const BOARD_KEEPALIVE_S = 1;

export const LOCK_DELAY = 0.5;
export const MAX_LOCK_RESETS = 15;
export const RUBBLE_DELAY = 0.45;
export const RUBBLE_CAP = 8;
export const DANGER_ROWS = 5;
// Most gravel that may wait on one player; the rest of a pile-on is dropped.
export const PENDING_CAP = 10;
export const ATTACK_BURST = 16;
export const ATTACK_RATE = 8;
export const SUDDEN_AT = 180;
export const RERUN_MIN_LEFT = 20;
export const SUDDEN_EVERY = 5;

export const COUNTDOWN = 3;
export const ROUND_END = 4;
export const MATCH_END_IDLE = 60;
export const RACE_LINES = 40;
export const TIMED_SECONDS = 120;
export const RISE_EVERY = 7;
export const RISE_MIN = 5;
export const COOP_MAX_LEVEL = 12;
export const GRACE_S = 15;
// Silence from a page: marked away after the first, knocked out after the second.
export const AWAY_QUIET = 3;
export const OUT_QUIET = 10;
// A page hidden this long counts as away: a short tab switch is free.
export const HIDDEN_AWAY = 5;
export const HEARTBEAT_S = 1;

export const MODE_VERSUS = 0;
export const MODE_COOP = 1;
export const MODE_RACE = 2;
export const MODE_TIMED = 3;
export const MODE_NAMES = ['Versus', 'Co-op', 'Race', 'Timed'];
export const MODE_BLURBS = [
  'Clear rows to send gravel at the others. Last one standing takes the round.',
  'One wide quarry for the whole team. Clear rows together, hold the line.',
  'Everyone has their own quarry. First to 40 rows wins.',
  'Two minutes on your own quarry. The highest score wins.',
];

export const BOT_EASY = 0;
export const BOT_MEDIUM = 1;
export const BOT_HARD = 2;
export const BOT_NAMES_BY_LEVEL = ['Easy', 'Medium', 'Hard'];
export const WIN_TARGETS = [2, 3, 5] as const;

export const TARGET_RANDOM = 0;
export const TARGET_ATTACKERS = 1;
export const TARGET_WEAKEST = 2;
export const TARGET_LEADER = 3;
export const TARGET_MANUAL = 4;
export const TARGET_NAMES = ['Random', 'Attackers', 'Weakest', 'Leader', 'Chosen'];

export const SEAT_COLORS = ['#e8795d', '#e5b441', '#7fc46a', '#4fb6c6', '#6f9cf0', '#a98af0', '#e079b5', '#b8bfc7'];
export const BOT_TAGS = ['Pebble', 'Flint', 'Slate', 'Cobble', 'Granite', 'Quartz', 'Shale', 'Basalt'];
