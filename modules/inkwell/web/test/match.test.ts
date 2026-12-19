import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_FRAME } from '../src/consts.ts';
import { FakeRoom, type Member } from './room.ts';

function table(n = 3): { room: FakeRoom; ms: Member[] } {
  const room = new FakeRoom();
  const ms = Array.from({ length: n }, (_, i) => room.join(`P${i + 1}`));
  return { room, ms };
}

function scribble(m: Member, id = 1): void {
  m.session.draw({ id, kind: 0, color: 1, width: 1, at: 0, pts: [10, 10, 200, 10, 200, 100] });
}

const phase = (r: FakeRoom): string => r.host.session.state?.phase ?? '';

test('everybody lands in the lobby and only the host can start', () => {
  const { room, ms } = table();
  for (const m of ms) assert.equal(m.session.state?.phase, 'lobby');
  assert.equal(ms[0].session.isHost, true);
  assert.equal(ms[1].session.isHost, false);
  ms[1].session.start();
  room.settle();
  assert.equal(phase(room), 'lobby');
  ms[0].session.start();
  room.settle();
  assert.equal(phase(room), 'choose');
});

test('one player alone cannot start', () => {
  const { room, ms } = table(1);
  ms[0].session.start();
  room.settle();
  assert.equal(phase(room), 'lobby');
});

test('the drawer is told three words, the others are not', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  const d = room.drawer();
  assert.equal(d.session.choices.length, 3);
  for (const m of ms) if (m !== d) assert.equal(m.session.choices.length, 0);
});

test('a full turn: pick, draw, guess, reveal, score', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  const word = room.startTurnDrawing();
  const d = room.drawer();
  assert.ok(word.length > 2);
  assert.equal(phase(room), 'draw');
  assert.match(room.host.session.state?.pattern ?? '', /^[_ ]+$/);
  scribble(d);
  room.settle();
  for (const m of ms) if (m !== d) assert.equal(m.session.board.items.length, 1, m.name);
  const guessers = ms.filter((m) => m !== d);
  guessers[0].session.guess('definitely wrong');
  room.settle();
  assert.equal(guessers[0].session.me?.guessed, false);
  guessers[0].session.guess(word.toUpperCase());
  room.settle();
  const st = room.host.session.state;
  const g0 = st?.players.find((p) => p.id === guessers[0].id);
  assert.ok((g0?.score ?? 0) > 250);
  assert.equal(g0?.guessed, true);
  guessers[1].session.guess(word);
  room.settle();
  room.advance(3000);
  assert.equal(phase(room), 'reveal');
  const rev = room.host.session.state;
  assert.equal(rev?.pattern, word);
  assert.ok((rev?.players.find((p) => p.id === d.id)?.score ?? 0) > 80);
  for (const m of ms) assert.equal(m.session.state?.phase, 'reveal');
});

test('the word is never in the state while drawing', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  const word = room.startTurnDrawing();
  for (const m of ms) {
    if (m !== room.drawer()) assert.ok(!JSON.stringify(m.session.state).includes(word), m.name);
    if (m !== room.drawer()) assert.equal(m.session.myWord, '');
  }
});

test('a whole match runs to the results and back to the lobby', () => {
  const { room, ms } = table(3);
  ms[0].session.setSettings({ rounds: 2 });
  ms[0].session.start();
  room.settle();
  let turns = 0;
  while (phase(room) !== 'results' && turns < 20) {
    const word = room.startTurnDrawing();
    const d = room.drawer();
    scribble(d);
    for (const m of ms) if (m !== d) m.session.guess(word);
    room.advance(2600);
    assert.equal(phase(room), 'reveal');
    room.advance(6600);
    turns++;
  }
  assert.equal(turns, 6);
  assert.equal(phase(room), 'results');
  const scores = room.host.session.state?.players.map((p) => p.score) ?? [];
  assert.ok(scores.every((s) => s > 0));
  ms[0].session.again();
  room.settle();
  assert.equal(phase(room), 'lobby');
  assert.ok((room.host.session.state?.players ?? []).every((p) => p.score === 0));
});

