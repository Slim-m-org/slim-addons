import assert from 'node:assert/strict';
import test from 'node:test';
import { Board } from '../src/board.ts';
import { MAX_FRAME, MAX_PLAYERS } from '../src/consts.ts';
import { Game, type Out } from '../src/game.ts';
import { cleanState, type FromHost, packState } from '../src/wire.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const bytes = (s: string): number => new TextEncoder().encode(s).length;

interface Sent { to: string; m: FromHost }

function rig(): { g: Game; sent: Sent[] } {
  const sent: Sent[] = [];
  const out: Out = { all: (m) => sent.push({ to: '*', m }), to: (to, m) => sent.push({ to, m }) };
  return { g: new Game(out, new Board(), mulberry32(3), 'h'), sent };
}

test('a full roster of long multibyte names fits one relay frame', () => {
  const { g } = rig();
  for (let i = 0; i < MAX_PLAYERS * 3; i++) g.join(`0190a1b2-c3d4-7e5f-8a9b-${String(i).padStart(12, '0')}`, '漢'.repeat(20));
  assert.equal(g.players.length, MAX_PLAYERS);
  for (const p of g.players) Object.assign(p, { why: 'speed 400, ink +100, hints -60', score: 12345, gain: 560, guessed: true });
  g.queue = g.players.map((p) => p.id);
  const frame = JSON.stringify({ t: 'send', to: 'all', d: JSON.stringify({ t: 'st', s: packState(g.state(0)) }) });
  assert.ok(bytes(frame) < MAX_FRAME - 64, `${bytes(frame)} bytes`);
});

test('a state with a roster over the cap is refused', () => {
  const { g } = rig();
  const s = g.state(0);
  const p = { id: 'x', name: 'x', score: 0, gain: 0, why: '', guessed: false, here: true, watching: false, hints: 0, key: '' };
  s.players = Array.from({ length: MAX_PLAYERS + 1 }, () => p);
  assert.equal(cleanState(JSON.parse(JSON.stringify(packState(s)))), null);
});

test('a newcomer takes the longest-gone absent seat when the table is full', () => {
  const { g } = rig();
  for (let i = 0; i < MAX_PLAYERS; i++) g.join(`p${i}`, `Name${i}`);
  g.start(0);
  g.leave('p5', 10);
  g.join('late', 'Late');
  assert.equal(g.players.length, MAX_PLAYERS);
  assert.ok(g.players.some((p) => p.id === 'late'));
  assert.ok(!g.players.some((p) => p.id === 'p5'));
});

test('a correct guess during the handoff wait is not shown as chat and scores once the word arrives', () => {
  const { g: old } = rig();
  for (const id of ['d', 'a', 'b']) old.join(id, id);
  old.start(0);
  old.pick(old.drawer, 0, 100);
  const st = old.state(200);
  const word = old.word;
  const { g, sent } = rig();
  const a = Game.adopt(st, { all: (m) => sent.push({ to: '*', m }), to: (to, m) => sent.push({ to, m }) }, new Board(), mulberry32(4), 'a', 1000);
  void g;
  const guesser = a.players.find((p) => p.id !== a.drawer && p.id !== 'a') ?? a.players[1];
  a.guess(guesser.id, word, 1100);
  assert.ok(!sent.some((s) => s.m.t === 'c'), 'the answer must not go out as chat');
  a.resumeWord(a.drawer, word, 1200);
  assert.ok(sent.some((s) => s.m.t === 'ok' && s.m.f === guesser.id));
});

test('hints bought before a handoff are still counted by the new host', () => {
  const { g } = rig();
  for (const id of ['d', 'a', 'b']) g.join(id, id);
  g.start(0);
  g.pick(g.drawer, 0, 100);
  const buyer = g.players.find((p) => p.id !== g.drawer)?.id as string;
  g.hint(buyer);
  const st = g.state(200);
  const next = Game.adopt(st, { all: () => {}, to: () => {} }, new Board(), mulberry32(5), 'x', 1000);
  assert.equal(next.players.find((p) => p.id === buyer)?.hints.length, 1);
});

test('a word is not offered again in the next game of the same room, and the results say how points were earned', () => {
  const { g } = rig();
  for (const id of ['a', 'b', 'c']) g.join(id, id);
  g.setSettings({ rounds: 1 });
  const seen: string[] = [];
  let now = 0;
  for (let game = 0; game < 2; game++) {
    g.start(now);
    for (let t = 0; t < 3; t++) {
      g.pick(g.drawer, 0, now);
      seen.push(g.word);
      for (const p of g.players) if (p.id !== g.drawer) g.guess(p.id, g.word, now + 1000);
      now += 20000;
      g.tick(now);
      now += 7000;
      g.tick(now);
    }
    assert.equal(g.phase, 'results');
    const res = g.state(now).results;
    assert.equal(res.split.length, 3);
    for (const [id, guess, draw] of res.split) assert.equal(guess + draw, g.players.find((p) => p.id === id)?.score);
    g.backToLobby();
  }
  assert.equal(new Set(seen).size, seen.length, seen.join());
});

test('custom words are offered and travel in the state for a new host', () => {
  const { g } = rig();
  for (const id of ['a', 'b']) g.join(id, id);
  g.setSettings({ custom: ['moon pie'] });
  g.start(0);
  assert.ok(g.options.includes('moon pie'));
  assert.deepEqual(g.state(0).settings.custom, ['moon pie']);
});
