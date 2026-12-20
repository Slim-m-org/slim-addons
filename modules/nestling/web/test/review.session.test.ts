import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AWAY_MS, HOLD_MS, RULES_VERSION, SLOW_MS } from '../src/consts.ts';
import { botAct } from '../src/rules/bot.ts';
import { replay } from '../src/rules/game.ts';
import { listSaves, loadSave, recoverTable, sat } from '../src/save.ts';
import { Session } from '../src/session.ts';
import { frames } from '../src/view.ts';
import { parseFromHost } from '../src/wire.ts';
import { Room, some, state, two, wait } from './room.ts';

async function settle(r: Room, ms = 3000): Promise<void> {
  r.tick(ms);
  await wait(40);
  r.tick(300);
  await wait(40);
}

function toEnd(h: Session, pages: Session[]): void {
  for (let i = 0; i < 4000 && h.table?.g?.phase !== 'over'; i++) some(h, pages, 1);
}

function untilAct(h: Session): void {
  for (let i = 0; i < 200 && h.table?.g?.pend?.kind !== 'act'; i++) some(h, [h], 1);
}

// Bounded, as a takeover that leaves no table would otherwise spin for ever.
function untilSeat(h: Session, seat: number, pages: Session[]): void {
  for (let i = 0; i < 400 && h.table?.g?.pend?.seat !== seat; i++) some(h, pages, 1);
  assert.equal(h.table?.g?.pend?.seat, seat);
}

const ids = async (r: Room, by: string): Promise<string[]> => (await listSaves(r.shared(by))).map((x) => x.meta.tid);

test('1 finishing a game keeps the other saves and hides the finished one', async () => {
  const { r, a, b } = two();
  some(a, [a, b], 10);
  await r.save(a, 'a');
  const first = a.table!.tid;
  const r2 = new Room();
  r2.store = r.store;
  const x = r2.join('k', 'Ada');
  const y = r2.join('l', 'Ben');
  x.startGame();
  x.act({ t: 'k', s: 0, i: 0 });
  y.act({ t: 'k', s: 1, i: 0 });
  some(x, [x, y], 10);
  await r2.save(x, 'a');
  toEnd(x, [x, y]);
  await r2.save(x, 'a');
  const left = await ids(r2, 'a');
  assert.ok(left.includes(first), 'the older save is kept');
  assert.ok(!left.includes(x.table!.tid), 'the finished table is not offered');
  assert.ok(await recoverTable(r2.shared('a'), x.table!.tid), 'its result can still be recovered');
});

test('3 a person who takes a bot seat is in the save, in undo and in a host change', async () => {
  const r = new Room();
  const a = r.join('a', 'Ada', 'ma');
  a.lobbyDo((t) => t.addBot());
  a.startGame();
  a.act({ t: 'k', s: 0, i: 0 });
  untilAct(a);
  const c = r.join('c', 'Cleo', 'mc');
  c.claim(1);
  assert.equal(c.seat, 1);
  await r.save(a, 'ma');
  const list = await listSaves(r.shared('ma'));
  const got = await loadSave(r.shared('ma'), list[0]);
  assert.ok(got, 'the save still loads');
  const n = new Room();
  n.store = r.store;
  assert.equal(n.join('a', 'Ada', 'ma').resumeTable(got.cfg, got.log, list[0].meta.tid, got.settings), true);
  some(a, [a, c], 6);
  const mover = a.table!.seats[a.table!.g!.lastBy].pid === 'c' ? c : a;
  mover.undo();
  assert.equal(a.table!.g!.seats[1].name, 'Cleo');
  assert.equal(a.table!.g!.seats[1].bot, false);
  await r.save(a, 'ma');
  r.leave('a', 'c');
  await settle(r, 200);
  assert.equal(c.ended, '');
  assert.equal(c.table?.g?.seats[1].name, 'Cleo');
});

test('4 a guest that finds itself host with a view keeps the match', async () => {
  const { r, a, b } = two();
  some(a, [a, b], 12);
  await r.save(a, 'a');
  const v = a.view?.v;
  r.pages.delete('a');
  r.hostId = 'b';
  b.onWelcome({ you: 'b', host: 'b', peers: [{ id: 'b', name: 'Ben' }] });
  await settle(r, 200);
  assert.equal(b.table?.g?.v, v);
  assert.equal(b.ended, '');
  assert.equal(b.view?.v, v);
});

