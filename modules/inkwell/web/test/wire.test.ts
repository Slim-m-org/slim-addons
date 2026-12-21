import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanSettings, cleanState, encodeChunk, packState, parseFromHost, parseToHost } from '../src/wire.ts';

const state = { phase: 'draw', round: 1, turn: 2, drawer: 'a', players: [{ id: 'a', name: 'Ada', score: 10, gain: 0, why: '', guessed: false, here: true, watching: false, hints: 0, key: 'abc123' }], queue: ['b'], settings: { rounds: 3, drawSec: 60, hints: true, words: 'all', ink: 'normal', theme: 'any', custom: [] }, left: 5000, total: 60000, pattern: '___', note: '', host: 'a', results: { awards: [], split: [] } };

test('a state survives a round trip and junk is dropped', () => {
  assert.deepEqual(cleanState(JSON.parse(JSON.stringify(state))), state);
  assert.equal(cleanState({ ...state, phase: 'nope' }), null);
  assert.equal(cleanState(null), null);
  const bad = cleanState({ ...state, players: [{ id: 5 }, ...state.players], left: -4 });
  assert.equal(bad?.players.length, 1);
  assert.equal(bad?.left, 0);
});

test('a packed state unpacks to the same state', () => {
  assert.deepEqual(cleanState(JSON.parse(JSON.stringify(packState(state as never)))), state);
});

test('names from other pages are cleaned and cut', () => {
  const s = cleanState({ ...state, players: [{ ...state.players[0], name: '  <b>Eve</b>\n'.padEnd(80, 'x') }] });
  assert.ok((s?.players[0].name.length ?? 99) <= 20);
  assert.ok(!s?.players[0].name.includes('<'));
});

test('settings fall back to defaults for anything out of range', () => {
  assert.deepEqual(cleanSettings({ rounds: 99, drawSec: 7, hints: 'x', words: 'what' }), { rounds: 3, drawSec: 60, hints: true, words: 'all', ink: 'normal', theme: 'any', custom: [] });
  assert.deepEqual(cleanSettings({ rounds: 5, drawSec: 120, hints: false, words: 'easy', ink: 'unlimited', theme: 'food', custom: ['zig zag'] }), { rounds: 5, drawSec: 120, hints: false, words: 'easy', ink: 'unlimited', theme: 'food', custom: ['zig zag'] });
  assert.equal(cleanSettings({ ink: 'endless', theme: '<b>' }).ink, 'normal');
  assert.equal(cleanSettings({ theme: '<b>' }).theme, 'any');
});

test('custom words from a page are kept only when they are plain words', () => {
  const custom = cleanSettings({ custom: ['ok word', '<img src=x>', 'Caps', 'x'.repeat(40), 5, 'ok word', ...Array.from({ length: 40 }, (_, i) => `w${'a'.repeat(i % 5 + 1)}`)] }).custom;
  assert.ok(custom.includes('ok word'));
  assert.equal(custom.filter((w) => w === 'ok word').length, 1);
  assert.ok(custom.every((w) => /^[\p{L}\p{N}]+( [\p{L}\p{N}]+)*$/u.test(w)));
  assert.ok(custom.length <= 24);
});

test('messages to the host are checked field by field', () => {
  assert.deepEqual(parseToHost({ t: 'g', s: 'cat' }), { t: 'g', s: 'cat' });
  assert.equal(parseToHost({ t: 'g', s: 5 }), null);
  assert.equal(parseToHost({ t: 'g', s: 'x'.repeat(500) }), null);
  assert.equal(parseToHost({ t: 'pick', i: 99 }), null);
  assert.equal(parseToHost({ t: 'pick', i: 1.5 }), null);
  assert.equal(parseToHost({ t: 'what' }), null);
  assert.equal(parseToHost('nope'), null);
  assert.equal(parseToHost({ t: 's', id: 1, c: 0, w: 0, at: 0, p: [1, 2, 3] }), null);
  assert.equal(parseToHost({ t: 's', id: 1, c: 0, w: 0, at: 0, p: [1, 2, 3, 99999] }), null);
});

test('a stroke chunk round trips through the wire encoding', () => {
  const c = { id: 7, kind: 0, color: 3, width: 2, at: 4, pts: [1, 2, 3, 4] };
  const back = parseFromHost(JSON.parse(encodeChunk(c)));
  assert.deepEqual(back, { t: 's', ...c });
  const replay = parseFromHost(JSON.parse(encodeChunk(c, true)));
  assert.equal(replay?.t === 's' && replay.r, 1);
});

test('messages from the host are checked too', () => {
  assert.deepEqual(parseFromHost({ t: 'ok', f: 'a', pts: 120 }), { t: 'ok', f: 'a', pts: 120 });
  assert.equal(parseFromHost({ t: 'ok', pts: 1 }), null);
  assert.deepEqual(parseFromHost({ t: 'hintl', i: 2, ch: 'e' }), { t: 'hintl', i: 2, ch: 'e' });
  assert.equal(parseFromHost({ t: 'hintl', i: 2 }), null);
  assert.equal(parseFromHost({ t: 'wd', words: [] }), null);
  assert.equal(parseFromHost({ t: 'wd', words: ['a', 5, 'b'] })?.t, 'wd');
  assert.equal(parseFromHost({ t: 'sys', s: 'x'.repeat(300) }), null);
});
