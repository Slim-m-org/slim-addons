import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { startServer } from '../../modules/_template/web/dev/server.mjs';
import { createStore } from '../src/store.js';

// The dev relay serves a page it hashes into the ticket; any file will do for a store test.
const PAGE = fileURLToPath(import.meta.url);

async function rig(opts = {}) {
  const server = startServer({ app: PAGE, ...opts });
  const port = await server.listen(0);
  const sockets = [];
  async function join(user) {
    const { ticket } = await (await fetch(`http://127.0.0.1:${port}/sessions?user=${user}&name=${user}`)).json();
    const ws = new WebSocket(`ws://127.0.0.1:${port}/web-apps/socket`);
    sockets.push(ws);
    const store = createStore((frame) => ws.send(JSON.stringify(frame)));
    ws.onclose = () => store.closed();
    await new Promise((ready) => {
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 1, ticket }));
      ws.onmessage = ({ data }) => {
        const frame = JSON.parse(data);
        store.receive(frame);
        if (frame.t === 'welcome') ready();
      };
    });
    return { store, ws };
  }
  const close = async () => {
    for (const ws of sockets) ws.close();
    await server.close();
  };
  return { join, close };
}

const code = (wanted) => (e) => e.code === wanted;

test('private values come back, and only to their own member', async () => {
  const r = await rig();
  const [ann, bo] = [await r.join('ann'), await r.join('bo')];
  assert.deepEqual(await ann.store.get('settings'), { value: null, version: 0 });
  await ann.store.set('settings', { volume: 0.5 });
  assert.deepEqual((await ann.store.get('settings')).value, { volume: 0.5 });
  assert.deepEqual(await ann.store.keys(), ['settings']);
  assert.equal((await bo.store.get('settings')).value, null);
  assert.equal((await ann.store.shared.get('settings')).value, null);
  await ann.store.delete('settings');
  assert.deepEqual(await ann.store.keys(), []);
  await r.close();
});

test('the shared half lists everyone, past one page', async () => {
  const r = await rig();
  const [ann, bo] = [await r.join('ann'), await r.join('bo')];
  for (let n = 0; n < 30; n++) {
    await ann.store.shared.set(`level:${n}`, n);
    await bo.store.shared.set(`level:${n}`, n);
  }
  await bo.store.shared.set('other', 1);
  const found = await ann.store.shared.list({ prefix: 'level:' });
  assert.equal(found.length, 60);
  assert.equal(found.filter((e) => e.mine).length, 30);
  assert.equal(new Set(found.map((e) => e.by)).size, 2);
  const one = await ann.store.shared.list({ key: 'level:7' });
  assert.deepEqual(one.map((e) => e.name), ['ann', 'bo']);
  await r.close();
});

test('update starts again from what another window wrote', async () => {
  const r = await rig();
  const { store } = await r.join('ann');
  await store.set('n', 1);
  let calls = 0;
  const end = await store.update('n', (old) => {
    if (calls++ === 0) store.set('n', 10);
    return old + 1;
  });
  assert.equal(calls, 2);
  assert.equal(end.value, 11);
  await r.close();
});

test('refusals carry the name the server gives them', async () => {
  const r = await rig({ shared: false });
  const { store } = await r.join('ann');
  await assert.rejects(store.set('big', 'x'.repeat(2047)), code('too_big'));
  await assert.rejects(store.set('huge', 'x'.repeat(9000)), code('too_big'));
  await assert.rejects(store.set('a b', 1), code('bad_key'));
  await assert.rejects(store.shared.set('k', 1), code('not_shared'));
  await assert.rejects(store.set('k', 1, { version: 5 }), code('changed'));
  assert.deepEqual(await store.keys(), []);
  await r.close();
});

test('a server with no store says so at once instead of hanging', async () => {
  const r = await rig({ store: false });
  const { store } = await r.join('ann');
  assert.equal(store.limits, null);
  await assert.rejects(store.get('k'), code('unavailable'));
  await r.close();
});

test('a request in flight fails when the connection closes', async () => {
  const r = await rig();
  const { store, ws } = await r.join('ann');
  const asked = store.get('k');
  ws.close();
  await assert.rejects(asked, code('unavailable'));
  await r.close();
});
