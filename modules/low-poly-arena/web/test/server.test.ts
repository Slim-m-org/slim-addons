import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { startServer } from '../dev/server.mjs';

const APP = new URL('../dist/app.html', import.meta.url).pathname;

interface Msg { t: string; [k: string]: unknown }

class Client {
  ws: WebSocket;
  inbox: Msg[] = [];
  closed = false;
  you = '';
  resume = '';
  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.onmessage = (e) => this.inbox.push(JSON.parse(String(e.data)));
    this.ws.onclose = () => { this.closed = true; };
  }
  opened(): Promise<void> { return new Promise((ok) => { this.ws.onopen = () => ok(); }); }
  send(o: unknown): void { this.ws.send(JSON.stringify(o)); }
  async next(pred: (m: Msg) => boolean = () => true, ms = 2000): Promise<Msg> {
    const end = Date.now() + ms;
    for (;;) {
      const i = this.inbox.findIndex(pred);
      if (i >= 0) return this.inbox.splice(i, 1)[0];
      if (Date.now() > end) throw new Error(`timeout; inbox ${JSON.stringify(this.inbox)}`);
      await new Promise((r) => setTimeout(r, 5));
    }
  }
  async quiet(ms = 150): Promise<void> { await new Promise((r) => setTimeout(r, ms)); }
}

async function rig(max = 12, hostDropMs = 150) {
  const srv = startServer({ app: APP, max, hostDropMs });
  const port = await srv.listen(0);
  const base = `http://127.0.0.1:${port}`;
  const session = async (room: string, user: string, name = user): Promise<{ ticket: string }> => (await fetch(`${base}/sessions?room=${room}&user=${user}&name=${name}`)).json();
  const join = async (room: string, user: string, name = user): Promise<Client> => {
    const { ticket } = await session(room, user, name);
    const c = new Client(`ws://127.0.0.1:${port}/web-apps/socket`);
    await c.opened();
    c.send({ t: 'hello', v: 1, ticket });
    const w = await c.next((m) => m.t === 'welcome' || m.t === 'bye');
    if (w.t === 'welcome') { c.you = w.you as string; c.resume = w.resume as string; }
    c.inbox.unshift(w);
    return c;
  };
  return { srv, port, base, session, join };
}

test('the page is served under the exact policy and only at its hash', async () => {
  const r = await rig();
  const sha = createHash('sha256').update(readFileSync(APP)).digest('hex');
  const res = await fetch(`${r.base}/web-apps/low-poly-arena/${sha}`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-security-policy'), `sandbox allow-scripts allow-pointer-lock; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:; connect-src ws://127.0.0.1:${r.port}; form-action 'none'; base-uri 'none'; webrtc 'block'`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.match(res.headers.get('cache-control')!, /immutable/);
  assert.equal((await fetch(`${r.base}/web-apps/low-poly-arena/${'0'.repeat(64)}`)).status, 404);
  await r.srv.close();
});

test('a ticket works once; welcome lists the peers and names the host', async () => {
  const r = await rig();
  const { ticket } = await r.session('a', 'u1', 'Ada');
  const c1 = new Client(`ws://127.0.0.1:${r.port}/web-apps/socket`);
  await c1.opened();
  c1.send({ t: 'hello', v: 1, ticket });
  const w = await c1.next((m) => m.t === 'welcome');
  assert.equal(w.host, w.you);
  assert.deepEqual((w.peers as Array<{ name: string }>).map((p) => p.name), ['Ada']);
  assert.equal(w.max_players, 12);
  const c2 = new Client(`ws://127.0.0.1:${r.port}/web-apps/socket`);
  await c2.opened();
  c2.send({ t: 'hello', v: 1, ticket });
  assert.equal((await c2.next()).reason, 'bad_ticket');
  await r.srv.close();
});

test('send routes to all, to the host, to a peer, and the host reaches itself', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1', 'Ada');
  const b = await r.join('rm', 'u2', 'Bea');
  const c = await r.join('rm', 'u3', 'Cy');
  await a.next((m) => m.t === 'welcome');
  await a.next((m) => m.t === 'join');
  await a.next((m) => m.t === 'join');
  await b.next((m) => m.t === 'welcome');
  await b.next((m) => m.t === 'join');
  await c.next((m) => m.t === 'welcome');
  b.send({ t: 'send', to: 'all', d: { k: 1 } });
  assert.deepEqual((await a.next((m) => m.t === 'msg')).d, { k: 1 });
  assert.deepEqual((await c.next((m) => m.t === 'msg')).d, { k: 1 });
  await b.quiet();
  assert.equal(b.inbox.filter((m) => m.t === 'msg').length, 0, 'all excludes the sender');
  c.send({ t: 'send', to: 'host', d: 'to-host' });
  const got = await a.next((m) => m.t === 'msg');
  assert.equal(got.from, c.you);
  a.send({ t: 'send', to: 'host', d: 'self' });
  assert.equal((await a.next((m) => m.t === 'msg')).d, 'self');
  a.send({ t: 'send', to: b.you, d: 'direct' });
  assert.equal((await b.next((m) => m.t === 'msg')).d, 'direct');
  await c.quiet();
  assert.equal(c.inbox.filter((m) => m.t === 'msg').length, 0);
  b.send({ t: 'ping', n: 7 });
  assert.equal((await b.next((m) => m.t === 'pong')).n, 7);
  await r.srv.close();
});

