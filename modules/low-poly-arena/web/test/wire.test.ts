import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../src/combat.ts';
import { GRENADE_KILL } from '../src/grenades.ts';
import { eventToWire } from '../src/host.ts';
import { cleanName } from '../src/util.ts';
import { parseCmd, parseRoster, parseShot, parseState, parseWorld } from '../src/wire.ts';

const state = () => ({ t: 's', n: 5, p: [100, 0, -200, 1500, -300], f: 5, w: 1, rc: 3, sh: [[1, 0, 100, 162, -200, 1500, -300, 123456, 0]] });
const ent = [3, 100, 0, 200, 1000, 0, 5, 80, 0, 4, 2, 1, 314];
const world = () => ({ t: 'w', k: 7, T: 1000, part: 0, parts: 1, e: [ent], ev: [[1, 0, 3, 0, 1], [2, 1, 3, 14, 0], [3, 3, 1, 14, 100, 100], [4, 2, 3], [5, 1, 2]], sh: [[3, 0, 1, 2, 3, 4, 5, 6]], pk: 1023, m: [0, 250000, 2] });
const roster = () => ({ t: 'r', k: 1, s: [[0, 0, 'peer1'], [1, 1, 'Bolt']], m: [0, 1000, 1], pt: [0, 5000], x: 0, o: [1, 2, 0] });

test('well formed messages parse', () => {
  assert.ok(parseState(state()));
  assert.ok(parseWorld(world()));
  assert.ok(parseRoster(roster()));
  assert.deepEqual(parseCmd({ t: 'c', c: 'stress', v: 1 }), { c: 'stress', v: 1 });
});

test('a state with the wrong type, size or range is refused', () => {
  const bad: unknown[] = [
    null, 5, 'x', [], {}, { ...state(), t: 'w' }, { ...state(), n: -1 }, { ...state(), n: 'a' }, { ...state(), p: [1, 2, 3] },
    { ...state(), p: [1e9, 0, 0, 0, 0] }, { ...state(), p: [NaN, 0, 0, 0, 0] }, { ...state(), p: [Infinity, 0, 0, 0, 0] },
    { ...state(), w: WEAPONS.length }, { ...state(), f: 999 }, { ...state(), rc: 256 }, { ...state(), sh: new Array(500).fill([1, 0, 0, 0, 0, 0, 0, 0, 0]) },
    { ...state(), sh: [[1, 0, 0]] }, { ...state(), sh: 'x' }, { ...state(), p: ['1', '2', '3', '4', '5'] },
  ];
  for (const b of bad) assert.equal(parseState(b), null, JSON.stringify(b)?.slice(0, 80));
});

test('a shot with an impossible origin or weapon is refused', () => {
  assert.throws(() => parseShot([1, WEAPONS.length, 0, 0, 0, 0, 0, 0, 0]));
  assert.throws(() => parseShot([1, 0, 99999, 0, 0, 0, 0, 0, 0]));
  assert.throws(() => parseShot([1, 0, 0, 0, 0, 0, 999999, 0, 0]));
});

test('a world snapshot with bad entities, events or sizes is refused', () => {
  const w = world();
  const bad: unknown[] = [
    { ...w, e: new Array(100).fill(ent) }, { ...w, e: [[...ent.slice(0, 11)]] }, { ...w, e: [[99, ...ent.slice(1)]] },
    { ...w, e: [[...ent.slice(0, 7), 500, ...ent.slice(8)]] }, { ...w, ev: [[9, 1]] }, { ...w, ev: new Array(100).fill([4, 1, 1]) },
    { ...w, sh: new Array(100).fill([3, 0, 1, 2, 3, 4, 5, 6]) }, { ...w, m: [2, 0, 0] }, { ...w, m: [0, -5, 1] }, { ...w, part: 3, parts: 2 },
    { ...w, k: 1.5e12 }, { ...w, t: 'x' }, { ...w, pk: 'all' },
  ];
  for (const b of bad) assert.equal(parseWorld(b), null, JSON.stringify(b)?.slice(0, 80));
});

test('a roster with duplicate slots, long names or a wrong shape is refused', () => {
  const r = roster();
  assert.equal(parseRoster({ ...r, s: [[0, 0, 'a'], [0, 1, 'b']] }), null);
  assert.equal(parseRoster({ ...r, s: [[0, 0, 'x'.repeat(200)]] }), null);
  assert.equal(parseRoster({ ...r, s: [[0, 0]] }), null);
  assert.equal(parseRoster({ ...r, s: [[0, 0, 5]] }), null);
  assert.equal(parseRoster({ ...r, pt: new Array(500).fill(0) }), null);
  assert.equal(parseRoster({ ...r, x: 3 }), null);
});

test('unknown commands are refused and extra fields are ignored', () => {
  assert.equal(parseCmd({ t: 'c', c: 'kick', v: 1 }), null);
  assert.equal(parseCmd({ t: 'c', c: 'stress', v: 9 }), null);
  const s = parseState({ ...state(), evil: { __proto__: { polluted: true } }, extra: 'x' });
  assert.ok(s);
  assert.equal(({} as { polluted?: boolean }).polluted, undefined);
});

test('random garbage never throws', () => {
  let seed = 1;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const junk = (depth: number): unknown => {
    const k = Math.floor(rnd() * 8);
    if (k === 0) return Math.floor(rnd() * 1e6) - 5e5;
    if (k === 1) return 'x'.repeat(Math.floor(rnd() * 200));
    if (k === 2) return null;
    if (k === 3) return rnd() < 0.5;
    if (k === 4 && depth < 3) return Array.from({ length: Math.floor(rnd() * 14) }, () => junk(depth + 1));
    if (k === 5 && depth < 3) return Object.fromEntries(['t', 'n', 'p', 'f', 'e', 'ev', 's', 'm'].map((key) => [key, junk(depth + 1)]));
    return rnd() * 1e12;
  };
  for (let i = 0; i < 4000; i++) {
    const v = junk(0);
    parseState(v);
    parseWorld(v);
    parseRoster(v);
    parseCmd(v);
  }
});

test('names are shortened and stripped of control and direction characters', () => {
  assert.equal(cleanName('Ada'), 'Ada');
  assert.equal(cleanName('  Ada\u0000\u202e  '), 'Ada');
  assert.equal(cleanName('x'.repeat(100)).length, 20);
  assert.equal(cleanName(''), 'Player');
  assert.equal(cleanName(42), 'Player');
  assert.equal(cleanName('\u200b\u200f'), 'Player');
  assert.equal(Array.from(cleanName('\u{1F600}'.repeat(40))).length, 20);
});

test('a kill by any weapon, and by a grenade, survives the wire and keeps what it was', () => {
  for (let w = 0; w < WEAPONS.length; w++) {
    const got = parseWorld({ ...world(), ev: [eventToWire({ k: 'kill', killer: 0, victim: 3, w, head: true })] });
    assert.ok(got, `weapon ${w} keeps the frame`);
    assert.deepEqual(got.ev.map((e) => (e.k === 'kill' ? [e.w, e.head] : null)), [[w, true]]);
  }
  const nade = eventToWire({ k: 'kill', killer: 0, victim: 3, w: GRENADE_KILL, head: false });
  assert.deepEqual(nade, [1, 0, 3, 15, 2], 'an older page reads it as a plain kill of weapon 15');
  assert.deepEqual(parseWorld({ ...world(), ev: [nade] })!.ev.map((e) => (e.k === 'kill' ? [e.w, e.head] : null)), [[GRENADE_KILL, false]]);
});
