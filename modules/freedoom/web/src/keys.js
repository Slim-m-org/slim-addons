// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Browser keys to the engine's key codes (doomkeys.h).

export const KEY = {
  RIGHT: 0xae, LEFT: 0xac, UP: 0xad, DOWN: 0xaf, STRAFE_L: 0xa0, STRAFE_R: 0xa1, USE: 0xa2, FIRE: 0xa3,
  ESCAPE: 27, ENTER: 13, TAB: 9, BACKSPACE: 0x7f, RSHIFT: 0x80 + 0x36, RALT: 0x80 + 0x38,
  F2: 0x80 + 0x3c, F3: 0x80 + 0x3d, F4: 0x80 + 0x3e, F6: 0x80 + 0x40, F7: 0x80 + 0x41, F8: 0x80 + 0x42, F9: 0x80 + 0x43, F11: 0x80 + 0x57,
  MINUS: 0x2d, EQUALS: 0x3d,
};

const BY_CODE = {
  KeyW: KEY.UP, ArrowUp: KEY.UP, KeyS: KEY.DOWN, ArrowDown: KEY.DOWN, ArrowLeft: KEY.LEFT, ArrowRight: KEY.RIGHT,
  KeyQ: KEY.LEFT, KeyA: KEY.STRAFE_L, KeyD: KEY.STRAFE_R, Space: KEY.USE, KeyE: KEY.USE,
  ControlLeft: KEY.FIRE, ControlRight: KEY.FIRE, ShiftLeft: KEY.RSHIFT, ShiftRight: KEY.RSHIFT,
  AltLeft: KEY.RALT, AltRight: KEY.RALT, Enter: KEY.ENTER, NumpadEnter: KEY.ENTER, Tab: KEY.TAB, Backspace: KEY.BACKSPACE,
  Minus: KEY.MINUS, Equal: KEY.EQUALS, F2: KEY.F2, F3: KEY.F3, F4: KEY.F4, F6: KEY.F6, F7: KEY.F7, F8: KEY.F8, F9: KEY.F9, F11: KEY.F11,
};

/** The engine code for a key press, or 0 when the game has no use for it. */
export function doomKey(code, key = '') {
  if (BY_CODE[code]) return BY_CODE[code];
  if (/^Digit[1-9]$/.test(code)) return code.charCodeAt(5);
  if (/^Key[A-Z]$/.test(code) && key.length === 1) return key.toLowerCase().charCodeAt(0);
  return 0;
}

/** Keys the page keeps from the browser while a game is on screen, so they do not scroll, tab away or print. */
export const keepsFromBrowser = (code) => Boolean(BY_CODE[code]) || /^Digit[1-9]$/.test(code) || /^Key[A-Z]$/.test(code);
