import assert from 'node:assert/strict';
import test from 'node:test';
import { Board, MAX_RUB_POINTS } from '../src/board.ts';
import { INK_LEVELS, MAX_STROKES } from '../src/consts.ts';
import { Game } from '../src/game.ts';
import { fillStillHolds } from '../src/render.ts';
import { cleanName, clip } from '../src/util.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { packState, parseFromHost } from '../src/wire.ts';
import { FakeRoom, type Member } from './room.ts';

const EMOJI = '\u{1F600}';

function table(n = 4, rounds = 0): { room: FakeRoom; ms: Member[] } {
  const room = new FakeRoom();
  const ms = Array.from({ length: n }, (_, i) => room.join(`P${i + 1}`, `m${i + 1}`));
  if (rounds) ms[0].session.setSettings({ rounds });
  ms[0].session.start();
  room.advance(200);
  return { room, ms };
}

const whole = (s: string): boolean => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);

// Every turn solved by everybody, until the match is over.
function playOut(room: FakeRoom, ms: Member[]): void {
  for (let t = 0; t < ms.length; t++) {
    const word = room.startTurnDrawing();
    for (const m of ms) if (m !== room.drawer()) m.session.guess(word);
    room.advance(2600);
    room.advance(6600);
  }
}

// Plays on until this person is the drawer, picks the first word and returns it.
function drawing(room: FakeRoom, who: Member): string {
  for (let guard = 0; room.drawer() !== who && guard < 3000; guard++) room.advance(500);
  return room.startTurnDrawing();
}

const line = (id: number, y: number) => ({ id, kind: 0, color: 0, width: 1, at: 0, pts: [10, y, 90, y + 40] });

const boardsOf = (ms: Member[]): number[] => ms.map((m) => m.session.board.items.length);

test('a name is never cut inside an emoji', () => {
  assert.ok(whole(cleanName('x'.repeat(19) + EMOJI)));
  assert.equal(cleanName('x'.repeat(18) + EMOJI), 'x'.repeat(18) + EMOJI);
  assert.equal(cleanName('a\uD83Db'), 'ab');
  assert.equal(clip('y'.repeat(15) + EMOJI, 16), 'y'.repeat(15));
});

test('a shared name and a long guess keep their emoji whole on the wire', () => {
  const room = new FakeRoom();
  const dup = 'y'.repeat(15) + EMOJI;
  const ms = [room.join(dup, 'm1'), room.join(dup, 'm2'), room.join('P3', 'm3')];
  room.advance(300);
  assert.ok(ms[2].session.state?.players.some((p) => p.name.endsWith('(2)')));
  for (const p of ms[2].session.state?.players ?? []) assert.ok(whole(p.name), p.name);
  ms[0].session.start();
  room.advance(200);
  const word = room.startTurnDrawing();
  const guest = ms.find((m) => m !== room.drawer() && m !== room.host) as Member;
  guest.session.guess(`${'z'.repeat(119)}${EMOJI}${word}`);
  room.advance(500);
  assert.ok(ms.some((m) => m.session.chat.some((l) => l.kind === 'say' && l.text.startsWith('zzz'))));
  for (const m of ms) for (const l of m.session.chat) assert.ok(whole(l.text));
});

test('the picture survives a host change in the middle of a drawing', () => {
  const { room, ms } = table();
  drawing(room, ms[2]);
  for (let i = 0; i < 4; i++) ms[2].session.draw(line(i + 1, 10 + i * 30));
  room.advance(1000);
  assert.deepEqual(boardsOf(room.members), [4, 4, 4, 4]);
  room.dropHostQuietly();
  room.advance(3000);
  assert.deepEqual(boardsOf(room.members.filter((m) => m !== ms[0])), [4, 4, 4]);
  assert.equal(room.host.session.board.items.length, 4);
});

