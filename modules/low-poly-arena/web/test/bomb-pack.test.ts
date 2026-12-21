import test from 'node:test';
import assert from 'node:assert/strict';
import { frameToWire, parseBombFrame, parseBombSave, PH_PLANTED, saveToWire, type BombFrame, type BombSave } from '../src/bomb/pack.ts';
import { freshKit } from '../src/bomb/shop.ts';
import { parseCmd } from '../src/wire.ts';

const frame = (): BombFrame => ({
  ph: PH_PLANTED, r: 14, att: 1, sc: [7, 6], lv: 412, car: -1, drop: null, pl: [1, 2700, 0, -2700], wk: [3, 1, 42], end: null, h: [0, 5, 6, 1],
  k: [{ slot: 3, kit: { ...freshKit(2350), prim: 0, armor: 64, helmet: true, nades: 1, defuser: true } }, { slot: 7, kit: freshKit(800) }],
});

test('a frame goes over the wire and comes back the same', () => {
  const f = frame();
  assert.deepEqual(parseBombFrame(JSON.parse(JSON.stringify(frameToWire(f)))), f);
});

test('a save keeps what a new host needs', () => {
  const s: BombSave = { ...frame(), left: 23000, st: [0, 2], site: 1, by: 5 };
  assert.deepEqual(parseBombSave(JSON.parse(JSON.stringify(saveToWire(s)))), s);
});

test('a bad frame is refused', () => {
  const bad = [{ ...frameToWire(frame()), ph: 9 }, { ...frameToWire(frame()), k: 'x' }, { ...frameToWire(frame()), sc: [1] }, null, 3];
  for (const b of bad) assert.throws(() => parseBombFrame(JSON.parse(JSON.stringify(b))));
});

test('the buy command is read with its item, and nothing out of range', () => {
  assert.deepEqual(parseCmd({ t: 'c', c: 'buy', v: 5 }), { c: 'buy', v: 5 });
  assert.equal(parseCmd({ t: 'c', c: 'buy', v: 99 }), null);
});
