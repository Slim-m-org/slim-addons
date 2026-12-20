// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { KEY, doomKey, keepsFromBrowser } from '../src/keys.js';

test('WASD and the arrows both drive the player', () => {
  assert.equal(doomKey('KeyW'), KEY.UP);
  assert.equal(doomKey('ArrowUp'), KEY.UP);
  assert.equal(doomKey('KeyA'), KEY.STRAFE_L);
  assert.equal(doomKey('KeyD'), KEY.STRAFE_R);
  assert.equal(doomKey('ArrowLeft'), KEY.LEFT);
  assert.equal(doomKey('ControlLeft'), KEY.FIRE);
  assert.equal(doomKey('Space'), KEY.USE);
  assert.equal(doomKey('ShiftLeft'), KEY.RSHIFT);
});

test('weapon numbers become their digit, and letters for the menu questions become lower case', () => {
  assert.equal(doomKey('Digit3'), '3'.charCodeAt(0));
  assert.equal(doomKey('KeyY', 'Y'), 'y'.charCodeAt(0));
  assert.equal(doomKey('KeyN', 'n'), 'n'.charCodeAt(0));
});

test('keys the game does not use go back to the browser', () => {
  assert.equal(doomKey('F5'), 0);
  assert.equal(doomKey('F12'), 0);
  assert.equal(keepsFromBrowser('F5'), false);
  assert.equal(keepsFromBrowser('Space'), true);
});
