export const STEP = 1 / 60;
export const MAX_PLAYERS = 8;
export const MAX_FRAME = 4096;
export const SEND_BUDGET_PER_SEC = 45;
export const SNAP_HZ = 24;
export const INPUT_HZ = 30;

export const R0 = 15;
export const R_MIN = 6.5;
export const R_END = 3.4;
export const SHRINK_DELAY = 6;
export const SHRINK_TIME = 36;
export const FINAL_TIME = 20;
export const COLLAPSE_TIME = 8;

export const BOAT_R = 1.5;
export const HEAVY_R = 1.9;
export const MASS = 1;
export const HEAVY_MASS = 2.6;
export const ACCEL = 17;
export const DRAG = 1.45;
export const DASH_SPEED = 13;
export const DASH_CD = 1.7;
export const DASH_TIME = 0.3;
export const DASH_MASS = 1.7;
export const RESTITUTION = 0.92;
export const SINK_TIME = 1.1;
export const CREDIT_WINDOW = 3.5;

export const HEAVY_TIME = 7;
export const MAGNET_TIME = 6;
export const MAGNET_RANGE = 10;
export const MAGNET_PULL = 17;
export const PAD_R = 2.1;
export const PAD_LIFE = 14;
export const PAD_LAUNCH = 18;
export const PICKUP_R = 1.15;
export const PICKUP_EVERY = 4.2;
export const PICKUP_MAX = 3;

export const COUNTDOWN = 3;
export const ROUND_END = 3.4;
export const MATCH_END_IDLE = 60;
export const WIN_TARGETS = [3, 5, 7] as const;

export const COLORS = ['#ff5d5d', '#ffb23e', '#f4e04d', '#52d68a', '#3fc1e8', '#6f8cff', '#b277ff', '#ff7ac8'];
export const COLOR_NAMES = ['Coral', 'Amber', 'Lemon', 'Mint', 'Sky', 'Indigo', 'Violet', 'Pink'];

export const PICK_HEAVY = 0;
export const PICK_MAGNET = 1;
export const PICK_PAD = 2;
export const PICK_NAMES = ['Heavy hull', 'Magnet', 'Bounce pad'];
export const SILENT_SINK = 4;
