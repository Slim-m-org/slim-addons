import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_FRAME } from '../src/consts.ts';
import { encodeCmd, encodeEvents, encodeMeta, encodeState, FLAG_BOOST, FLAG_SPIN, ITEM_SHIFT, parseCmd, parseEvents, parseMeta, parseReport, parseState, REPORT_MASK, type MetaMsg, type StateMsg } from '../src/wire.ts';

const karts = Array.from({ length: 8 }, (_, i) => ({ slot: i, x: -123.456 + i, z: 4567.891, yaw: 3.14159, vx: -33.3, vz: 12.5, flags: FLAG_BOOST | (2 << ITEM_SHIFT), prog: 12345.6 }));
const state: StateMsg = { phase: 2, clock: 123456, karts, slicks: [{ id: 3, x: 1, z: 2 }, { id: 4, x: -50.5, z: 99 }], pods: [], boxes: 0x3ffff };

test('a state frame survives the trip and fits well inside a frame', () => {
  const text = encodeState(state);
  assert.ok(text.length < 900, String(text.length));
  const back = parseState(JSON.parse(text));
  assert.ok(back);
  assert.equal(back.karts.length, 8);
  assert.equal(back.karts[2].x, -121.46);
  assert.equal(back.karts[0].flags, FLAG_BOOST | (2 << ITEM_SHIFT));
  assert.deepEqual(back.slicks[1], { id: 4, x: -50.5, z: 99 });
  assert.equal(back.boxes, 0x3ffff);
  assert.equal(back.phase, 2);
});

test('a meta frame for a full grid fits in one frame', () => {
  const meta: MetaMsg = {
    phase: 3, track: 1, laps: 3, bots: 2, level: 1, clock: 5000, top: 46, seq: 9,
    racers: Array.from({ length: 8 }, (_, i) => ({ slot: i, id: `bot-${i}-with-a-long-peer-id`, name: 'A Rather Long Name (bot)', bot: i > 2, color: i, grid: i, lap: 2, finishMs: 91234.5, place: i + 1, best: 40000, last: 41000, present: true, member: 'k1k2k3k4k5k6' })),
    people: Array.from({ length: 8 }, (_, i) => ({ id: `abcdef${i}`, name: 'Eighteen chars name', color: i, member: 'k1k2k3k4k5k6', ver: 2 })),
    watchers: ['w1', 'w2'],
  };
  const text = encodeMeta(meta);
  assert.ok(text.length < MAX_FRAME - 300, String(text.length));
  const back = parseMeta(JSON.parse(text));
  assert.ok(back);
  assert.equal(back.racers[3].bot, true);
  assert.equal(back.racers[0].finishMs, 91235);
  assert.equal(back.people.length, 8);
  assert.deepEqual(back.watchers, ['w1', 'w2']);
});

test('what a hostile page sends is clamped or refused', () => {
  assert.equal(parseReport([1, 2, 3]), null);
  const r = parseReport([1e12, NaN, 3, 500, -500, 99999]);
  assert.ok(r);
  assert.ok(Math.abs(r.x) <= 5000 && r.z === 0 && Math.abs(r.vx) <= 120);
  assert.equal(r.flags & ~REPORT_MASK, 0);
  assert.equal(parseCmd('nope'), null);
  assert.equal(parseCmd({ c: 'boom' }), null);
  assert.deepEqual(parseCmd({ c: 'set', laps: 99, bots: -4 }), { c: 'set', laps: 9, bots: 0 });
  assert.equal(parseState({ k: 'x' }), null);
  assert.equal(parseState({ k: new Array(40).fill([]) }), null);
  assert.equal(parseMeta({ r: [], pe: 'no' }), null);
  assert.deepEqual(parseEvents({ v: 'x' }), []);
});

test('commands round trip', () => {
  const rep = parseCmd(JSON.parse(encodeCmd({ c: 'p', r: { x: 1.234, z: 2, yaw: 3, vx: 4, vz: 5, flags: FLAG_SPIN | FLAG_BOOST } })));
  assert.equal(rep?.c, 'p');
  assert.deepEqual(parseCmd(JSON.parse(encodeCmd({ c: 'u', item: 3 }))), { c: 'u', item: 3 });
  assert.deepEqual(parseCmd(JSON.parse(encodeCmd({ c: 'me', color: 5 }))), { c: 'me', color: 5 });
  assert.deepEqual(parseCmd(JSON.parse(encodeCmd({ c: 'go' }))), { c: 'go' });
});

test('events round trip', () => {
  const out = parseEvents(JSON.parse(encodeEvents([{ e: 'lap', a: [2, 3, 51234] }, { e: 'pick', a: [1, 2] }])));
  assert.deepEqual(out, [{ e: 'lap', a: [2, 3, 51234, 0, 0, 0] }, { e: 'pick', a: [1, 2, 0, 0, 0, 0] }]);
});
