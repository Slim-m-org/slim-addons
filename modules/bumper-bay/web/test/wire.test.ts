import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_GEN } from '../src/arena.ts';
import { MAX_FRAME } from '../src/consts.ts';
import { newBoat } from '../src/sim.ts';
import { ARENA_UNKNOWN, DEFAULT_SETTINGS, PH_PLAYING, cleanName, decodeCmd, decodeInput, decodeSnap, decodeState, encodeCmd, encodeInput, encodeSnap, encodeState } from '../src/wire.ts';
import type { Snap, StateMsg } from '../src/wire.ts';

const snap = (): Snap => {
  const boats = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const b = newBoat(i, -12.3456 + i, 9.87654, 2.5);
    b.vx = -7.77777; b.vy = 3.1; b.heavy = 4.44; b.turbo = 1.2; b.bubble = 2.5; b.pogo = 3.3; b.buoy = 9.9; b.anchor = 0.7; b.item = 4; b.dashCd = 1.23; b.dashT = 0.2; b.hopCd = 0.81; b.z = 1.23; b.vz = -4.5; b.hitBy = 3; b.hitAge = 1.5;
    return b;
  });
  return {
    ep: 2, n: 1234, t: 56.789, ph: PH_PLAYING, pt: 12.34, simT: 12.34, ring: 15.43, boats,
    pickups: [{ id: 4, kind: 1, x: 3.2, y: -4.1, age: 1.1 }, { id: 5, kind: 2, x: -9.9, y: 0, age: 0 }, { id: 6, kind: 0, x: 1, y: 1, age: 3 }],
    pads: [{ id: 9, x: 5.5, y: -5.5, owner: 2, age: 4.4 }],
    hill: [3.5, -2.2], hillScore: [1.5, 0, 12.3, 0, 0, 0, 0, 0], hillGoal: 14,
    events: [[1, 120, -40, 77, 0, 1, 0, 80, -60], [3, 2, 110, 10, 4], [2, 3, 5, 5], [4, 1, 1, 10, 10]],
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
  const b = d.boats[0];
  assert.deepEqual([b.turbo, b.bubble, b.pogo, b.buoy, b.anchor, b.item], [1.2, 2.5, 3.3, 9.9, 0.7, 4]);
  assert.deepEqual([b.hopCd, b.z, b.vz], [0.81, 1.23, -4.5]);
  assert.deepEqual(d.hill, [3.5, -2.2]);
  assert.deepEqual(d.hillScore, s.hillScore);
  assert.equal(d.hillGoal, 14);
});

test('no hill on the wire decodes to no hill', () => {
  const d = decodeSnap(JSON.parse(encodeSnap({ ...snap(), hill: null })))!;
  assert.equal(d.hill, null);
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
  assert.equal(decodeSnap({ ...good, b: [[99, ...new Array(21).fill(0)]] }), null);
  assert.equal(decodeSnap({ ...good, t: 'now' }), null);
  assert.equal(decodeSnap({ ...good, e: new Array(100).fill([1]) }), null);
  assert.equal(decodeSnap(null), null);
  assert.equal(decodeSnap('s'), null);
  assert.equal(decodeSnap({ ...good, k: [[1, 2, 3, 4, NaN]] }), null);
});

const state = (): StateMsg => ({
  ep: 1, ph: 0, rd: 2, rw: 3, win: -1, ar: 3, md: 2, settings: { ...DEFAULT_SETTINGS },
  members: [
    { id: 'a1', slot: 0, name: 'Ada', bot: false, wins: 2, ko: 5, falls: 1, late: false, team: -1, key: '' },
    { id: 'bot:1', slot: 1, name: 'Bolt', bot: true, wins: 0, ko: 0, falls: 3, late: true, team: 1, key: '' },
  ],
  wait: 'Sam', rr: 2, bk: [-1, 0, -1, -1, -1, -1, -1, 3], rdy: [1, 2],
  away: [{ id: 'old', slot: 2, name: 'Cy', bot: false, wins: 1, ko: 0, falls: 0, late: false, team: 0, key: 'k9a8b7c6d5e4' }],
});

test('the roster and settings round trip', () => {
  const d = decodeState(JSON.parse(encodeState(state())))!;
  assert.deepEqual(d, state());
});