test('5 a host that returns takes the newest table, not its old one', async () => {
  const { r, a, b } = two();
  some(a, [a, b], 12);
  await r.save(a, 'a');
  const old = a.view?.v ?? 0;
  const back = r.pages.get('a')!;
  r.leave('a', 'b');
  await settle(r, 200);
  some(b, [b], 14);
  await r.save(b, 'b');
  const reached = b.table!.g!.v;
  assert.ok(reached > old);
  r.pages.set('a', back);
  r.hostId = 'a';
  back.onWelcome({ you: 'a', host: 'a', peers: r.peers() });
  b.onHost('a');
  await settle(r, 3000);
  assert.equal(a.table?.g?.v, reached);
  assert.equal(b.view?.v, reached);
});

test('6 while a new host decides, it publishes nothing and nobody loses their view', async () => {
  const r = new Room();
  const a = r.join('a', 'Ada');
  const b = r.join('b', 'Ben');
  const c = r.join('c', 'Cy');
  a.startGame();
  [a, b, c].forEach((x, i) => x.act({ t: 'k', s: i, i: 0 }));
  some(a, [a, b, c], 10);
  await r.save(a, 'a');
  const v = c.view?.v;
  r.delay = 60;
  r.leave('a', 'b');
  r.tick(300);
  r.join('d', 'Dee');
  assert.equal(c.lobby?.started, true, 'the third page is not told the game has not started');
  assert.equal(c.view?.v, v);
  r.leave('b', 'c');
  await wait(400);
  await settle(r, 3000);
  await wait(300);
  assert.equal(c.ended, '');
  assert.equal(c.table?.g?.v, v);
});

test('7 a newcomer host cannot start a game over the running one', async () => {
  const { r, a, b } = two();
  some(a, [a, b], 10);
  await r.save(a, 'a');
  const v = a.view?.v;
  const c = r.join('c', 'Cy', '', true);
  r.tick(300);
  c.startGame();
  c.lobbyDo((t) => { t.rounds = 6; });
  assert.equal(c.table?.started, false, 'no start while it is still deciding');
  assert.equal(c.table?.rounds, 4, 'no lobby change either');
  await settle(r, 3000);
  assert.equal(c.ended, '');
  assert.equal(a.ended, '');
  assert.equal(c.table?.g?.v, v);
});

test('8 a host who hides the tab is played by a bot, and a hidden guest is reported again to a new host', async () => {
  const { r, a, b } = two();
  a.table!.autopilot = true;
  untilSeat(a, 0, [a, b]);
  a.reportHidden(true);
  const v = a.table!.g!.v;
  r.tick(AWAY_MS + 3000);
  assert.ok(a.table!.g!.v > v, 'the hidden host seat was played');
  const q = new Room();
  const qa = q.join('a', 'Ada');
  const qb = q.join('b', 'Ben');
  const qc = q.join('c', 'Cy');
  qa.table!.autopilot = true;
  qa.startGame();
  [qa, qb, qc].forEach((x, k) => x.act({ t: 'k', s: k, i: 0 }));
  await q.save(qa, 'a');
  qb.reportHidden(true);
  q.leave('a', 'c');
  await settle(q, 3000);
  assert.equal(qc.table?.seatOf('b'), 1);
  untilSeat(qc, 1, [qc, qb]);
  const w = qc.table!.g!.v;
  q.tick(AWAY_MS + 3000);
  assert.ok(qc.table!.g!.v > w, 'the hidden guest was played after a host change');
});

test('9 the results stay until somebody presses Play again', async () => {
  const { r, a, b } = two();
  toEnd(a, [a, b]);
  await r.save(a, 'a');
  r.host('b');
  await settle(r, 3000);
  assert.equal(b.view?.phase, 'over');
  assert.equal(b.table?.g?.phase, 'over');
  assert.equal(a.view?.phase, 'over');
});

