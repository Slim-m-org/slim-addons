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
export const HEAVY_MASS = 1.6;
export const ACCEL = 27;
export const DRAG = 1.75;
export const BRAKE = 1.55;
export const DASH_SPEED = 15;
export const DASH_CD = 1.5;
export const DASH_TIME = 0.3;
export const DASH_MASS = 1.7;
export const RESTITUTION = 0.92;
export const SINK_TIME = 1.1;
export const CREDIT_WINDOW = 3.5;

export const HOP_V = 11;
export const HOP_GRAVITY = 34;
export const HOP_CD = 1.25;
export const HOP_PASS = 0.45;
export const HOP_AIR_CONTROL = 0.55;
export const LAND_R = 2.7;
export const LAND_PUSH = 7;
export const POGO_V = 1.22;
export const POGO_CD = 0.3;
export const POGO_PUSH = 5.6;
export const TURBO_POWER = 1.35;
export const BUBBLE_TAKEN = 0.55;
export const BUBBLE_GIVEN = 1.1;

export const HEAVY_TIME = 6;
export const TURBO_TIME = 5;
export const BUBBLE_TIME = 5;
export const POGO_TIME = 9;
export const BUOY_TIME = 8;
export const ANCHOR_TIME = 2.2;
export const BLAST_R = 9.5;
export const BLAST_PUSH = 38;
export const KNOCK = 5.5;
export const BIG_SCALE = 1.35;
export const GALE_PUSH = 6;
export const HILL_R = 3.3;
// Seconds alone on the raft that win a round, by how many boats play: more rivals make a hold rarer.
export const HILL_GOALS = [20, 20, 20, 14, 11, 9, 8, 7, 6];
export const HILL_GOAL = 20;
export const ROUND_LIMIT = 90;
export const HILL_LIMIT = 75;
export const HILL_MOVE = 14;
export const RESPAWN_AFTER = 2;
export const PAD_R = 3.2;
export const PAD_LIFE = 20;
export const PAD_LAUNCH = 27;
export const PICKUP_R = 1.15;
export const PICKUP_EVERY = 3.8;
export const PICKUP_MAX = 4;

// Seconds after Go in which the edge holds boats in instead of sinking them; Slick gets longer.
export const START_GRACE = 2.5;
export const SLICK_GRACE = 5;
export const SLICK_DRAG = 0.62;
export const COUNTDOWN = 3;
export const ROUND_END = 3.4;
export const MATCH_END_IDLE = 60;
export const WIN_TARGETS = [3, 5, 7] as const;

export const COLORS = ['#ff5d5d', '#ffb23e', '#f4e04d', '#52d68a', '#3fc1e8', '#6f8cff', '#b277ff', '#ff7ac8'];

export const PICK_HEAVY = 0;
export const PICK_TURBO = 1;
export const PICK_PAD = 2;
export const PICK_BUBBLE = 3;
export const PICK_BLAST = 4;
export const PICK_ANCHOR = 5;
export const PICK_POGO = 6;
export const PICK_BUOY = 7;
export const PICK_COUNT = 8;
export const PICK_NAMES = ['Heavy hull', 'Turbo', 'Bounce pad', 'Bubble', 'Shockwave', 'Anchor', 'Pogo springs', 'Lifebuoy'];
// A page that sends nothing for this long counts as away; a hidden tab only sends once a second, so it gets longer.
export const AWAY_AFTER = 3;
export const HIDDEN_AWAY = 20;
export const TEAM_NAMES = ['Gold team', 'Navy team'];
export const TEAM_SHORT = ['Gold', 'Navy'];
// One colour per team for hulls, score tabs and titles, apart from every personal colour.
export const TEAM_COLORS = ['#f2b429', '#3d62d6'];

// A ram closing faster than this, passing under a hop, counts as dodged.
export const DODGE_SPEED = 7;

// The share of its forward speed a boat loses the moment its ram lands.
export const FOLLOW_ABSORB = 0.95;
// For a moment after its ram lands the rammer's engine is weak, so holding the stick forward cannot carry it out after the victim.
export const ANCHOR_REFLECT = 1.3;
export const SETTLE_TIME = 0.4;
export const SETTLE_POWER = 0.2;
export const OPENING_CALM = 5;
