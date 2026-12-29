import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Net, type WsLike } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from '../src/netconfig.ts';
import { PrefsStore } from '../src/prefs.ts';

const SAVED = { v: 1, p: { sfx: 0.2, music: 0, shake: 0 }, t: { matches: 40, wins: 12 } };

// The game's own socket and settings, against a server that answers `load` only when told to.
function visit(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let held: unknown = SAVED;
  let loads = 0;
  let answering = false;
  const ws: WsLike & { say(o: unknown): void } = {
    onopen: null, onmessage: null, onclose: null, onerror: null,
    close: () => undefined,
    say: (o) => ws.onmessage?.({ data: JSON.stringify(o) }),
    send: (text) => {
      const f = JSON.parse(text) as { t: string; d?: unknown };
      if (f.t === 'hello') ws.say({ t: 'welcome', v: 1, you: 'a', host: 'a', peers: [{ id: 'a', name: 'Ann' }], resume: 'r', max_players: 8 });
      if (f.t === 'load') {
        loads++;
        if (answering) ws.say({ t: 'saved', d: held });
      }
      if (f.t === 'save') { held = f.d; ws.say({ t: 'stored', ok: true }); }
    },
  };
  const prefs = new PrefsStore(() => undefined);
  const net = new Net('wss://relay.invalid', 'ticket', {
    onWelcome: () => { void prefs.attach(net); },
    onJoin: () => undefined, onLeave: () => undefined, onHost: () => undefined, onMsg: () => undefined, onStatus: () => undefined,
  }, () => ws, () => 0, NET_CONFIG);
  net.connect();
  t.after(() => net.close());
  return { prefs, open: () => ws.onopen?.(), answer: () => { assert.equal(loads, 1); answering = true; ws.say({ t: 'saved', d: held }); }, wait: () => t.mock.timers.tick(1500), held: () => held };
}

test('control: a change made after the saved copy arrived keeps the other settings', (t) => {
  const v = visit(t);
  v.open();
  v.answer();
  v.prefs.set({ sfx: 0.9 });
  v.wait();
  assert.deepEqual((v.held() as typeof SAVED).p, { sfx: 0.9, music: 0, shake: 0 });
});

test('a change made before the saved copy arrived keeps the other settings', (t) => {
  const v = visit(t);
  v.prefs.set({ sfx: 0.9 });
  v.open();
  v.answer();
  v.wait();
  assert.deepEqual((v.held() as typeof SAVED).p, { sfx: 0.9, music: 0, shake: 0 });
});
