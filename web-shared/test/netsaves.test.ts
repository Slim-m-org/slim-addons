import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Net, type WsLike } from '../src/net.ts';

const none = () => undefined;

test('each load and save gets its own answer, in the order the server gives them', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const ws: WsLike = { onopen: null, onmessage: null, onclose: null, onerror: null, send: none, close: () => ws.onclose?.() };
  const net = new Net('wss://relay.invalid', 't', { onWelcome: none, onJoin: none, onLeave: none, onHost: none, onMsg: none, onStatus: none }, () => ws, () => now, { maxFrame: 4096, sendBudgetPerSec: 30, clipName: (n) => n });
  const got: unknown[] = [];
  let now = 0;
  const say = (o: unknown) => ws.onmessage?.({ data: JSON.stringify(o) });
  net.connect();
  net.load((a) => got.push(['load', a]));
  assert.deepEqual(got.splice(0), [['load', { ok: false }]], 'not sent is answered at once');
  say({ t: 'welcome', you: 'a', host: 'a', peers: [], resume: 'r' });
  net.load((a) => got.push(['load', a]));
  net.save({ a: 1 }, (ok) => got.push(['save', ok]));
  net.load((a) => got.push(['second', a]));
  say({ t: 'stored', ok: false });
  say({ t: 'stored', ok: true });
  say({ t: 'saved', d: { a: 1 } });
  assert.deepEqual(got.splice(0), [['load', { ok: false }], ['save', true], ['second', { ok: true, value: { a: 1 } }]]);
  net.load((a) => got.push(['lost', a]));
  now += 10001;
  net.load((a) => got.push(['next', a]));
  say({ t: 'saved', d: 7 });
  assert.deepEqual(got.splice(0), [['next', { ok: true, value: 7 }]], 'a request nothing answered does not take the next answer');
  net.save({ a: 2 }, (ok) => got.push(['save', ok]));
  ws.onclose?.();
  assert.deepEqual(got, [['save', false]], 'a lost socket answers what was waiting');
  net.close();
});
