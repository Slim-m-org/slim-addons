import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { startServer } from '../dev/server.mjs';
import { Net, type WsLike } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from '../src/netconfig.ts';
import { Session } from '../src/session.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const APP = new URL('../dist/app.html', import.meta.url).pathname;

if (!existsSync(APP)) throw new Error(`${APP} is missing: run "npm run build" in modules/inkwell/web first`);

interface Peer { name: string; net: Net; session: Session }

async function seat(base: string, room: string, i: number): Promise<Peer> {
  const name = `P${i + 1}`;
  const s = (await (await fetch(`${base}/sessions?room=${room}&user=u${i}&name=${name}`)).json()) as { url: string };
  const frag = new URLSearchParams(s.url.split('#')[1]);
  const session: Session = new Session({
    rnd: mulberry32(i + 1),
    clock: () => performance.now(),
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
  }, (url) => new WebSocket(url) as unknown as WsLike, () => performance.now(), NET_CONFIG);
  net.connect();
  return { name, net, session };
}

// Twelve real Net + Session peers play turns over the dev relay; its own meters judge the traffic against the real limits.
test('twelve peers over real sockets play turns inside the relay limits', async () => {
  const srv = startServer({ app: APP, max: 12 });
  const port = await srv.listen(0);
  const base = `http://127.0.0.1:${port}`;
  const peers: Peer[] = [];
  try {
    for (let i = 0; i < 12; i++) {
      peers.push(await seat(base, 'big', i));
      await new Promise((r) => setTimeout(r, 30));
    }
    const wait = async (done: () => boolean, ms: number): Promise<boolean> => {
      for (let t = 0; t < ms; t += 50) {
        if (done()) return true;
        await new Promise((r) => setTimeout(r, 50));
      }
      return done();
    };
    assert.ok(await wait(() => peers.some((p) => p.session.isHost), 10000), 'a host was chosen');
    const host = peers.find((p) => p.session.isHost)!;
    // Seeded, so a run plays the same guesses each time.
    let seed = 20240607;
    const random = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    host.session.setSettings({ rounds: 1, drawSec: 45 });
    host.session.start();
    const turns = new Set<number>();
    const seen = new Map<string, number>();
    const timer = setInterval(() => {
      for (const p of peers) {
        p.session.tick();
        const st = p.session.state;
        if (!st) continue;
        turns.add(st.turn);
        if (st.phase === 'choose' && p.session.isDrawer && p.session.choices.length) p.session.pick(0);
        if (st.phase === 'draw' && p.session.isDrawer) {
          const n = seen.get(p.name) ?? 0;
          seen.set(p.name, n + 1);
          if (n < 25) p.session.draw({ id: 1 + (n % 30), kind: 0, color: n % 12, width: 0, at: 0, pts: [10 + n * 5, 10, 60 + n * 5, 90, 20 + n * 5, 150] });
        }
        if (st.phase === 'draw' && !p.session.isDrawer && !p.session.me?.guessed && !p.session.me?.watching && random() < 0.15) {
          p.session.guess(random() < 0.3 ? 'a wrong guess' : host.session.game?.word ?? '');
        }
      }
    }, 100);
    // Long enough for the relay's meters to mean something, and until two turns have been seen or the limit runs out.
    await new Promise((r) => setTimeout(r, 5000));
    await wait(() => turns.size >= 2, 40000);
    clearInterval(timer);
    const stats = (await (await fetch(`${base}/admin/stats`)).json()) as Record<string, number>;
    console.log(JSON.stringify({ ...stats, rooms: undefined }), 'turns', turns.size);
    assert.equal(stats.rateKicks, 0);
    assert.equal(stats.sizeKicks, 0);
    assert.ok(turns.size >= 2, 'turns advanced');
    assert.ok(peers.every((p) => p.session.state?.phase !== undefined));
    assert.ok(stats.maxFrameOut < 4096);
  } finally {
    for (const p of peers) p.net.close();
    await srv.close();
  }
});
