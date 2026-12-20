import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIRDS } from '../src/data/index.ts';
import { frames, snapshot } from '../src/view.ts';
import { parseFromHost } from '../src/wire.ts';
import { findBirds } from '../src/ui/deck.ts';
import { some, two } from './room.ts';

test('what leaves the host never holds the order of the deck or anybody elses hand', () => {
  const { r, a, b } = two();
  const heard: string[] = [];
  const real = b.onMsg.bind(b);
  b.onMsg = (from, d) => {
    heard.push(JSON.stringify(d));
    real(from, d);
  };
  const g = a.table!.g!;
  g.discard = [4, 9];
  some(a, [a, b], 10);
  a.publish(true);
  const all = heard.join('\n');
  assert.ok(heard.length > 5);
  assert.ok(!all.includes(JSON.stringify(g.deck)), 'the deck order was sent');
  assert.ok(!all.includes(g.deck.slice(-6).join(',')), 'a run of the deck was sent');
  assert.ok(!all.includes('"deck"'));
  const theirs = g.seats[0].hand;
  assert.ok(theirs.length > 0);
  assert.ok(!all.includes(`"hand":${JSON.stringify(theirs)}`), 'the hosts hand was sent to a guest');
  assert.ok(!heard.some((m) => m.includes('"t":"H"') && m.includes('"seat":0')), 'a private frame for another seat arrived');
  assert.equal(r.pages.size, 2);
});

test('the public view carries the count, the face-up cards and the discard pile, and no deck', () => {
  const { a } = two();
  const g = a.table!.g!;
  g.discard = [4, 9];
  const v = snapshot(g, 't', [false, false], false, [false, false]);
  assert.equal(v.deckN, g.deck.length);
  assert.deepEqual(v.discard, [4, 9]);
  assert.deepEqual(v.display, g.display);
  const text = JSON.stringify(frames(v));
  assert.ok(!text.includes('"deck"'));
  assert.ok(text.length < 4096 * 3);
  for (const f of frames(v)) assert.ok(JSON.stringify(f).length < 4096);
});

test('a full discard pile still fits one frame, and a frame without it is read by a new page', () => {
  const { a } = two();
  const g = a.table!.g!;
  g.discard = BIRDS.map((_, i) => i).slice(0, 105);
  const v = snapshot(g, 't', [false, false], false, [false, false]);
  const [first] = frames(v);
  assert.ok(JSON.stringify(first).length < 4096, `G frame ${JSON.stringify(first).length}`);
  assert.ok(parseFromHost(first));
  const old = JSON.parse(JSON.stringify(first));
  delete old.g.discard;
  assert.ok(parseFromHost(old));
  old.g.discard = ['x'];
  assert.equal(parseFromHost(old), null);
});

test('every bird can be browsed, and the list narrows by habitat and by words', () => {
  assert.equal(findBirds('', '').length, BIRDS.length);
  const reeds = findBirds('', 'reeds');
  assert.ok(reeds.length > 0 && reeds.length < BIRDS.length);
  assert.ok(reeds.every((i) => BIRDS[i].habs.includes('reeds')));
  const wren = findBirds('wren', '');
  assert.ok(wren.length >= 1);
  assert.deepEqual(findBirds('zzzznotabird', ''), []);
  assert.deepEqual(findBirds('WREN', ''), wren);
});