test('a drawer who becomes the host keeps the turn and the word', () => {
  const { room, ms } = table();
  const word = drawing(room, ms[1]);
  ms[1].session.draw(line(1, 10));
  room.advance(500);
  room.leave(ms[0]);
  room.advance(1500);
  assert.equal(room.host, ms[1]);
  const st = ms[2].session.state;
  assert.equal(st?.phase, 'draw');
  assert.equal(st?.drawer, ms[1].id);
  assert.equal(room.host.session.game?.word, word);
  room.advance(6000);
  assert.equal(ms[2].session.state?.phase, 'draw');
  assert.equal(ms[2].session.state?.turn, st?.turn);
});

test('a host change keeps the payout order, the tallies and the played words', () => {
  const { room, ms } = table(5);
  const word = drawing(room, ms[2]);
  ms[3].session.guess(word);
  room.advance(1000);
  ms[1].session.guess(word);
  room.advance(500);
  const first = ms[4].session.state?.players.find((p) => p.id === ms[3].id)?.gain ?? 0;
  const second = ms[4].session.state?.players.find((p) => p.id === ms[1].id)?.gain ?? 0;
  room.leave(ms[0]);
  room.advance(1500);
  ms[4].session.guess(word);
  room.advance(300);
  const third = ms[4].session.state?.players.find((p) => p.id === ms[4].id)?.why ?? '';
  assert.match(third, /^3rd of 3/, `${first} ${second} ${third}`);
  const g = room.host.session.game as unknown as { used: Set<string>; tally: Map<string, { firsts: number }> };
  assert.ok(g.used.has(word));
  assert.equal(g.tally.get(ms[3].id)?.firsts, 1);
});

test('the awards survive a host change during the results', () => {
  const { room, ms } = table(4, 1);
  playOut(room, ms);
  assert.equal(room.host.session.state?.phase, 'results');
  const before = JSON.stringify(ms[3].session.state?.results);
  assert.notEqual(before, JSON.stringify({ awards: [], split: [] }));
  room.leave(ms[0]);
  room.advance(1500);
  assert.equal(JSON.stringify(ms[3].session.state?.results), JSON.stringify(room.host.session.state?.results));
  assert.ok((room.host.session.state?.results.split.length ?? 0) > 0);
});

test('a page that asks to sync again and again is answered once at a time', () => {
  const { room, ms } = table(3);
  drawing(room, ms[1]);
  for (let i = 0; i < 60; i++) ms[1].session.draw({ id: i + 1, kind: 0, color: 0, width: 0, at: 0, pts: Array.from({ length: 110 }, (_, k) => (k % 2 ? (i * 9) % 600 : (k * 7) % 800)) });
  room.advance(500);
  const h = room.host.session as unknown as { outQueue: unknown[] };
  for (let t = 0; t < 20; t++) {
    for (let i = 0; i < 5; i++) room.host.session.onMsg(ms[2].id, { t: 'sync' });
    room.advance(100);
  }
  assert.ok(h.outQueue.length < 60, `${h.outQueue.length} frames waiting`);
});

test('a picture cut by the rubber is held by a joiner as the host holds it', () => {
  const host = new Board();
  host.setInk('unlimited');
  for (let i = 0; i < 60; i++) {
    const pts: number[] = [];
    for (let x = 0; x <= 780; x += 13) pts.push(x, 5 + i * 9);
    host.apply({ id: i + 1, kind: 0, color: 0, width: 0, at: 0, pts });
  }
  for (let k = 0; k < 8; k++) {
    const path: number[] = [];
    for (let y = 0; y < 600; y += 10) path.push(60 + k * 90, y);
    host.rub(1000 + k, 12, path.slice(0, MAX_RUB_POINTS * 2));
  }
  assert.ok(host.items.length > 400, `${host.items.length} pieces`);
  const joiner = new Board();
  assert.equal(joiner.applyAll(host.replay(), true), true);
  assert.equal(joiner.items.length, host.items.length);
  assert.ok(host.items.length <= MAX_STROKES);
});