test('the choice times out and the turn timer ends a turn nobody solved', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  room.advance(15500);
  assert.equal(phase(room), 'draw');
  assert.ok(room.drawer().session.myWord.length > 0);
  room.advance(60500);
  assert.equal(phase(room), 'reveal');
  const d = room.host.session.state?.players.find((p) => p.id === room.host.session.state?.drawer);
  assert.equal(d?.score, 0);
  void ms;
});

test('only the drawer can draw, and strokes reach every page', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  room.startTurnDrawing();
  const d = room.drawer();
  const other = ms.find((m) => m !== d && !m.session.isHost) as Member;
  other.session.draw({ id: 5, kind: 0, color: 0, width: 0, at: 0, pts: [1, 1, 2, 2] });
  room.settle();
  assert.equal(room.host.session.board.items.length, 0);
  scribble(d);
  d.session.undo();
  room.settle();
  for (const m of ms) assert.equal(m.session.board.items.length, 0, m.name);
  scribble(d, 2);
  room.settle();
  d.session.clear();
  room.settle();
  for (const m of ms) assert.equal(m.session.board.items.length, 0);
});

test('a hint reveals one letter to the buyer only and costs points off the guess', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  const word = room.startTurnDrawing();
  const d = room.drawer();
  const [a, b] = ms.filter((m) => m !== d);
  a.session.hint();
  room.settle();
  assert.equal(a.session.myHints.size, 1);
  assert.equal(b.session.myHints.size, 0);
  const [i, ch] = [...a.session.myHints][0];
  assert.equal(word[i], ch);
  b.session.guess(word);
  room.advance(500);
  a.session.guess(word);
  room.settle();
  const score = (m: Member): number => room.host.session.state?.players.find((p) => p.id === m.id)?.score ?? 0;
  assert.ok(score(a) < score(b));
});

test('players who found the word chat apart from those still guessing', () => {
  const { room, ms } = table(4);
  ms[0].session.start();
  room.settle();
  const word = room.startTurnDrawing();
  const d = room.drawer();
  const [a, b, c] = ms.filter((m) => m !== d);
  a.session.guess(word);
  room.settle();
  a.session.guess('it was easy');
  room.settle();
  const heard = (m: Member): boolean => m.session.chat.some((l) => l.text === 'it was easy');
  assert.equal(heard(d), true);
  assert.equal(heard(b), false);
  assert.equal(heard(c), false);
  b.session.guess('hmm a thing');
  room.settle();
  assert.equal(heard(c), false);
  assert.ok(c.session.chat.some((l) => l.text === 'hmm a thing'));
});

test('a late joiner watches this turn, sees the picture, and plays the next', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  const word = room.startTurnDrawing();
  const d = room.drawer();
  scribble(d);
  room.settle();
  const late = room.join('Late');
  room.advance(800);
  assert.equal(late.session.board.items.length, 1);
  assert.equal(late.session.me?.watching, true);
  late.session.guess(word);
  room.settle();
  assert.equal(late.session.me?.guessed, false);
  for (const m of ms) if (m !== d) m.session.guess(word);
  room.advance(2700);
  room.advance(6600);
  assert.equal(late.session.me?.watching, false);
});

test('the host leaving mid-turn hands the match to someone, who carries on', () => {
  const { room, ms } = table(4);
  ms[0].session.start();
  room.settle();
  let d = room.drawer();
  if (d === ms[0]) {
    // The host is drawing: its leaving skips the turn instead.
    room.advance(15500);
    room.leave(ms[0]);
    room.advance(500);
    assert.ok(['choose', 'draw'].includes(phase(room)));
    return;
  }
  const word = room.startTurnDrawing();
  scribble(d);
  room.settle();
  const before = room.host.session.state?.turn;
  room.leave(ms[0]);
  room.advance(500);
  assert.notEqual(room.host.id, ms[0].id);
  d = room.drawer();
  const guesser = room.members.find((m) => m !== d && m !== room.host) as Member;
  assert.equal(room.host.session.state?.turn, before);
  assert.equal(phase(room), 'draw');
  assert.equal(room.host.session.board.items.length, 1);
  guesser.session.guess(word);
  room.settle();
  assert.ok((room.host.session.state?.players.find((p) => p.id === guesser.id)?.score ?? 0) > 0);
});

