import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Net, type NetHandlers, type WsLike } from '../../../../web-shared/src/net.ts';
import { createSettingsSync, netStorage } from '../../../../web-shared/src/settingssync.ts';
import { NET_CONFIG } from '../src/netconfig.ts';
import { PrefsStore } from '../src/prefs.ts';

// A server that refuses the first `save` it gets, as it does over its budget or when its disk write fails.
function server(t: TestContext, handlers: (net: () => Net) => Partial<NetHandlers>) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const kept: unknown[] = [];
  let refusals = 1;
  const say = (o: unknown) => setTimeout(() => ws.onmessage?.({ data: JSON.stringify(o) }), 20);
  const ws: WsLike = {
    onopen: null, onmessage: null, onclose: null, onerror: null,
    close: () => undefined,
    send: (text) => {
      const f = JSON.parse(text) as { t: string; d?: unknown };
      if (f.t === 'hello') say({ t: 'welcome', v: 1, you: 'a', host: 'a', peers: [{ id: 'a', name: 'Ann' }], resume: 'r', max_players: 8 });
      if (f.t === 'load') say({ t: 'saved', d: null });
      if (f.t !== 'save') return;
      const ok = refusals-- <= 0;
      if (ok) kept.push(f.d);
      say({ t: 'stored', ok });
    },
  };
  const none = () => undefined;
  const net: Net = new Net('wss://relay.invalid', 'ticket', { onWelcome: none, onJoin: none, onLeave: none, onHost: none, onMsg: none, onStatus: none, ...handlers(() => net) }, () => ws, () => 0, NET_CONFIG);
  net.connect();
  ws.onopen?.();
  t.after(() => net.close());
  t.mock.timers.tick(20);
  t.mock.timers.tick(20);
  return { kept, wait: () => { for (let i = 0; i < 60; i++) t.mock.timers.tick(1000); } };
}

test('control: the settings of the other games send a refused save again', (t) => {
  let sfx = 0.8;
  let prefs!: ReturnType<typeof createSettingsSync<{ sfx: number }>>;
  const s = server(t, (net) => {
    prefs = createSettingsSync({ storage: netStorage(net), read: () => ({ sfx }), clean: () => ({}) });
    return { onWelcome: () => { void prefs.connected(); } };
  });
  sfx = 0.1;
  prefs.changed();
  s.wait();
  assert.equal(s.kept.length, 1);
});

test('a refused save of settings and totals is sent again', (t) => {
  const prefs = new PrefsStore(() => undefined);
  const s = server(t, (net) => ({ onWelcome: () => { void prefs.attach(net()); } }));
  prefs.addGame(true, 12, 300);
  s.wait();
  assert.equal(s.kept.length, 1);
});