test('the host role moves to the next longest peer when the host leaves', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1');
  const b = await r.join('rm', 'u2');
  const c = await r.join('rm', 'u3');
  await b.next((m) => m.t === 'welcome');
  await c.next((m) => m.t === 'welcome');
  a.ws.close();
  assert.equal((await b.next((m) => m.t === 'host')).id, b.you);
  assert.equal((await c.next((m) => m.t === 'host')).id, b.you);
  await r.srv.close();
});

test('a dropped peer can resume with the same id and others see no leave', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1');
  const b = await r.join('rm', 'u2');
  await b.next((m) => m.t === 'welcome');
  await a.next((m) => m.t === 'join');
  await fetch(`${r.base}/admin/drop?user=u2`);
  await b.quiet(100);
  await a.quiet(300);
  assert.equal(a.inbox.filter((m) => m.t === 'leave').length, 0);
  const b2 = new Client(`ws://127.0.0.1:${r.port}/web-apps/socket`);
  await b2.opened();
  b2.send({ t: 'hello', v: 1, resume: b.resume });
  const w = await b2.next((m) => m.t === 'welcome');
  assert.equal(w.you, b.you);
  assert.equal(w.host, a.you);
  const bad = new Client(`ws://127.0.0.1:${r.port}/web-apps/socket`);
  await bad.opened();
  bad.send({ t: 'hello', v: 1, resume: 'nope' });
  assert.equal((await bad.next()).reason, 'bad_ticket');
  await r.srv.close();
});

test('when the host drops, the host role moves after a short wait and the host comes back as a guest', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1');
  const b = await r.join('rm', 'u2');
  await b.next((m) => m.t === 'welcome');
  await fetch(`${r.base}/admin/drop?user=u1`);
  assert.equal((await b.next((m) => m.t === 'host')).id, b.you);
  const a2 = new Client(`ws://127.0.0.1:${r.port}/web-apps/socket`);
  await a2.opened();
  a2.send({ t: 'hello', v: 1, resume: a.resume });
  assert.equal((await a2.next((m) => m.t === 'welcome')).host, b.you);
  await r.srv.close();
});