test('the drawer leaving skips the turn; too few players ends the match', () => {
  const { room, ms } = table(3);
  ms[0].session.start();
  room.settle();
  room.startTurnDrawing();
  const d = room.drawer();
  const turn = room.host.session.state?.turn ?? 0;
  room.leave(d);
  room.advance(800);
  assert.ok((room.host.session.state?.turn ?? 0) > turn || phase(room) === 'reveal');
  if (phase(room) === 'choose') assert.notEqual(room.host.session.state?.drawer, d.id);
  const rest = room.members.filter((m) => m !== room.host);
  room.leave(rest[0]);
  room.advance(800);
  assert.equal(phase(room), 'lobby');
  assert.match(room.host.session.state?.note ?? '', /enough/);
});

test('frames stay under the relay limit, even for a busy picture', () => {
  const { room, ms } = table(3);
  ms[0].session.start();
  room.settle();
  room.startTurnDrawing();
  const d = room.drawer();
  for (let s = 0; s < 40; s++) {
    const pts: number[] = [];
    for (let i = 0; i < 100; i++) pts.push((i * 7 + s * 13) % 800, (i * 5 + s * 3) % 600);
    d.session.draw({ id: s + 1, kind: 0, color: s % 12, width: 0, at: 0, pts });
    room.settle();
  }
  const late = room.join('Late');
  room.advance(3000);
  assert.equal(late.session.board.items.length, d.session.board.items.length);
  for (const m of room.members) assert.ok(m.maxFrame < MAX_FRAME, `${m.name} ${m.maxFrame}`);
});

test('a page that missed strokes asks again and gets the whole picture', () => {
  const { room, ms } = table(3);
  ms[0].session.start();
  room.settle();
  room.startTurnDrawing();
  const d = room.drawer();
  scribble(d, 1);
  room.settle();
  const other = ms.find((m) => m !== d && !m.session.isHost) as Member;
  other.session.board.reset();
  d.session.draw({ id: 1, kind: 0, color: 1, width: 1, at: 3, pts: [300, 300] });
  room.settle();
  room.advance(500);
  assert.equal(other.session.board.items.length, 1);
  assert.equal(other.session.board.items[0].pts.length, 8);
});

test('a player who reloads gets their seat and score back under the new id', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  room.startTurnDrawing();
  const d = room.drawer();
  const g = ms.find((m) => m !== d && m !== room.host) as Member;
  const word = room.host.session.game?.word ?? '';
  room.advance(1000);
  g.session.guess(word);
  room.settle();
  const score = room.host.session.state?.players.find((p) => p.id === g.id)?.score ?? 0;
  assert.ok(score > 0);
  room.leave(g);
  const back = room.join(g.name);
  const players = room.host.session.state?.players ?? [];
  assert.equal(players.filter((p) => p.name === g.name).length, 1);
  assert.equal(players.find((p) => p.id === back.id)?.score, score);
});

test('guess spam is spaced out and repeats are dropped', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  room.startTurnDrawing();
  const g = ms.find((m) => m !== room.drawer()) as Member;
  const lines = (): number => room.host.session.chat.filter((c) => c.kind === 'say').length;
  const before = lines();
  for (let i = 0; i < 20; i++) g.session.guess('nope nope');
  room.settle();
  assert.equal(lines() - before, 1);
  room.advance(500);
  g.session.guess('another one');
  room.settle();
  assert.equal(lines() - before, 2);
});

test('a near miss is shown only to its sender, the others just hear that someone is close', () => {
  const { room, ms } = table(4);
  ms[0].session.start();
  room.settle();
  const word = room.startTurnDrawing();
  const d = room.drawer();
  const [a, b] = ms.filter((m) => m !== d);
  a.session.guess(`${word.slice(0, -1)}${word.endsWith('x') ? 'z' : 'x'}`);
  room.settle();
  const seen = (m: Member): string[] => m.session.chat.map((c) => `${c.kind}:${c.text}`);
  assert.ok(seen(a).some((l) => l.startsWith('say:') && l.endsWith('- so close!')));
  assert.ok(!seen(a).some((l) => l.startsWith('near:')));
  assert.ok(!seen(b).some((l) => l.startsWith('say:')));
  assert.ok(seen(b).some((l) => l.includes('is close!')));
  assert.ok(seen(d).some((l) => l.startsWith('secret:')));
});

