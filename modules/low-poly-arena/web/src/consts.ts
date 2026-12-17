export const SIM_DT = 1 / 60;
export const SNAP_HZ = 20;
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
export const GROUND_ACCEL = 55;
export const AIR_ACCEL = 14;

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
export const HISTORY_MS = 450;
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
