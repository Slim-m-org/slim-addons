import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FRAME } from '../src/consts.ts';
import { newBoat } from '../src/sim.ts';
import { DEFAULT_SETTINGS, PH_PLAYING, cleanName, decodeCmd, decodeInput, decodeSnap, decodeState, encodeCmd, encodeInput, encodeSnap, encodeState } from '../src/wire.ts';
import type { Snap, StateMsg } from '../src/wire.ts';

const snap = (): Snap => {
  const boats = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const b = newBoat(i, -12.3456 + i, 9.87654, 2.5);
    b.vx = -7.77777; b.vy = 3.1; b.heavy = 4.44; b.magnet = 1.2; b.item = 1; b.dashCd = 1.23; b.dashT = 0.2; b.hitBy = 3; b.hitAge = 1.5;
    return b;
  });
  return {
    ep: 2, n: 1234, t: 56.789, ph: PH_PLAYING, pt: 12.34, simT: 12.34, ring: 15.43, boats,
    pickups: [{ id: 4, kind: 1, x: 3.2, y: -4.1, age: 1.1 }, { id: 5, kind: 2, x: -9.9, y: 0, age: 0 }, { id: 6, kind: 0, x: 1, y: 1, age: 3 }],
    pads: [{ id: 9, x: 5.5, y: -5.5, owner: 2, age: 4.4 }],
    events: [[1, 120, -40, 77, 0, 1], [3, 2, 110, 10, 4], [2, 3, 5, 5], [4, 1, 1, 10, 10]],
  };
};

test('a snapshot survives the wire to the precision the game needs', () => {
  const s = snap();
  const d = decodeSnap(JSON.parse(encodeSnap(s)))!;
  assert.equal(d.boats.length, 8);
  assert.ok(Math.abs(d.boats[0].x - s.boats[0].x) < 0.006);
  assert.ok(Math.abs(d.boats[0].vx - s.boats[0].vx) < 0.006);
  assert.ok(Math.abs(d.t - s.t) < 0.001);
  assert.equal(d.boats[3].hitBy, 3);
  assert.equal(d.boats[2].alive, true);
  assert.equal(d.pickups.length, 3);
  assert.deepEqual(d.events, s.events);
  assert.equal(d.pads[0].owner, 2);
});

test('a full eight boat snapshot fits well inside one frame', () => {
  const text = encodeSnap(snap());
  assert.ok(text.length < MAX_FRAME * 0.6, `${text.length} bytes`);
  const wrapped = JSON.stringify({ t: 'send', to: 'all', d: text });
  assert.ok(wrapped.length < MAX_FRAME - 64);
});

test('a snapshot with a wrong shape is refused', () => {
  const good = JSON.parse(encodeSnap(snap()));
  assert.equal(decodeSnap({ ...good, m: 'x' }), null);
  assert.equal(decodeSnap({ ...good, b: [[1, 2]] }), null);
  assert.equal(decodeSnap({ ...good, b: [[99, ...new Array(14).fill(0)]] }), null);
  assert.equal(decodeSnap({ ...good, t: 'now' }), null);
  assert.equal(decodeSnap({ ...good, e: new Array(100).fill([1]) }), null);
  assert.equal(decodeSnap(null), null);
  assert.equal(decodeSnap('s'), null);
  assert.equal(decodeSnap({ ...good, k: [[1, 2, 3, 4, NaN]] }), null);
});

const state = (): StateMsg => ({
  ep: 1, ph: 0, rd: 2, rw: 3, win: -1, settings: { ...DEFAULT_SETTINGS },
  members: [
    { id: 'a1', slot: 0, name: 'Ada', bot: false, wins: 2, ko: 5, falls: 1, late: false },
    { id: 'bot:1', slot: 1, name: 'Bolt', bot: true, wins: 0, ko: 0, falls: 3, late: true },
  ],
});

test('the roster and settings round trip', () => {
  const d = decodeState(JSON.parse(encodeState(state())))!;
  assert.deepEqual(d, state());
});

test('a roster that is too long or malformed is refused', () => {
  const good = JSON.parse(encodeState(state()));
  assert.equal(decodeState({ ...good, mem: new Array(9).fill(good.mem[0]) }), null);
  assert.equal(decodeState({ ...good, mem: [['a', 9, 'x', 0, 0, 0, 0, 0]] }), null);
  assert.equal(decodeState({ ...good, cfg: [1] }), null);
  assert.equal(decodeState({ ...good, mem: [[1, 0, 'x', 0, 0, 0, 0, 0]] }), null);
});

test('input is rounded, clamped and counted', () => {
  const o = JSON.parse(encodeInput({ x: 0.5, y: -1, d: 3, u: 1 }));
  assert.deepEqual(decodeInput(o), { x: 0.5, y: -1, d: 3, u: 1 });
  assert.deepEqual(decodeInput({ ...o, x: 9999 }), { x: 1, y: -1, d: 3, u: 1 });
  assert.equal(decodeInput({ x: 'a', y: 0, d: 0, u: 0 }), null);
});

test('commands are validated field by field', () => {
  assert.deepEqual(decodeCmd(JSON.parse(encodeCmd({ c: 'start' }))), { c: 'start' });
  assert.deepEqual(decodeCmd({ c: 'set', bots: 2, fill: 6, target: 7 }), { c: 'set', bots: 2, fill: 6, target: 7 });
  assert.deepEqual(decodeCmd({ c: 'set', bots: 9, fill: 1, target: 4 }), { c: 'set' });
  assert.equal(decodeCmd({ c: 'format' }), null);
  assert.equal(decodeCmd({}), null);
});

test('names are trimmed, stripped of control characters and capped', () => {
  assert.equal(cleanName('  Ada\u0007 '), 'Ada');
  assert.equal(cleanName(''), 'Player');
  assert.equal(cleanName(42), 'Player');
  assert.equal(cleanName('x'.repeat(100)).length, 24);
});