test('a replay costs the joiner no ink', () => {
  const host = new Board();
  host.setInk('tight');
  let id = 1;
  const fill = (): void => {
    while (host.inkLeft > 0 && host.items.length < 390) {
      const pts: number[] = [];
      for (let x = 0; x <= 780; x += 13) pts.push(x, Math.round(((id * 13) % 580) + 5 * Math.sin(x)));
      if (!host.apply({ id: id++, kind: 0, color: 0, width: 1, at: 0, pts })) break;
    }
  };
  fill();
  for (let k = 0; k < 6; k++) {
    const path: number[] = [];
    for (let y = 0; y < 600; y += 10) path.push(50 + k * 110, y);
    host.rub(1000 + k, 12, path);
  }
  id = 2000;
  fill();
  const joiner = new Board();
  joiner.setInk('tight');
  assert.ok(joiner.applyAll(host.replay(), true));
  const pts = (b: Board): number => b.items.reduce((n, it) => n + it.pts.length, 0);
  assert.equal(pts(joiner), pts(host));
  assert.equal(joiner.items.length, host.items.length);
});

test('a joiner holds the same picture after an undo that is not a plain add', () => {
  const { room, ms } = table(3);
  drawing(room, ms[1]);
  for (let i = 0; i < 5; i++) ms[1].session.draw(line(i + 1, 10 + i * 20));
  room.advance(300);
  ms[1].session.clear();
  room.advance(300);
  const late = room.join('Late', 'ml');
  room.advance(1000);
  ms[1].session.undo();
  room.advance(8000);
  assert.deepEqual(boardsOf([room.host, ms[1], late]), [5, 5, 5]);
});

test('a drawer who reconnected holds the same picture after undoing an erase', () => {
  const { room, ms } = table(3);
  drawing(room, ms[1]);
  for (let i = 0; i < 5; i++) ms[1].session.draw(line(i + 1, 10 + i * 20));
  room.advance(300);
  ms[1].session.rub(50, 15, [50, 50]);
  room.advance(300);
  ms[1].session.resync();
  room.advance(800);
  const before = ms[1].session.board.items.length;
  ms[1].session.undo();
  room.advance(3000);
  const after = boardsOf([room.host, ms[1], ms[2]]);
  assert.deepEqual(after, [5, 5, 5], `was ${before}`);
});

test('a watcher cannot put the answer into the chat', () => {
  const { room } = table(3);
  const word = room.startTurnDrawing();
  const late = room.join('Late', 'ml');
  room.advance(500);
  late.session.guess(word);
  room.advance(300);
  const g = room.members.find((x) => x !== room.drawer() && x !== late && x !== room.host) as Member;
  const seen = g.session.chat.filter((l) => l.text === word && l.kind === 'say');
  assert.equal(seen.length, 0);
});

test('a host that reconnects reconciles the joins and leaves it missed', () => {
  const { room, ms } = table(4);
  const h = ms[0].session;
  const peers = [ms[0], ms[1], { id: 'p9', name: 'New', member: 'mn' }].map((x) => ({ id: x.id, name: x.name, member: x.member }));
  h.onWelcome({ you: ms[0].id, host: ms[0].id, peers });
  room.advance(300);
  const here = (id: string): boolean => h.game?.players.find((p) => p.id === id)?.here ?? false;
  assert.equal(here(ms[2].id), false);
  assert.equal(here(ms[3].id), false);
  assert.equal(here('p9'), true);
});

test('a fill keeps its region when an outline under it is rubbed out', () => {
  const placed = { own: '5,5|255', epoch: 1 };
  assert.equal(fillStillHolds(placed, '5,5|255', 1), true);
  assert.equal(fillStillHolds(placed, '5,5|255', 2), false);
  assert.equal(fillStillHolds(placed, '6,5|255', 1), false);
  assert.equal(fillStillHolds(undefined, '5,5|255', 1), false);
});

