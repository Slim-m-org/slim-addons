export const SIM_DT = 1 / 60;
// Your own body moves in finer steps than the rest, so a key press shows within a few milliseconds.
export const MOVE_STEPS = 4;
export const STATE_HZ = 20;
export const MAX_SLOTS = 48;
export const MAX_HUMANS = 12;
export const BOT_FILL_TOTAL = 6;
export const STRESS_BOTS = 24;
export const DUEL_SEATS = 2;
// Who the host adds: nobody, opponents only while one person plays, or enough to fill the room.
export const BOTS_OFF = 0;
export const BOTS_ALONE = 1;
export const BOTS_FILL = 2;
export const MAP_COOLDOWN_MS = 1500;
export const MAX_FRAME = 4096;
export const FRAME_BUDGET = 3400;
export const SEND_BUDGET_PER_SEC = 45;

export const PLAYER_R = 0.36;
// The host forgives a body this much inside a wall, since positions arrive rounded to a centimetre.
export const WIRE_SLACK = 0.03;
export const STAND_H = 1.8;
export const CROUCH_H = 1.2;
export const EYE_STAND = 1.62;
export const EYE_CROUCH = 1.1;
export const STEP_H = 0.55;
export const GRAVITY = 24;
export const JUMP_V = 7.4;
export const WALK = 5.6;
export const SPRINT = 8.2;
export const CROUCH_SPEED = 2.8;
export const GROUND_ACCEL = 100;
export const GROUND_BRAKE = 85;
// Sprint takes this long to build to full speed, and this long to fall away once let go.
export const SPRINT_BUILD = 0.55;
export const SPRINT_FALL = 0.3;
// Speed above what the keys ask for, from a slide or a jump, fades this slowly on the ground.
export const OVERSPEED_DECAY = 5;
// In the air: pushing along the way you travel, across it, and against it.
export const AIR_ALONG = 9;
export const AIR_ACROSS = 34;
export const AIR_AGAINST = 13;
// A jump still counts this long after walking off an edge, and this long before touching down.
export const COYOTE = 0.1;
export const JUMP_BUFFER = 0.12;
// Crouching at a sprint becomes a slide.
export const SLIDE_FROM = 6.4;
export const SLIDE_SPEED = 10.6;
export const SLIDE_DRAG = 5.2;
// How much of gravity along the slope a slide takes on, up or down.
export const SLIDE_SLOPE = 0.65;
export const SLIDE_END = 3.6;
export const SLIDE_WAIT = 0.12;
// A slide can be cut short and started again at once, but the push off only comes back in full after this long, so spamming it gains little over running.
export const SLIDE_FRESH = 1.1;
// A crouch press counts toward a slide this long, so one pressed just before the speed is there still takes.
export const SLIDE_BUFFER = 0.15;
// A slide begun this soon after landing from a fast jump chains: it starts faster, up to the cap.
export const CHAIN_WINDOW = 0.32;
export const CHAIN_GAIN = 2.2;
export const MAX_SPEED = 13.4;
// A body blocked by an edge this far inside its width slips past it instead of stopping.
export const SLIP = 0.5;
// Ledges up to this far above the feet are climbed in the air.
export const MANTLE_REACH = 1.3;
export const MANTLE_SPEED = 5.6;

export const MAX_HP = 100;
export const RESPAWN_MS = 3000;
export const PROTECT_MS = 2500;
export const MATCH_MS = 300000;
export const SCORE_LIMIT = 25;
export const ROUND_MAX = 99999;
export const COUNT_MAX = 9999;
export const INTERMISSION_MS = 12000;
export const INTERP_DELAY_MS = 100;
export const EXTRAPOLATE_MS = 250;
export const HISTORY_MS = 600;
// The oldest moment a shot may claim: enough for a ping of about 350 ms.
export const REWIND_MS = 500;
export const PICKUP_RESPAWN_MS = 20000;
export const PICKUP_RADIUS = 1.1;

export const BOT_NAMES = [
  'Bolt', 'Pixel', 'Vex', 'Nova', 'Rook', 'Dash', 'Moth', 'Ember', 'Flint', 'Quill', 'Zinc', 'Onyx',
  'Tango', 'Sprig', 'Cobalt', 'Wren', 'Rivet', 'Juno', 'Haze', 'Kite', 'Lumen', 'Pebble', 'Sable', 'Tundra',
  'Orbit', 'Mica', 'Fable', 'Gizmo', 'Ripple', 'Sprocket', 'Talon', 'Umber',
];

export const BYE_TEXT: Record<string, string> = {
  bad_ticket: 'This session link is no longer valid. Close the game and press Play again.',
  room_full: 'The arena is full. Try again when somebody leaves.',
  too_fast: 'The connection was closed because the game sent too fast.',
  too_slow: 'Your connection could not keep up with the arena.',
  removed: 'You no longer have access to this channel or game.',
  module_off: 'This game has been turned off in this space.',
  replaced: 'You opened the game somewhere else, so this copy was closed.',
  going_away: 'The server is restarting. Try again in a minute.',
};
// The most one event says about a hit; more only means it was plenty.
export const MAX_DMG = 500;
