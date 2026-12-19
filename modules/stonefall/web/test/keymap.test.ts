import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIONS, DEFAULT_KEYS } from '../src/input.ts';
import type { Keymap } from '../src/input.ts';
import { rebindKey } from '../src/keymap.ts';

const fresh = (): Keymap => JSON.parse(JSON.stringify(DEFAULT_KEYS));
const allBound = (k: Keymap): boolean => ACTIONS.every((a) => k[a].length > 0);

test('a free key just goes on the slot', () => {
  const r = rebindKey(fresh(), 'left', 0, 'KeyJ');
  assert.deepEqual(r.keys.left, ['KeyJ', 'KeyA']);
  assert.equal(r.note, '');
});

test('a key another action holds is swapped, and neither action loses its key', () => {
  const r = rebindKey(fresh(), 'left', 0, 'ArrowRight');
  assert.ok(r.keys.left.includes('ArrowRight'));
  assert.ok(!r.keys.right.includes('ArrowRight'));
  assert.ok(r.keys.right.includes('ArrowLeft'), 'Move right gets the key Move left gave up');
  assert.ok(allBound(r.keys));
  assert.match(r.note, /Move right/);
});

test('taking the only key of another action with nothing to give back is refused', () => {
  const keys = fresh();
  keys.hard = ['Space'];
  keys.left = ['KeyA'];
  const r = rebindKey(keys, 'left', 1, 'Space');
  assert.equal(r.keys, keys, 'nothing changed');
  assert.match(r.note, /Hard drop needs that key/);
});

test('Escape and odd keys are refused', () => {
  const keys = fresh();
  assert.equal(rebindKey(keys, 'left', 0, 'Escape').keys, keys);
  assert.equal(rebindKey(keys, 'left', 0, 'Key with space!').keys, keys);
});

test('a key held by two actions leaves both of them bound', () => {
  const keys = fresh();
  keys.soft = ['KeyX'];
  keys.cw = ['KeyX'];
  const r = rebindKey(keys, 'hold', 0, 'KeyX');
  assert.ok(allBound(r.keys));
  assert.ok(r.keys.hold.includes('KeyX'));
});

test('no sequence of rebinds can leave an action without a key', () => {
  let keys = fresh();
  let seed = 7;
  const next = (n: number): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const codes = ['KeyA', 'KeyD', 'KeyS', 'Space', 'KeyX', 'KeyZ', 'KeyQ', 'KeyC', 'Tab', 'ArrowLeft', 'ArrowUp', 'Escape'];
  for (let i = 0; i < 400; i++) {
    keys = rebindKey(keys, ACTIONS[next(ACTIONS.length)], next(2), codes[next(codes.length)]).keys;
    assert.ok(allBound(keys), `step ${i}`);
    assert.ok(ACTIONS.every((a) => keys[a].length <= 3 && new Set(keys[a]).size === keys[a].length));
  }
});
