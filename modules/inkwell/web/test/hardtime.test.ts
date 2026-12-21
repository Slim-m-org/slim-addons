import assert from 'node:assert/strict';
import test from 'node:test';
import { drawMsFor } from '../src/pick.ts';
import { cleanState } from '../src/wire.ts';
import { levelOf, WORDS } from '../src/words.ts';
import { FakeRoom } from './room.ts';

const wordOf = (level: 'easy' | 'medium' | 'hard'): string => WORDS[level][0];

test('a harder word gives the drawer more of the base time', () => {
  assert.equal(drawMsFor(60, wordOf('easy')), 60000);
  assert.equal(drawMsFor(60, wordOf('medium')), 75000);
  assert.equal(drawMsFor(60, wordOf('hard')), 90000);
  assert.equal(drawMsFor(60, 'a host made up word'), 60000);
  assert.equal(levelOf(wordOf('hard')), 'hard');
});

test('every player sees the same longer clock once the drawer picks a hard word', () => {
  const room = new FakeRoom();
  const ms = [room.join('A'), room.join('B'), room.join('C')];
  ms[0].session.start();
  room.settle();
  const host = room.host.session;
  const game = (host as unknown as { game: { options: string[] } }).game;
  game.options = [wordOf('easy'), wordOf('medium'), wordOf('hard')];
  const drawer = ms.find((m) => m.id === host.state?.drawer);
  assert.ok(drawer);
  (host as unknown as { game: { out: { to(id: string, m: unknown): void } } }).game.out.to(drawer.id, { t: 'wd', words: game.options });
  room.settle();
  drawer.session.pick(2);
  room.settle();
  for (const m of ms) {
    assert.equal(m.session.state?.phase, 'draw');
    assert.equal(m.session.state?.total, 90000);
    assert.equal(m.session.state?.left, 90000);
    assert.equal(m.session.left(), 90000);
  }
});

test('a state from an older host without a total keeps the base time', () => {
  const st = cleanState({ phase: 'draw', round: 1, turn: 1, drawer: 'a', players: [], queue: [], settings: { drawSec: 45 }, left: 1000, pattern: '', note: '', host: 'a', results: {} });
  assert.equal(st?.total, 45000);
});