test('a host that resumes within the wait keeps the role, and a lone dropped host stays host', async () => {
  const r = await rig(12, 400);
  const a = await r.join('rm', 'u1');
  const b = await r.join('rm', 'u2');
  await b.next((m) => m.t === 'welcome');
  await fetch(`${r.base}/admin/drop?user=u1`);
  const a2 = new Client(`ws://127.0.0.1:${r.port}/web-apps/socket`);
  await a2.opened();
  a2.send({ t: 'hello', v: 1, resume: a.resume });
  assert.equal((await a2.next((m) => m.t === 'welcome')).host, a.you);
  await b.quiet(600);
  assert.ok(!b.inbox.some((m) => m.t === 'host'), 'no handover happened');
  const lone = await rig(12, 100);
  const x = await lone.join('solo', 'u1');
  await fetch(`${lone.base}/admin/drop?user=u1`);
  await x.quiet(300);
  const x2 = new Client(`ws://127.0.0.1:${lone.port}/web-apps/socket`);
  await x2.opened();
  x2.send({ t: 'hello', v: 1, resume: x.resume });
  assert.equal((await x2.next((m) => m.t === 'welcome')).host, x.you);
  await r.srv.close();
  await lone.srv.close();
});

test('yield hands the role to the longest-present other, passes over yielded peers, and off does not take it back', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1');
  const b = await r.join('rm', 'u2');
  const c = await r.join('rm', 'u3');
  for (const x of [a, b, c]) await x.next((m) => m.t === 'welcome');
  a.send({ t: 'yield' });
  assert.equal((await b.next((m) => m.t === 'host')).id, b.you);
  assert.equal((await c.next((m) => m.t === 'host')).id, b.you);
  b.send({ t: 'yield' });
  assert.equal((await c.next((m) => m.t === 'host')).id, c.you, 'a has yielded, so c is next');
  a.send({ t: 'yield', off: true });
  await a.quiet(150);
  assert.ok(!a.inbox.some((m) => m.t === 'host' && m.id === a.you), 'off does not take the role back');
  c.send({ t: 'yield' });
  assert.equal((await a.next((m) => m.t === 'host' && m.id === a.you)).id, a.you, 'the one who is not yielded takes over');
  await r.srv.close();
});

test('yield with no other live peer changes nothing', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1');
  await a.next((m) => m.t === 'welcome');
  a.send({ t: 'yield' });
  await a.quiet(200);
  assert.ok(!a.inbox.some((m) => m.t === 'host'));
  const b = await r.join('rm', 'u2');
  assert.equal((await b.next((m) => m.t === 'welcome')).host, a.you);
  await r.srv.close();
});

test('a newer connection for the same user replaces the older', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1');
  await a.next((m) => m.t === 'welcome');
  await r.join('rm', 'u1');
  assert.equal((await a.next((m) => m.t === 'bye')).reason, 'replaced');
  await r.srv.close();
});

test('a full room is refused with room_full', async () => {
  const r = await rig(2);
  await r.join('rm', 'u1');
  await r.join('rm', 'u2');
  const c = await r.join('rm', 'u3');
  assert.equal((await c.next((m) => m.t === 'bye')).reason, 'room_full');
  await r.srv.close();
});

test('sending faster than 60 a second is cut off with too_fast', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1');
  await a.next((m) => m.t === 'welcome');
  for (let i = 0; i < 400; i++) a.send({ t: 'send', to: 'all', d: i });
  assert.equal((await a.next((m) => m.t === 'bye')).reason, 'too_fast');
  assert.ok(r.srv.stats.rateKicks >= 1);
  await r.srv.close();
});

test('a frame over 4096 bytes closes the connection', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1');
  await a.next((m) => m.t === 'welcome');
  a.send({ t: 'send', to: 'all', d: 'x'.repeat(5000) });
  await a.quiet(300);
  assert.ok(a.closed);
  assert.equal(r.srv.stats.sizeKicks, 1);
  await r.srv.close();
});

test('removing a user closes with the requested reason', async () => {
  const r = await rig();
  const a = await r.join('rm', 'u1');
  await a.next((m) => m.t === 'welcome');
  await fetch(`${r.base}/admin/bye?user=u1&reason=module_off`);
  assert.equal((await a.next((m) => m.t === 'bye')).reason, 'module_off');
  await r.srv.close();
});
