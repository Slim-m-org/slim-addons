export const STEP = 1 / 30;
export const MAX_FRAME = 4096;
export const SEND_BUDGET_PER_SEC = 45;
export const SNAP_HZ = 10;
export const COLS = 14;
export const ROWS = 9;
export const MAX_SEATS = 4;
export const MAX_TOWERS = 22;
export const SELL_RATE = 0.7;
export const FIRST_BUILD = 25;
export const NEXT_BUILD = 12;
export const WAVES = 25;
export const MAX_ENEMIES = 150;
// At most this many enemies on the road at once; the rest of a wave waits its turn.
export const ROAD_CAP = 70;
export const SPEEDS = [1, 2, 3] as const;
export const RESULT_IDLE = 90;

export const COLORS = ['#e07a5f', '#58b4d8', '#8fbf6a', '#d9a441'];
export const BOT_NAMES = ['Pixel', 'Nova', 'Byte'];

// A combo is a bonus hit of this share of max health; the numbers are an object so a balance run can switch it off.
export const COMBO = { share: 0.02, boss: 0.004, window: 1.2, cooldown: 3 };