test('a drawer who was the host is skipped as soon as the host role moves', () => {
  const { room, ms } = table(4);
  ms[0].session.start();
  room.settle();
  const d = room.drawer();
  assert.equal(d, ms[0]);
  const turn = room.host.session.state?.turn ?? 0;
  room.dropHostQuietly();
  room.advance(200);
  assert.ok((room.host.session.state?.turn ?? 0) > turn);
  assert.notEqual(room.drawer().id, ms[0].id);
});

test('a guesser who solved the word is told it, and is told again after a reload', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  const word = room.startTurnDrawing();
  const g = ms.find((m) => m !== room.drawer() && m !== room.host) as Member;
  room.advance(1000);
  g.session.guess(word);
  room.settle();
  assert.equal(g.session.myWord, word);
  room.leave(g);
  const back = room.join(g.name);
  room.settle();
  assert.equal(back.session.myWord, word);
});

test('only the host sends everyone back to the lobby from the results', () => {
  const { room, ms } = table();
  ms[0].session.setSettings({ rounds: 2 });
  ms[0].session.start();
  room.settle();
  for (let turns = 0; turns < 6; turns++) {
    const word = room.startTurnDrawing();
    for (const m of ms) if (m !== room.drawer()) m.session.guess(word);
    room.advance(2600);
    room.advance(6600);
  }
  assert.equal(phase(room), 'results');
  const guest = ms.find((m) => m !== room.host) as Member;
  guest.session.again();
  room.settle();
  assert.equal(phase(room), 'results');
  room.host.session.again();
  room.settle();
  assert.equal(phase(room), 'lobby');
});

test('a guest notices when the host goes quiet', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  const guest = ms[1];
  assert.equal(guest.session.hostQuiet, false);
  room.now += 4000;
  assert.equal(guest.session.hostQuiet, true);
  assert.equal(room.host.session.hostQuiet, false);
});

test('after a drawer drops, the next drawer has a short choose timer', () => {
  const { room, ms } = table(4);
  ms[0].session.start();
  room.settle();
  room.dropHostQuietly();
  room.advance(200);
  const st = room.host.session.state;
  assert.equal(st?.phase, 'choose');
  assert.ok((st?.left ?? 99999) <= 4000);
});

test('the drawer knows the picked word the moment they pick, before the draw state arrives', () => {
  const { room, ms } = table();
  ms[0].session.start();
  room.settle();
  const d = room.drawer();
  room.advance(200);
  const first = d.session.choices[0];
  assert.ok(first);
  d.session.pick(0);
  assert.equal(d.session.myWord, first);
});

test('a guess that could not leave this page reports false so the text is kept', () => {
  const { ms } = table();
  const guest = ms[1].session;
  assert.equal(guest.guess('anything'), true);
  const o = (guest as unknown as { o: { transport: { send: (to: string, d: string) => boolean } } }).o;
  o.transport.send = () => false;
  assert.equal(guest.guess('anything'), false);
  assert.equal(ms[0].session.guess('host line'), true);
});

test('someone looking at the gallery keeps the room from going back to the lobby by itself', () => {
  const { room, ms } = table();
  ms[0].session.setSettings({ rounds: 2 });
  ms[0].session.start();
  room.settle();
  for (let turns = 0; turns < 6; turns++) {
    const word = room.startTurnDrawing();
    for (const m of ms) if (m !== room.drawer()) m.session.guess(word);
    room.advance(2600);
    room.advance(6600);
  }
  assert.equal(phase(room), 'results');
  const guest = ms.find((m) => m !== room.host) as Member;
  room.advance(40000);
  guest.session.hold();
  room.settle();
  room.advance(30000);
  assert.equal(phase(room), 'results');
  room.advance(40000);
  assert.equal(phase(room), 'lobby');
});