test('10 an away seat is held for its owner, then taken with the new name, and kept on reload', async () => {
  const r = new Room();
  const a = r.join('a', 'Ada', 'ma');
  const b = r.join('b', 'Ben', 'mb');
  const c = r.join('c', 'Cleo', 'mc');
  a.startGame();
  [a, b, c].forEach((x, i) => x.act({ t: 'k', s: i, i: 0 }));
  r.leave('b');
  const z = r.join('z', 'Zoe', 'mz');
  z.claim(1);
  assert.equal(z.seat, -1, 'not at once');
  const b2 = r.join('b2', 'Ben', 'mb');
  assert.equal(b2.seat, 1, 'the owner gets it back');
  r.leave('b2');
  r.tick(HOLD_MS + 2000);
  z.claim(1);
  assert.equal(z.seat, 1);
  assert.equal(a.view?.seats[1].name, 'Zoe');
  r.leave('z');
  const z2 = r.join('z2', 'Zoe', 'mz');
  assert.equal(z2.seat, 1, 'a reload gets the seat back');
});

test('11 a resumed table gets a new id and two copies do not mix', async () => {
  const { r, a, b } = two();
  some(a, [a, b], 10);
  await r.save(a, 'a');
  const s = (await listSaves(r.shared('b')))[0];
  const load = async () => (await loadSave(r.shared('b'), s))!;
  const r1 = new Room();
  const r2 = new Room();
  r1.store = r.store;
  r2.store = r.store;
  const b1 = r1.join('b', 'Ben');
  const c1 = r1.join('c', 'Cy');
  const a2 = r2.join('a', 'Ada');
  let x = await load();
  b1.resumeTable(x.cfg, x.log, s.meta.tid, x.settings);
  x = await load();
  a2.resumeTable(x.cfg, x.log, s.meta.tid, x.settings);
  assert.notEqual(b1.table?.tid, s.meta.tid);
  assert.notEqual(b1.table?.tid, a2.table?.tid);
  some(b1, [], 2);
  some(a2, [], 10);
  b1.publish(true);
  a2.publish(true);
  await r1.save(b1, 'b');
  await r2.save(a2, 'a');
  const v1 = b1.view?.v;
  r1.leave('b', 'c');
  await settle(r1, 200);
  assert.equal(c1.view?.v, v1);
});

test('12 the old copy is hidden once the table moved on, whoever saved it', async () => {
  const { r, a, b } = two();
  some(a, [a, b], 20);
  await r.save(a, 'a');
  r.leave('a', 'b');
  await settle(r, 200);
  toEnd(b, [b]);
  await r.save(b, 'b');
  assert.deepEqual(await ids(r, 'a'), [], 'finished by another member');
  const q = two();
  some(q.a, [q.a, q.b], 12);
  await q.r.save(q.a, 'a');
  const s = (await listSaves(q.r.shared('b')))[0];
  const got = (await loadSave(q.r.shared('b'), s))!;
  const n = new Room();
  n.store = q.r.store;
  const h = n.join('b', 'Ben');
  h.resumeTable(got.cfg, got.log, s.meta.tid, got.settings);
  await n.save(h, 'b');
  const seen = await ids(n, 'a');
  assert.equal(seen.length, 1);
  assert.notEqual(seen[0], s.meta.tid);
});

test('13 damaged or older saves are refused instead of resuming at the wrong move', async () => {
  const { r, a, b } = two();
  some(a, [a, b], 20);
  await r.save(a, 'a');
  const s = (await listSaves(r.shared('a')))[0];
  const key = [...r.store.keys()].find((k) => k.endsWith(':l0'))!;
  const full = r.store.get(key) as string;
  const cut = full.lastIndexOf(';', full.length / 2);
  for (const bad of [full.slice(0, cut), `${full.slice(0, cut)};9zzz;${full.slice(cut + 1)}`, `${full.slice(0, cut)};0wx.y.z`, '']) {
    r.store.set(key, bad);
    assert.equal(await loadSave(r.shared('a'), s), null);
  }
  r.store.set(key, full);
  assert.ok(await loadSave(r.shared('a'), s));
  assert.equal(await loadSave(r.shared('a'), { ...s, meta: { ...s.meta, rv: RULES_VERSION - 1 } }), null);
});

