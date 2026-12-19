import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Race } from '../src/race.ts';
import { sane, StateGather } from '../src/stategather.ts';
import type { MetaMsg, StateMsg } from '../src/wire.ts';

function game(seq: number, names: string[] = ['a', 'b']): { meta: MetaMsg; state: StateMsg } {
  const r = new Race(1);
  r.setBots(0);
  names.forEach((n, i) => r.join(`p${i}`, n));
  r.start();
  return { meta: { ...r.meta(), seq }, state: r.frame() };
}

function gather(others: number, previous = ''): { g: StateGather; now: { v: number } } {
  const now = { v: 0 };
  const g = new StateGather({ send: () => true, clock: () => now.v, others: () => others }, previous);
  g.start();
  return { g, now };
}

function reply(g: StateGather, from: string, c: { meta: MetaMsg; state: StateMsg }): void {
  const [m, s] = StateGather.answer(c.meta, c.state).map((j) => JSON.parse(j) as Record<string, unknown>);
  g.offer(from, m);
  g.offer(from, s);
}

test('answers are read back whole', () => {
  const c = game(5);
  const { g } = gather(1);
  reply(g, 'a', c);
  assert.equal(g.meta?.seq, 5);
  assert.ok(g.state !== null);
});

test('one page with a huge seq does not outvote two that agree', () => {
  const { g } = gather(3);
  reply(g, 'a', game(40));
  reply(g, 'b', game(41));
  reply(g, 'evil', game(999999, ['x', 'y', 'z']));
  assert.equal(g.meta?.racers.length, 2, 'the two that agree win');
});

test('a page that answers over and over counts once', () => {
  const { g } = gather(2);
  for (let i = 0; i < 10; i++) reply(g, 'evil', game(1000 + i, ['x', 'y', 'z']));
  reply(g, 'a', game(40));
  reply(g, 'b', game(41));
  assert.equal(g.meta?.racers.length, 2);
});

test('the previous host copy wins over the rest', () => {
  const { g } = gather(3, 'old');
  reply(g, 'old', game(10, ['x']));
  reply(g, 'a', game(40));
  reply(g, 'b', game(41));
  assert.equal(g.meta?.racers.length, 1);
});

test('more than eight racers, a repeated slot, odd laps or an oversized copy are refused', () => {
  const ok = game(1).meta;
  assert.ok(sane(ok));
  const racer = ok.racers[0];
  assert.ok(!sane({ ...ok, racers: Array.from({ length: 9 }, (_, i) => ({ ...racer, slot: i })) }), 'nine racers');
  assert.ok(!sane({ ...ok, racers: [racer, { ...racer }] }), 'one slot twice');
  assert.ok(!sane({ ...ok, laps: 9 }), 'nine laps');
  const big = '\u{1F600}'.repeat(24);
  assert.ok(!sane({ ...ok, racers: Array.from({ length: 8 }, (_, i) => ({ ...racer, slot: i, id: big.repeat(16), name: big.repeat(24) })) }), 'too big to send');
});

test('a meta is never paired with another page state', () => {
  const { g } = gather(2);
  const a = game(40);
  const b = game(41);
  const [ma] = StateGather.answer(a.meta, null).map((j) => JSON.parse(j) as Record<string, unknown>);
  g.offer('a', ma);
  const [, sb] = StateGather.answer(null, { ...b.state, clock: 5000 }).map((j) => JSON.parse(j) as Record<string, unknown>);
  g.offer('b', sb ?? ma);
  assert.ok(g.state === null, 'page b sent no meta, so its state is not used with a is meta');
});
