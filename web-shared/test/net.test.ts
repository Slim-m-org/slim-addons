import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { Net, type NetConfig, type NetStatus, type WsLike } from '../src/net.ts';

const CONFIG: NetConfig = { maxFrame: 4096, sendBudgetPerSec: 45, clipName: (name, max) => name.slice(0, max) };

class FakeWs implements WsLike {
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {}
  send(d: string): void { this.sent.push(d); }
  close(): void { this.closed = true; this.onclose?.(); }
  open(): void { this.onopen?.(); }
  feed(o: unknown): void { if (!this.closed) this.onmessage?.({ data: typeof o === 'string' ? o : JSON.stringify(o) }); }
}

let timersOn = false;
function setup(t: TestContext) {
  if (!timersOn) t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  timersOn = true;
  t.after(() => { timersOn = false; });
  const sockets: FakeWs[] = [];
  const events: string[] = [];
  const statuses: Array<[NetStatus, string]> = [];
  let now = 0;
  const net = new Net('ws://x/socket', 'TICKET', {
    onWelcome: (w) => events.push(`welcome:${w.you}:${w.host}:${w.peers.map((p) => p.name).join(',')}`),
    onJoin: (p) => events.push(`join:${p.id}`),
    onLeave: (id) => events.push(`leave:${id}`),
    onHost: (id) => events.push(`host:${id}`),
    onMsg: (from, d) => events.push(`msg:${from}:${JSON.stringify(d)}`),
    onStatus: (s, d) => statuses.push([s, d]),
    onSaved: (d) => events.push(`saved:${JSON.stringify(d)}`),
    onStored: (ok) => events.push(`stored:${ok}`),
  }, (url) => { const w = new FakeWs(url); sockets.push(w); return w; }, () => now, CONFIG);
  return { net, sockets, events, statuses, tick: (ms: number) => { now += ms; t.mock.timers.tick(ms); }, setNow: (n: number) => { now = n; } };
}

const welcome = { t: 'welcome', v: 1, you: 'me', host: 'me', room: 'r', max_players: 12, peers: [{ id: 'me', name: 'Ada' }, { id: 'p2', name: 'Bea' }], resume: 'RES' };

test('it says hello with the ticket and goes online on welcome', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  assert.deepEqual(JSON.parse(s.sockets[0].sent[0]), { t: 'hello', v: 1, ticket: 'TICKET' });
  s.sockets[0].feed(welcome);
  assert.equal(s.net.status, 'online');
  assert.deepEqual(s.events, ['welcome:me:me:Ada,Bea']);
  s.net.close();
});

test('join, leave, host and msg are passed on, and junk is ignored', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  s.sockets[0].feed(welcome);
  s.events.length = 0;
  const ws = s.sockets[0];
  ws.feed({ t: 'join', peer: { id: 'p3', name: 'Cy' } });
  ws.feed({ t: 'leave', id: 'p3' });
  ws.feed({ t: 'host', id: 'p2' });
  ws.feed({ t: 'msg', from: 'p2', d: { a: 1 } });
  for (const junk of ['not json', '[]', '5', 'null', { t: 'join' }, { t: 'join', peer: { id: 7 } }, { t: 'msg', d: 1 }, { t: 'leave', id: 'x'.repeat(200) }, { t: 'welcome', v: 1 }, { t: 'zzz' }]) ws.feed(junk);
  ws.onmessage?.({ data: new ArrayBuffer(4) });
  assert.deepEqual(s.events, ['join:p3', 'leave:p3', 'host:p2', 'msg:p2:{"a":1}']);
  s.net.close();
});

test('load and save go out as frames, and their answers are passed on', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  assert.equal(s.net.save({ sens: 1 }), false);
  s.sockets[0].feed(welcome);
  s.events.length = 0;
  s.net.load();
  s.net.save({ sens: 1 });
  assert.deepEqual(s.sockets[0].sent.slice(-2).map((x) => JSON.parse(x)), [{ t: 'load' }, { t: 'save', d: { sens: 1 } }]);
  for (const m of [{ t: 'saved', d: { sens: 2 } }, { t: 'saved', d: null }, { t: 'stored', ok: true }, { t: 'stored' }]) s.sockets[0].feed(m);
  assert.deepEqual(s.events, ['saved:{"sens":2}', 'saved:null', 'stored:true', 'stored:false']);
  s.net.close();
});

test('every bye reason has a plain message', (t) => {
  for (const r of ['bad_ticket', 'room_full', 'too_fast', 'too_slow', 'removed', 'module_off', 'replaced', 'going_away']) {
    const s = setup(t);
    s.net.connect();
    s.sockets[0].open();
    s.sockets[0].feed(welcome);
    s.sockets[0].feed({ t: 'bye', reason: r });
    assert.deepEqual(s.statuses.at(-1), ['closed', r]);
    s.net.close();
  }
});

test('a dropped connection resumes with the token, and gives up after the window', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  s.sockets[0].feed(welcome);
  s.sockets[0].close();
  assert.equal(s.net.status, 'reconnecting');
  s.tick(1000);
  assert.equal(s.sockets.length, 2);
  s.sockets[1].open();
  assert.deepEqual(JSON.parse(s.sockets[1].sent[0]), { t: 'hello', v: 1, resume: 'RES' });
  s.sockets[1].feed(welcome);
  assert.equal(s.net.status, 'online');

  s.sockets[1].close();
  for (let i = 0; i < 40 && s.net.status === 'reconnecting'; i++) {
    s.tick(1000);
    s.sockets.at(-1)!.close();
  }
  assert.equal(s.net.status, 'closed');
  assert.match(s.statuses.at(-1)![1], /connection was lost/);
  s.net.close();
});

