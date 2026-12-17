// Two real pages on a slow line: shots on the drawn body count, shots beside it do not, and keys move the body at once.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const LAG = Number(process.env.LAG ?? 80);
const r = await rig();
try {
  const a = await r.open('aim', 'ua', 'Ada', { width: 960, height: 540 });
  const b = await r.open('aim', 'ub', 'Bea', { width: 960, height: 540 });
  await sleep(3500);
  for (const p of [a, b]) await p.eval(`(() => { const a = __arena; a.setQuality(0); const n = a.net(); const s = a.session();
    const send = n.send.bind(n); n.send = (...m) => { setTimeout(() => send(...m), ${LAG}); return true; };
    const on = s.onMsg.bind(s); s.onMsg = (...m) => setTimeout(() => on(...m), ${LAG}); a.start(); s.setOption('bots', 0); })()`);
  await sleep(3500);
  const bIsHost = await b.eval('__arena.session().isHost');
  const [host, guest] = bIsHost ? [b, a] : [a, b];
  // The host's player strafes back and forth in the open; the guest shoots at what its own screen shows.
  const place = (x, z) => `(() => { const h = __arena.session().host; return h; })() && 0, (() => { const m = __arena.session().me; m.body.x = ${x}; m.body.z = ${z}; m.body.y = 0; })()`;
  const run = async (off, shots) => {
    await host.eval(`(() => { const s = __arena.session(); const h = s.host; h.clockMs = 290000; for (const e of h.ents.values()) { e.hp = 100; e.protectUntil = 0; e.kills = 0; }
      const ents = [...h.ents.values()]; const me = ents.find((e) => e.slot === s.mySlot); const him = ents.find((e) => e !== me);
      s.me.body.x = 27; s.me.body.y = 0; s.me.body.z = 19; me.body.x = 27; me.body.y = 0; me.body.z = 19;
      him.body.x = 28; him.body.y = 0; him.body.z = 9; him.rc = (him.rc + 1) & 255;
      clearInterval(window.__st); s.me.yaw = 0; window.__st = setInterval(() => { me.hp = 100; me.protectUntil = 0; __arena.setInput({ side: s.me.body.x > 30 ? -1 : s.me.body.x < 26 ? 1 : (window.__dir ?? 1), fwd: 0, fire: false }); if (s.me.body.x > 30) window.__dir = -1; if (s.me.body.x < 26) window.__dir = 1; }, 16); window.__hits = h.stats.shotsAccepted; })()`);
    await sleep(900);
    return guest.eval(`new Promise((done) => { const s = __arena.session(); let hits = 0, fired = 0, seen = new Set(); const fx = s.fx; const old = window.__oldHit ?? (window.__oldHit = fx.hitMarker); fx.hitMarker = (...m) => { hits++; old?.(...m); };
      const t = setInterval(() => { const v = s.views().find((x) => x.alive); if (!v || !s.me.alive) return; const e = s.me.sight ?? { x: s.me.body.x, y: s.me.body.y + 1.62, z: s.me.body.z, pitch: 0 };
        const dx = v.x + ${off} - e.x, dz = v.z - e.z; s.me.punchP = s.me.punchY = 0; s.me.mag[0] = 30; s.me.yaw = Math.atan2(-dx, -dz); s.me.pitch = Math.atan2(v.y + 1.15 - e.y, Math.hypot(dx, dz)) - (e.pitch ?? 0);
        const n = s.me.mag[0]; __arena.setInput({ fire: true, aim: true, fwd: 0, side: 0, weapon: 0 }); if (s.me.lastFireMs !== window.__lf) { window.__lf = s.me.lastFireMs; fired++; }
        if (fired >= ${shots}) { clearInterval(t); __arena.setInput({ fire: false }); setTimeout(() => done({ fired, hits }), 900); } }, 8); })`);
  };
  const on = await run(0, 30);
  const beside = await run(0.6, 30);
  console.log(`lag ${LAG} ms each way`, 'on the body', on, 'beside it', beside);
  console.log(on.hits >= on.fired * 0.8 ? 'PASS' : 'FAIL', 'aimed shots count');
  console.log(beside.hits === 0 ? 'PASS' : 'FAIL', 'shots 60 cm to the side do not');
  await guest.shot(`${SHOTS}/aim.png`);
  for (const p of [a, b]) console.log(errorsOf(p).length === 0 ? 'PASS' : 'FAIL', 'console clean', errorsOf(p).slice(0, 3));
} finally { await r.close(); }