test('a backed boat, a call count and a rematch ask round trip, and bad ones are dropped', () => {
  const st = state();
  st.members[0].calls = 4;
  const d = decodeState(JSON.parse(encodeState(st)))!;
  assert.equal(d.members[0].calls, 4);
  assert.deepEqual(d.bk, st.bk);
  const raw = JSON.parse(encodeState(st));
  const bad = decodeState({ ...raw, bk: [9, 'x', 1.5, null], rdy: [1, 1, 99, 'a'], rr: 77 })!;
  assert.deepEqual([bad.bk.every((v) => v === -1), bad.rdy, bad.rr], [true, [1], 4]);
  assert.deepEqual(decodeCmd({ c: 'back', s: 3 }), { c: 'back', s: 3 });
  assert.equal(decodeCmd({ c: 'back', s: 8 }), null);
  assert.deepEqual(decodeCmd({ c: 'ready', on: false }), { c: 'ready', on: false });
});

test('an arena or twist outside the list is clamped, not trusted', () => {
  const raw = JSON.parse(encodeState(state()));
  delete raw.nw;
  const d = decodeState({ ...raw, ar: 99, md: -4, cfg: [1, 4, 5, 99, 9, 99] })!;
  assert.deepEqual([d.ar, d.md, d.settings.arena, d.settings.mode, d.settings.mod], [ARENA_UNKNOWN, 0, 5, 2, 6]);
});

test('a roster that is too long or malformed is refused', () => {
  const good = JSON.parse(encodeState(state()));
  assert.equal(decodeState({ ...good, mem: new Array(9).fill(good.mem[0]) }), null);
  assert.equal(decodeState({ ...good, mem: [['a', 9, 'x', 0, 0, 0, 0, 0, -1]] }), null);
  assert.equal(decodeState({ ...good, cfg: [1] }), null);
  assert.equal(decodeState({ ...good, mem: [[1, 0, 'x', 0, 0, 0, 0, 0, -1]] }), null);
});

test('input is rounded, clamped and counted', () => {
  const o = JSON.parse(encodeInput({ x: 0.5, y: -1, d: 3, u: 1, h: 4 }));
  assert.deepEqual(decodeInput(o), { x: 0.5, y: -1, d: 3, u: 1, h: 4, ca: ARENA_GEN });
  assert.deepEqual(decodeInput({ ...o, x: 9999 }), { x: 1, y: -1, d: 3, u: 1, h: 4, ca: ARENA_GEN });
  assert.equal(decodeInput({ x: 0, y: 0, d: 1, u: 1 })!.h, 0);
  assert.equal(decodeInput({ x: 'a', y: 0, d: 0, u: 0 }), null);
});

test('commands are validated field by field', () => {
  assert.deepEqual(decodeCmd(JSON.parse(encodeCmd({ c: 'start' }))), { c: 'start' });
  assert.deepEqual(decodeCmd({ c: 'set', bots: 2, fill: 6, target: 7 }), { c: 'set', bots: 2, fill: 6, target: 7 });
  assert.deepEqual(decodeCmd({ c: 'set', bots: 9, fill: 1, target: 4 }), { c: 'set' });
  assert.deepEqual(decodeCmd({ c: 'set', arena: 4, mode: 2, mod: 6 }), { c: 'set', arena: 4, mode: 2, mod: 6 });
  assert.deepEqual(decodeCmd({ c: 'set', arena: 9, mode: 3, mod: 7 }), { c: 'set' });
  assert.equal(decodeCmd({ c: 'format' }), null);
  assert.equal(decodeCmd({}), null);
});

test('names are trimmed, stripped of control characters and capped', () => {
  assert.equal(cleanName('  Ada\u0007 '), 'Ada');
  assert.equal(cleanName(''), 'Player');
  assert.equal(cleanName(42), 'Player');
  assert.equal(cleanName('x'.repeat(100)).length, 24);
});

test('a state with a phase, winner or rule setting the game does not have is refused', () => {
  const good = JSON.parse(encodeState(state()));
  const cfg = good.cfg as number[];
  assert.equal(decodeState({ ...good, ph: 9 }), null);
  assert.equal(decodeState({ ...good, ph: 1.5 }), null);
  assert.equal(decodeState({ ...good, rw: 40 }), null);
  assert.equal(decodeState({ ...good, win: -7 }), null);
  assert.equal(decodeState({ ...good, rw: 102 }), null);
  assert.equal(decodeState({ ...good, cfg: [5, ...cfg.slice(1)] }), null);
  assert.equal(decodeState({ ...good, cfg: [cfg[0], 99, ...cfg.slice(2)] }), null);
  assert.equal(decodeState({ ...good, cfg: [cfg[0], cfg[1], 4, ...cfg.slice(3)] }), null);
  assert.ok(decodeState({ ...good, rw: 101, win: -1 }) !== null);
});
