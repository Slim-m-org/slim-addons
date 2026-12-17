// Three people on a bad line: counts snaps of a player's own position, shots the host turned down, and the delay the host applies.
// DELAY and JITTER are one way in ms, LOSS is the chance a chunk waits for a resend.
import { AUTOPLAY, errorsOf, rig, sleep } from './lib.mjs';

const delay = Number(process.env.DELAY ?? 75);
const jitter = Number(process.env.JITTER ?? 20);
const loss = Number(process.env.LOSS ?? 0.02);
const seconds = Number(process.env.SECONDS ?? 40);
const r = await rig({ port: Number(process.env.PORT ?? 9460), max: 4, netem: { delay, jitter, loss } });
const sampler = `(() => {
  const s = __arena.session(); window.__bl = { snaps: 0, respawns: 0, fired: 0 };
  let last = null; let rc = s.me.rc;
  setInterval(() => {
    const b = s.me.body; if (!s.me.alive) { last = null; return; }
    if (s.me.rc !== rc) { rc = s.me.rc; window.__bl.respawns++; last = null; }
    if (last && Math.hypot(b.x - last[0], b.z - last[1]) > 1.2) window.__bl.snaps++;
    last = [b.x, b.z];
  }, 50);
})()`;
try {
  const pages = [];
  for (const [u, n] of [['u1', 'Ada'], ['u2', 'Bea'], ['u3', 'Cy']]) pages.push(await r.open('badline', u, n));
  await sleep(5000);
  for (const p of pages) { await p.eval('__arena.start()'); await p.eval(AUTOPLAY); await p.eval(sampler); }
  await sleep(seconds * 1000);
  let failed = 0;
  for (const p of pages) {
    const o = JSON.parse(await p.eval(`JSON.stringify({ bl: window.__bl, rtt: __arena.net().rttMs, host: __arena.session().isHost, stats: __arena.session().host ? __arena.session().host.stats : null, rows: __arena.session().scoreboard().map((x) => [x.name, x.kills, x.deaths]) })`));
    console.log(p.name, JSON.stringify(o));
    if (o.bl.snaps > 0) failed++;
    if (o.stats && o.stats.stateRejected > 2) failed++;
    if (errorsOf(p).length) { console.log('errors', errorsOf(p).map((l) => l.text)); failed++; }
  }
  console.log(failed ? 'FAIL' : 'PASS', `delay ${delay} jitter ${jitter} loss ${loss}`);
  process.exitCode = failed ? 1 : 0;
} finally { await r.close(); }
