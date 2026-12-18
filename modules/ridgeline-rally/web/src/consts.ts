export const MAX_FRAME = 4096;
export const SEND_BUDGET_PER_SEC = 45;
export const MAX_RACERS = 8;
export const SIM_DT = 1 / 60;
export const STATE_HZ = 20;
export const REPORT_HZ = 20;
export const INTERP_DELAY_MS = 130;
export const COUNTDOWN_MS = 4800;
export const GO_FLASH_MS = 900;
export const FINISH_GRACE_MS = 25000;
export const RESULTS_AUTO_MS = 25000;
export const GHOST_AFTER_MS = 2500;
export const BYE_TEXT: Record<string, string> = {
  replaced: 'Ridgeline Rally is open in another window.',
  room_full: 'This room is full. Close this page and press Play again once a spot frees up.',
  removed: 'You no longer have access to this.',
  module_off: 'This app was turned off or updated.',
  going_away: 'The server is restarting.',
  too_fast: 'Disconnected for sending too much.',
  too_slow: 'Disconnected: the connection could not keep up.',
};
export const COUNT_LEAD_MS = 1200;
export const COUNT_STEP_MS = 1200;
export const PHASE_LOBBY = 0;
export const PHASE_COUNTDOWN = 1;
export const PHASE_RACING = 2;
export const PHASE_RESULTS = 3;
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
export const COLOR_NAMES = ['Cherry', 'Tangerine', 'Lemon', 'Lime', 'Teal', 'Sky', 'Violet', 'Rose'];
export const COLORS = [0xe0443e, 0xf08a2c, 0xf2cd3a, 0x7ccf45, 0x2cbfa5, 0x3c8de8, 0x8a5ce0, 0xe86aa8];
export const LAP_CHOICES = [2, 3, 5];
export const BOT_FILL = [0, 4, 8];