test('a guest cannot end the results, only the host can', () => {
  const { room, ms } = table(3, 1);
  playOut(room, ms);
  assert.equal(room.host.session.state?.phase, 'results');
  ms[1].session.again();
  (ms[1].session as unknown as { send(m: unknown): boolean }).send({ t: 'again' });
  room.advance(300);
  assert.equal(room.host.session.state?.phase, 'results');
  room.host.session.again();
  room.advance(300);
  assert.equal(room.host.session.state?.phase, 'lobby');
});

test('a frame the relay refuses is sent again in order', () => {
  const { room, ms } = table(3);
  drawing(room, ms[1]);
  ms[1].session.draw({ id: 1, kind: 0, color: 0, width: 1, at: 0, pts: [10, 10, 50, 50] });
  room.advance(300);
  ms[1].dropSends = true;
  ms[1].session.draw({ id: 1, kind: 0, color: 0, width: 1, at: 2, pts: [90, 90, 120, 40] });
  ms[1].session.draw({ id: 1, kind: 0, color: 0, width: 1, at: 4, pts: [150, 90] });
  room.advance(300);
  ms[1].dropSends = false;
  room.advance(500);
  assert.equal(room.host.session.board.items[0].pts.length, 10);
  assert.deepEqual(room.host.session.board.items[0].pts, ms[1].session.board.items[0].pts);
});

function worstState(ph: 'draw' | 'results', name: string, custom: string[]): number {
  const g = new Game({ all: () => {}, to: () => {} }, new Board(), mulberry32(3), 'h');
  for (let i = 0; i < 12; i++) g.join(`0190a1b2-c3d4-${i}e5f`.slice(0, 16), name, `member${i}`);
  g.setSettings({ custom });
  g.start(0);
  for (const p of g.players) Object.assign(p, { why: '12th of 12: 120 +117 speed -80 hints', score: 12345, gain: 560, guessed: true });
  const inner = g as unknown as { phase: string; results: unknown };
  inner.phase = ph;
  if (ph === 'draw') g.queue = g.players.slice(1).map((p) => p.id);
  else {
    g.queue = [];
    inner.results = { awards: ['artist', 'eye', 'first', 'fast'].map((k) => [k, g.players[0].id, 12345]), split: g.players.map((p) => [p.id, 12345, 12345]) };
  }
  return new TextEncoder().encode(`{"t":"send","to":"all","d":${JSON.stringify({ t: 'st', s: packState(g.state(0)) })}}`).length;
}

test('a state frame with twelve players, 16 character ids and the longest names fits the relay', () => {
  const custom = Array.from({ length: 15 }, (_, i) => '漢'.repeat(23) + '一二三四五六七八九十百千万億兆'[i]);
  for (const name of ['漢'.repeat(20), 'W'.repeat(20), EMOJI.repeat(10)]) {
    assert.ok(worstState('results', name, custom) <= 4032, `results ${worstState('results', name, custom)}`);
    assert.ok(worstState('draw', name, custom) <= 4032, `draw ${worstState('draw', name, custom)}`);
  }
});

test('the carried tallies of a full table fit one frame', () => {
  const g = new Game({ all: () => {}, to: () => {} }, new Board(), mulberry32(3), 'h');
  for (let i = 0; i < 12; i++) g.join(`0190a1b2-c3d4-${i}e5f`.slice(0, 16), 'P', `m${i}`);
  g.start(0);
  const c = g.carry();
  const t = c.tally.length ? c.tally : g.players.map((p) => [p.id, 99999, 99999, 99999, 99999, 99999, 99999] as [string, number, number, number, number, number, number]);
  const full = { ...c, tally: t, used: Array.from({ length: 80 }, (_, i) => '漢字漢字漢字漢字'.slice(0, 8) + i), points: Array.from({ length: 11 }, () => 99999) };
  const frame = JSON.stringify({ t: 'send', to: 'all', d: { t: 'cy', ...full } });
  assert.ok(new TextEncoder().encode(frame).length <= 4032);
  assert.ok(parseFromHost({ t: 'cy', ...full }));
});