test('a resumed socket that never answers is closed and retried, then given up on', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  s.sockets[0].feed(welcome);
  s.sockets[0].close();
  s.tick(1000);
  assert.equal(s.sockets.length, 2);
  s.sockets[1].open();
  s.tick(10000);
  s.tick(1000);
  assert.equal(s.sockets.length, 3, 'a new socket was tried');
  for (let i = 0; i < 60 && s.net.status === 'reconnecting'; i++) s.tick(5000);
  assert.equal(s.net.status, 'closed');
  s.net.close();
});

test('a resumed socket that answers in time is left alone', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  s.sockets[0].feed(welcome);
  s.sockets[0].close();
  s.tick(1000);
  s.sockets[1].open();
  s.tick(5000);
  s.sockets[1].feed(welcome);
  s.tick(30000);
  assert.equal(s.sockets.length, 2);
  assert.equal(s.net.status, 'online');
  s.net.close();
});

test('a socket that closes before the first welcome is tried again with the same ticket', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].close();
  assert.equal(s.net.status, 'connecting');
  s.tick(1000);
  assert.equal(s.sockets.length, 2);
  s.sockets[1].open();
  assert.deepEqual(JSON.parse(s.sockets[1].sent[0]), { t: 'hello', v: 1, ticket: 'TICKET' });
  s.sockets[1].feed(welcome);
  assert.equal(s.net.status, 'online');
  s.net.close();
});

test('a too_slow bye before the first welcome is tried again', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].feed({ t: 'bye', reason: 'too_slow' });
  assert.notEqual(s.net.status, 'closed');
  s.tick(1000);
  assert.equal(s.sockets.length, 2);
  s.sockets[1].open();
  s.sockets[1].feed(welcome);
  assert.equal(s.net.status, 'online');
  s.net.close();
});

test('three failures before the first welcome end in a plain failure', (t) => {
  const s = setup(t);
  s.net.connect();
  for (let i = 0; i < 3; i++) {
    s.sockets[i].close();
    s.tick(1000);
  }
  assert.equal(s.sockets.length, 3);
  assert.deepEqual(s.statuses.at(-1), ['closed', 'Could not reach the game server.']);
  s.net.close();
});

test('no retry starts more than 100 seconds after connect', (t) => {
  const s = setup(t);
  s.net.connect();
  s.tick(101000);
  s.sockets[0].close();
  assert.deepEqual(s.statuses.at(-1), ['closed', 'Could not reach the game server.']);
  assert.equal(s.sockets.length, 1);
  s.net.close();
});

test('a retry answered with bad_ticket says the server could not be reached', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].close();
  s.tick(1000);
  s.sockets[1].feed({ t: 'bye', reason: 'bad_ticket' });
  assert.deepEqual(s.statuses.at(-1), ['closed', 'Could not reach the game server.']);
  s.net.close();
});

test('a too_slow bye after a welcome stays final', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  s.sockets[0].feed(welcome);
  s.sockets[0].feed({ t: 'bye', reason: 'too_slow' });
  assert.equal(s.net.status, 'closed');
  s.tick(5000);
  assert.equal(s.sockets.length, 1);
  s.net.close();
});

test('sending is capped well under 60 a second and frames over the limit are dropped', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  s.sockets[0].feed(welcome);
  const ws = s.sockets[0];
  ws.sent.length = 0;
  let accepted = 0;
  for (let i = 0; i < 300; i++) if (s.net.send('all', '{"t":"s"}')) accepted++;
  assert.ok(accepted <= 60, `burst ${accepted}`);
  s.tick(1000);
  let second = 0;
  for (let i = 0; i < 300; i++) if (s.net.send('host', '{"t":"s"}')) second++;
  assert.ok(second <= 60 && second >= 40, `per second ${second}`);
  s.tick(5000);
  assert.equal(s.net.send('all', JSON.stringify('x'.repeat(5000))), false);
  assert.ok(s.net.dropped > 0);
  assert.ok(ws.sent.every((f) => f.length <= 4096));
  s.net.close();
});

test('a send frame carries the target and payload untouched', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  s.sockets[0].feed(welcome);
  s.net.send('peer"x', '{"a":[1,2]}');
  assert.deepEqual(JSON.parse(s.sockets[0].sent.at(-1)!), { t: 'send', to: 'peer"x', d: { a: [1, 2] } });
  s.net.close();
});

test('ping is answered with a round trip time', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  s.sockets[0].feed(welcome);
  s.tick(2000);
  const ping = JSON.parse(s.sockets[0].sent.at(-1)!);
  assert.equal(ping.t, 'ping');
  s.tick(37);
  s.sockets[0].feed({ t: 'pong', n: ping.n });
  assert.equal(s.net.rttMs, 37);
  s.net.close();
});

test('a slow answer to a reconnect gets its own time after a slow connect', (t) => {
  const s = setup(t);
  s.net.connect();
  s.sockets[0].open();
  s.sockets[0].feed(welcome);
  s.sockets[0].close();
  s.tick(1000);
  s.tick(3000);
  s.sockets[1].open();
  s.tick(8000);
  assert.equal(s.sockets[1].closed, false, 'the socket is still open while the relay is answering');
  s.sockets[1].feed(welcome);
  assert.equal(s.net.status, 'online');
  s.net.close();
});
