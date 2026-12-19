import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../dev/server.mjs';
import { AiDriver } from '../src/aidriver.ts';
import { Net, type WsLike } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from '../src/netconfig.ts';
import { Session } from '../src/session.ts';

import { mulberry32 } from '../../../../web-shared/src/util.ts';

const APP = new URL('../dist/app.html', import.meta.url).pathname;

interface Peer { name: string; net: Net; session: Session; ai: AiDriver }

// Twelve real Net + Session + bot-driver peers over the dev relay, stress bots on: the relay's own meters judge the traffic.
test('twelve peers over real sockets stay inside the relay limits, with stress bots on', async () => {
  const srv = startServer({ app: APP, max: 12 });
  const port = await srv.listen(0);
  const base = `http://127.0.0.1:${port}`;
  const peers: Peer[] = [];
  try {
    for (let i = 0; i < 12; i++) {
      const name = `P${i + 1}`;
      const s = (await (await fetch(`${base}/sessions?room=big&user=u${i}&name=${name}`)).json()) as { url: string };
      const frag = new URLSearchParams(s.url.split('#')[1]);
      const session = new Session({
        rnd: mulberry32(i + 1),
        transport: { send: (to, d) => net.send(to, d) },
      });
      const net: Net = new Net(frag.get('s')!, frag.get('t')!, {
        onWelcome: (w) => session.onWelcome(w),
        onJoin: (p) => session.onJoin(p),
        onLeave: (id) => session.onLeave(id),
        onHost: (id) => session.onHost(id),
        onMsg: (from, d) => session.onMsg(from, d),
        onStatus: () => {},
        onSaved: () => {},
        onStored: () => {},
      }, (url) => new WebSocket(url) as unknown as WsLike, () => Date.now(), NET_CONFIG);
      net.connect();
      peers.push({ name, net, session, ai: new AiDriver(session, i + 5) });
      await new Promise((r) => setTimeout(r, 40));
    }
    let last = Date.now();
    let stressed = false;
    const started = last;
    const tick = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      for (const p of peers) p.session.update(dt, p.ai.input(dt));
      if (!stressed && now - started > 4000) { stressed = true; peers.find((p) => p.session.host)?.session.host?.setStress(true); }
    }, 16);
    await new Promise((r) => setTimeout(r, 22000));
    clearInterval(tick);
    const stats = (await (await fetch(`${base}/admin/stats`)).json()) as Record<string, number>;
    const guest = peers[5];
    console.log(JSON.stringify({ ...stats, rooms: undefined }), 'humans', guest.session.humanCount(), 'bots', guest.session.botCount());
    assert.equal(guest.session.humanCount(), 12);
    assert.ok(guest.session.botCount() >= 20, 'the stress bots are in');
    assert.equal(stats.rateKicks, 0);
    assert.equal(stats.sizeKicks, 0);
    assert.ok(stats.peakIn <= 40, `peak msgs/s into the relay ${stats.peakIn}`);
    assert.ok(stats.maxFrameIn <= 3600 && stats.maxFrameOut <= 3700, `largest frame ${stats.maxFrameIn}/${stats.maxFrameOut}`);
    const kills = guest.session.scoreboard().reduce((a, r) => a + r.kills, 0);
    assert.ok(kills > 0, 'fights happen');
  } finally {
    for (const p of peers) p.net.close();
    await srv.close();
  }
});
