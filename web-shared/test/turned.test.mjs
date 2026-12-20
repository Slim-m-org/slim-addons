import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPhone, placeFrame, touchFits, turnInsets } from '../src/turned.js';
import { guardPads } from '../src/safepads.js';

const win = (width, height, coarse) => ({ screen: { width, height }, matchMedia: () => ({ matches: coarse }) });

test('a phone either way up plays turned; a tablet, a laptop and a touch laptop do not', () => {
  assert.ok(isPhone(win(390, 844, true)));
  assert.ok(isPhone(win(844, 390, true)));
  assert.ok(!isPhone(win(820, 1180, true)));
  assert.ok(!isPhone(win(1440, 900, false)));
});

// Where a point of the frame lands on the screen, from the transform itself.
const land = (at, x, y) => {
  const shift = Number(/translateX\((\d+)px\)/.exec(at.transform)[1]);
  return [shift - y, x];
};

test('an upright page turns the frame and it covers the screen exactly', () => {
  const at = placeFrame(390, 750);
  assert.ok(at.turned && at.width === 750 && at.height === 390);
  assert.deepEqual(land(at, 0, 0), [390, 0], 'the top left of the game is the top right of the phone');
  assert.deepEqual(land(at, 750, 390), [0, 750]);
});

test('a phone already held sideways, or told to wait, is left alone', () => {
  assert.deepEqual(placeFrame(750, 390), { turned: false, width: 750, height: 390, transform: 'none' });
  assert.equal(placeFrame(390, 750, true).turned, false);
});

test('the notch at the top of the phone is on the left of a turned game', () => {
  assert.deepEqual(turnInsets({ top: 47, right: 0, bottom: 34, left: 0 }, true), { top: 0, right: 34, bottom: 0, left: 47 });
});

test('a finger reported on something else, or on nothing, does not fit', () => {
  const a = { contains: (n) => n === a };
  const b = { contains: (n) => n === b };
  const body = { contains: () => true };
  assert.ok(touchFits(a, a) && touchFits(body, a) && touchFits(a, body));
  assert.ok(!touchFits(a, b) && !touchFits(a, null));
});

test('a browser that throws for controllers is read as having none', () => {
  const nav = { getGamepads: () => { throw new Error('not allowed'); } };
  guardPads(nav);
  assert.deepEqual(nav.getGamepads(), []);
  const fine = { pads: [1], getGamepads() { return this.pads; } };
  guardPads(fine);
  assert.deepEqual(fine.getGamepads(), [1]);
});