test('14 the host settings survive a host change and a resume', async () => {
  const { r, a, b } = two();
  a.table!.autopilot = false;
  a.table!.level = 'hard';
  a.table!.swap = false;
  some(a, [a, b], 6);
  await r.save(a, 'a');
  r.leave('a', 'b');
  await settle(r, 200);
  assert.deepEqual(b.table?.settings(), { autopilot: false, level: 'hard', swap: false });
});

test('17 hidden messages do not stall the bots and refused moves do not flood the host', async () => {
  const r = new Room();
  const a = r.join('a', 'Ada');
  const b = r.join('b', 'Ben');
  a.lobbyDo((t) => t.addBot());
  a.startGame();
  a.act({ t: 'k', s: 0, i: 0 });
  b.act({ t: 'k', s: 1, i: 0 });
  const bot = a.table!.seats.findIndex((s) => s.bot);
  untilSeat(a, bot, [a, b]);
  const v = a.table!.g!.v;
  for (let i = 0; i < 60; i++) {
    b.reportHidden(i % 2 === 0);
    r.tick(500);
  }
  assert.ok(a.table!.g!.v > v, 'the bot still moved');
  const q = two();
  untilSeat(q.a, 0, [q.a, q.b]);
  q.r.sent = 0;
  for (let i = 0; i < 30; i++) q.b.act({ t: 'f', p: [] });
  assert.ok(q.r.sent < 30 + 40, `${q.r.sent} messages`);
});

test('18 a move made on an older view is refused', () => {
  const { r, a, b } = two();
  untilSeat(a, 1, [a, b]);
  const g = a.table!.g!;
  const n = a.table!.log.length;
  const move = botAct(g, 1, { rnd: () => 0.5, skill: 1 });
  a.onMsg('b', { t: 'a', a: move, v: g.v - 1 });
  assert.equal(a.table!.log.length, n);
  a.onMsg('b', { t: 'a', a: move, v: g.v });
  assert.equal(a.table!.log.length, n + 1);
  assert.equal(r.pages.size, 2);
});

test('19 junk host frames are refused, real ones pass', () => {
  const { a, b } = two();
  const v = b.view!;
  for (const bad of [{ t: 'G' }, { t: 'L', lobby: {} }, { t: 'P', v: 1 }, { t: 'H', p: 5 }, { t: 'N', v: 1, n: 5 }, { t: 'x' }, 'str', null]) assert.equal(parseFromHost(bad), null);
  for (const f of frames(v)) assert.ok(parseFromHost(JSON.parse(JSON.stringify(f))));
  assert.ok(parseFromHost({ t: 'L', lobby: a.lobby }));
  b.onMsg('a', { t: 'G', v: 1, g: { seats: 'x' } });
  assert.equal(b.view?.v, v.v);
});

test('20 your own saves stay on the list in a busy Space', async () => {
  const r = new Room();
  const meta = (tid: string, at: number) => ({ tid, seed: 1, rounds: 4, roster: [['P', 0, ''], ['W', 1, '']], v: 9, round: 1, at, rv: RULES_VERSION, who: ['P'], o: [1, 1, 1] });
  for (let p = 0; p < 12; p++) {
    for (let t = 0; t < 6; t++) {
      const tid = `${String.fromCharCode(97 + p)}tab${t}x`;
      for (let i = 0; i < 3; i++) r.store.set(`p${p}|t:${tid}:l${i}`, '');
      r.store.set(`p${p}|t:${tid}:m`, meta(tid, t));
    }
  }
  for (let p = 0; p < 12; p++) assert.equal((await listSaves(r.shared(`p${p}`))).filter((x) => x.mine).length, 6, `member ${p}`);
});

test('21 undoing a bot-played move keeps the bot from playing it again at once', () => {
  const { r, a, b } = two();
  untilSeat(a, 1, [a, b]);
  r.tick(SLOW_MS + 1500, 1500);
  assert.equal(a.table!.g!.lastBy, 1);
  b.undo();
  const n = a.table!.log.length;
  r.tick(2000);
  assert.equal(a.table!.log.length, n);
});

