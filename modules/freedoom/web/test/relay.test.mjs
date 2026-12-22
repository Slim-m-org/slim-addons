// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { leaveApp } from '../../../../web-shared/src/leave.js';
import { frameText, openRelay, socketAddress } from '../src/relay.js';

class FakeSocket {
  static last = null;
  constructor(url) {
    this.url = url;
    this.sent = [];
    this.readyState = 0;
    FakeSocket.last = this;
    queueMicrotask(() => {
      this.readyState = 1;
      this.onopen?.();
    });
  }
  send(text) {
    this.sent.push(JSON.parse(text));
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  say(frame) {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }
}

const hash = `#t=abc&s=${encodeURIComponent('ws://127.0.0.1:8787/web-apps/socket')}&theme=dark`;
const tick = () => new Promise((r) => setTimeout(r, 5));

test('the socket address is only taken from the server the page came from', () => {
  assert.equal(socketAddress(hash, '127.0.0.1:8787'), 'ws://127.0.0.1:8787/web-apps/socket');
  assert.equal(socketAddress(hash, 'evil.example'), null);
  assert.equal(socketAddress('#s=javascript:alert(1)', 'x'), null);
  assert.equal(socketAddress('', 'x'), null);
});

test('a frame over the relay limit is refused before it leaves the page', () => {
  assert.throws(() => frameText({ d: 'x'.repeat(5000) }), /too large/);
  assert.equal(frameText({ t: 'ping', n: 1 }), '{"t":"ping","n":1}');
});

test('the page says hello, then keeps and loads its saved value', async () => {
  const relay = openRelay({ hash, host: '127.0.0.1:8787', WebSocketImpl: FakeSocket, on: {} });
  await tick();
  const s = FakeSocket.last;
  assert.deepEqual(s.sent[0], { t: 'hello', v: 1, ticket: 'abc' });
  s.say({ t: 'welcome', v: 1, you: 'p1', host: 'p1', peers: [{ id: 'p1', name: 'Ada' }], resume: 'r', store: { max_value_bytes: 2048 } });
  assert.equal(relay.ready, true);
  const loading = relay.load();
  assert.deepEqual(s.sent.at(-1), { t: 'load' });
  s.say({ t: 'saved', d: { volume: 0.5 } });
  assert.deepEqual(await loading, { volume: 0.5 });
  const saving = relay.save({ volume: 1 });
  s.say({ t: 'stored', ok: true });
  assert.equal(await saving, true);
});

test('store calls carry an id and come back to the right caller', async () => {
  const relay = openRelay({ hash, host: '127.0.0.1:8787', WebSocketImpl: FakeSocket, on: {} });
  await tick();
  const s = FakeSocket.last;
  s.say({ t: 'welcome', v: 1, you: 'p1', host: 'p1', peers: [], resume: 'r', store: { max_value_bytes: 2048 } });
  const a = relay.storeSet('k', 'one');
  const b = relay.storeGet('k');
  const [first, second] = s.sent.slice(-2);
  s.say({ t: 'store', id: second.id, ok: true, d: 'one', ver: 1 });
  s.say({ t: 'store', id: first.id, ok: true, ver: 1 });
  assert.equal(await a, true);
  assert.equal(await b, 'one');
});

test('a relay with no store answers as if there is nothing, and so does no relay at all', async () => {
  const relay = openRelay({ hash, host: '127.0.0.1:8787', WebSocketImpl: FakeSocket, on: {} });
  await tick();
  FakeSocket.last.say({ t: 'welcome', v: 1, you: 'p1', host: 'p1', peers: [], resume: 'r' });
  assert.equal(await relay.storeGet('k'), null);
  assert.equal(relay.storeLimits, null);
  const alone = openRelay({ hash: '', host: 'x', on: {} });
  assert.equal(alone.available, false);
  assert.equal(await alone.load(), null);
  assert.equal(await alone.save({}), false);
});

test('the page yields when told and learns when it is host', async () => {
  const frames = [];
  const relay = openRelay({ hash, host: '127.0.0.1:8787', WebSocketImpl: FakeSocket, on: { frame: (f) => frames.push(f.t) } });
  await tick();
  const s = FakeSocket.last;
  s.say({ t: 'welcome', v: 1, you: 'p1', host: 'p2', peers: [], resume: 'r' });
  assert.equal(relay.isHost, false);
  s.say({ t: 'host', id: 'p1' });
  assert.equal(relay.isHost, true);
  relay.send({ t: 'yield' });
  assert.deepEqual(s.sent.at(-1), { t: 'yield' });
  assert.deepEqual(frames, ['welcome', 'host']);
});

test('leaving asks the app to close the page, or closes it when there is no app', async () => {
  const sent = [];
  const keep = { window: globalThis.window, parent: globalThis.parent, close: globalThis.close };
  const me = globalThis;
  try {
    me.window = me;
    me.parent = { postMessage: (m, to) => sent.push([m, to]) };
    let stuck = 0;
    leaveApp(() => stuck++);
    assert.deepEqual(sent, [['slimm:leave', '*']]);
    await new Promise((r) => setTimeout(r, 800));
    assert.equal(stuck, 1);
    me.parent = me;
    let closed = 0;
    me.close = () => closed++;
    leaveApp();
    assert.equal(closed, 1);
  } finally {
    me.window = keep.window;
    me.parent = keep.parent;
    me.close = keep.close;
  }
});

test('other people in the room join, leave and talk without touching what this page saves or loads', async () => {
  const relay = openRelay({ hash, host: '127.0.0.1:8787', WebSocketImpl: FakeSocket, on: {} });
  await tick();
  const s = FakeSocket.last;
  s.say({ t: 'welcome', v: 1, you: 'p1', host: 'p1', peers: [{ id: 'p1', name: 'Ada' }], resume: 'r', store: { max_value_bytes: 2048 } });
  const loading = relay.load();
  s.say({ t: 'join', peer: { id: 'p2', name: 'Bo' } });
  s.say({ t: 'msg', from: 'p2', d: { volume: 9 } });
  s.say({ t: 'host', id: 'p2' });
  s.say({ t: 'leave', id: 'p2' });
  s.say({ t: 'saved', d: { volume: 0.2 } });
  assert.deepEqual(await loading, { volume: 0.2 });
  assert.deepEqual(relay.peers.map((p) => p.id), ['p1']);
  assert.equal(relay.isHost, false);
});

async function firstSocketFails(how) {
  const sockets = [];
  class Counting extends FakeSocket {
    constructor(url) {
      super(url);
      sockets.push(this);
    }
  }
  const ended = [];
  const relay = openRelay({ hash, host: '127.0.0.1:8787', WebSocketImpl: Counting, on: { end: (t) => ended.push(t) } });
  await tick();
  how(sockets[0]);
  return { relay, sockets, ended };
}

test('a too_slow bye before the first welcome opens the socket again with the same ticket', async (t) => {
  const { relay, sockets, ended } = await firstSocketFails((s) => s.say({ t: 'bye', reason: 'too_slow' }));
  assert.deepEqual(ended, []);
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal(sockets.length, 2);
  assert.deepEqual(sockets[1].sent[0], { t: 'hello', v: 1, ticket: 'abc' });
  sockets[1].say({ t: 'welcome', v: 1, you: 'p1', host: 'p1', peers: [], resume: 'r' });
  assert.equal(relay.ready, true);
  relay.close();
});

test('a socket that closes before the first welcome is tried again, and three failures end the page', async () => {
  const { relay, sockets, ended } = await firstSocketFails((s) => s.close());
  for (let i = 1; i < 3; i++) {
    await new Promise((r) => setTimeout(r, 1100));
    assert.equal(sockets.length, i + 1);
    await tick();
    sockets[i].close();
  }
  assert.equal(ended.length, 1);
  relay.close();
});

test('a too_slow bye after a welcome stays final', async () => {
  const { relay, sockets, ended } = await firstSocketFails((s) => {
    s.say({ t: 'welcome', v: 1, you: 'p1', host: 'p1', peers: [], resume: 'r' });
    s.say({ t: 'bye', reason: 'too_slow' });
  });
  assert.equal(ended.length, 1);
  assert.equal(sockets.length, 1);
  relay.close();
});
