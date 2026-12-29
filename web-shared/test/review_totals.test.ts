import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Net, type WsLike } from '../src/net.ts';
import { PrefsStore } from '../src/prefsstore.ts';

interface P { sfx: number; music: number }
interface S { games: number }
class Totals extends PrefsStore<P, S> {
  addGame(): void { this.count((s) => ({ games: s.games + 1 })); }
}
const clean = (raw: unknown) => {
  const o = raw as { p?: Partial<P>; t?: Partial<S> };
  return { prefs: o.p ?? {}, stats: o.t ?? {} };
};

// One server for any number of pages; `mute()` keeps the write and loses its answer.
function world(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let held: unknown = { v: 1, p: { sfx: 0.2, music: 0 }, t: { games: 40 } };
  let lossy = false;
  let loads = 0;
  const page = () => {
    let live: WsLike;
    const store = new Totals(() => undefined, { sfx: 0.8, music: 0.5 }, { games: 0 }, clean);
    const none = () => undefined;
    const open = (): WsLike => {
      const ws: WsLike = {
        onopen: null, onmessage: null, onclose: null, onerror: null, close: none,
        send: (text) => {
          const say = (o: unknown) => { setTimeout(() => ws === live && ws.onmessage?.({ data: JSON.stringify(o) }), 5); };
          const f = JSON.parse(text) as { t: string; d?: unknown };
          if (f.t === 'hello') say({ t: 'welcome', v: 1, you: 'a', host: 'a', peers: [{ id: 'a', name: 'Ann' }], resume: 'r', max_players: 8 });
          if (f.t === 'load') { loads++; say({ t: 'saved', d: held }); }
          if (f.t === 'save') { held = f.d; if (!lossy) say({ t: 'stored', ok: true }); }
        },
      };
      live = ws;
      return ws;
    };
    const net = new Net('wss://relay.invalid', 't', {
      onWelcome: () => { void store.attach(net); },
      onJoin: none, onLeave: none, onHost: none, onMsg: none, onStatus: none,
    }, open, () => 0, { maxFrame: 4096, sendBudgetPerSec: 30, clipName: (n) => n });
    net.connect();
    live!.onopen?.();
    t.mock.timers.tick(10);
    t.mock.timers.tick(10);
    t.after(() => net.close());
    return { store, drop: () => { live.onclose?.(); for (let i = 0; i < 20; i++) t.mock.timers.tick(500); live.onopen?.(); } };
  };
  return { page, loads: () => loads, held: () => held as { p: P; t: S }, mute: (on: boolean) => { lossy = on; }, tick: (ms: number) => { for (let i = 0; i < ms; i += 500) t.mock.timers.tick(500); } };
}

test('control: one game is counted once', (t) => {
  const w = world(t);
  const a = w.page();
  assert.equal(a.store.stats.games, 40);
  a.store.addGame();
  w.tick(5000);
  assert.equal(w.held().t.games, 41);
});

test('a game whose save arrived but whose answer was lost with the connection is counted once', (t) => {
  const w = world(t);
  const a = w.page();
  a.store.addGame();
  w.mute(true);
  void a.store.flush();
  assert.equal(w.held().t.games, 41, 'the server has it');
  w.mute(false);
  a.drop();
  w.tick(10);
  w.tick(10);
  assert.equal(w.loads(), 2, 'it read again');
  w.tick(60000);
  w.tick(60000);
  assert.equal(w.held().t.games, 41);
});

test('two windows: the second does not undo a setting of the first nor lose its game', (t) => {
  const w = world(t);
  const a = w.page();
  const b = w.page();
  a.store.set({ sfx: 0.9 });
  a.store.addGame();
  w.tick(5000);
  b.store.set({ music: 1 });
  b.store.addGame();
  w.tick(5000);
  assert.deepEqual([w.held().p, w.held().t.games], [{ sfx: 0.9, music: 1 }, 42]);
});