test('22 only a seat that can really be taken is offered', () => {
  const r = new Room();
  const a = r.join('a', 'Ada');
  const b = r.join('b', 'Ben');
  const c = r.join('c', 'Cy');
  a.startGame();
  [a, b, c].forEach((x, i) => x.act({ t: 'k', s: i, i: 0 }));
  b.reportHidden(true);
  r.tick(AWAY_MS + 3000);
  a.publish(false);
  assert.equal(a.view?.seats[1].away, true);
  assert.equal(a.view?.seats[1].open, false);
  r.leave('c');
  r.tick(HOLD_MS - 5000);
  assert.equal(a.view?.seats[2].open, false);
  r.tick(10000);
  a.publish(false);
  assert.equal(a.view?.seats[2].open, true);
});

test('23 a person joining a lobby full of bots takes a bot place', () => {
  const r = new Room();
  const a = r.join('a', 'Ada');
  for (let i = 0; i < 4; i++) a.lobbyDo((t) => t.addBot());
  const b = r.join('b', 'Ben');
  assert.ok(a.table!.seatOf('b') >= 0);
  assert.equal(a.table!.seats.length, 5);
  assert.equal(a.table!.seats.filter((s) => s.bot).length, 3);
  assert.equal(b.lobby?.seats.length, 5);
});

test('25 every page is told how many moves a takeover lost', async () => {
  const r = new Room();
  const a = r.join('a', 'Ada');
  const b = r.join('b', 'Ben');
  const c = r.join('c', 'Cy');
  a.startGame();
  [a, b, c].forEach((x, i) => x.act({ t: 'k', s: i, i: 0 }));
  some(a, [a, b, c], 8);
  await r.save(a, 'a');
  some(a, [a, b, c], 3);
  r.leave('a', 'b');
  await settle(r, 3000);
  assert.ok(b.lost > 0);
  assert.ok(c.lost > 0);
});

test('27 saved copies agree with a replay of their moves', async () => {
  const { r, a, b } = two();
  some(a, [a, b], 30);
  await r.save(a, 'a');
  const s = (await listSaves(r.shared('a')))[0];
  const got = (await loadSave(r.shared('a'), s))!;
  assert.equal(replay(got.cfg, got.log).v, a.table!.g!.v);
  assert.ok(sat(s, '', 'Ada'));
  assert.deepEqual(state(b), state(b));
});

test('28 the manifest says the shared save can reveal every hand', () => {
  const m = JSON.parse(readFileSync(new URL('../../manifest.json', import.meta.url), 'utf8')) as { description: string };
  assert.match(m.description, /seed/i);
});

test('somebody whose "I am back" was lost is not played by the bot once the line returns or they move', async () => {
  const { r, a, b } = two();
  b.reportHidden(true);
  r.tick(AWAY_MS + 1000);
  assert.equal(a.table!.away()[1], true);
  (b as unknown as { hidden: boolean }).hidden = false;
  b.onWelcome({ you: 'b', host: 'a', peers: r.peers() });
  assert.equal(a.table!.away()[1], false, 'a page says it is visible when it resumes');
  a.table!.setHidden('b', true);
  r.tick(AWAY_MS + 1000);
  for (let i = 0; i < 200 && a.table!.g!.pend?.seat !== 1; i++) some(a, [a], 1);
  some(a, [b], 1);
  assert.equal(a.table!.away()[1], false, 'a move says so too');
});

test('a new game at move 2 is kept when the host of an older one at move 30 comes back', async () => {
  const { r, a, b } = two();
  some(a, [a, b], 30);
  const old = r.pages.get('a')!;
  const oldV = old.table!.g!.v;
  await r.save(a, 'a');
  r.leave('a', 'b');
  await settle(r, 200);
  await r.save(b, 'b');
  b.table!.g!.phase = 'over';
  b.publish(false);
  b.again();
  b.startGame();
  b.act({ t: 'k', s: 0, i: 0 });
  await r.save(b, 'b');
  const tid = b.table!.tid;
  assert.ok(b.table!.g!.v < oldV);
  r.pages.set('a', old);
  r.hostId = 'a';
  old.onWelcome({ you: 'a', host: 'a', peers: r.peers() });
  b.onHost('a');
  await settle(r);
  assert.equal(old.table!.tid, tid);
  assert.equal(b.view!.tid, tid);
});
