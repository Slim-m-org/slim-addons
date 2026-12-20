// The feel of one race in a real page: real key presses through the browser, a drift timed from the samples, speed, and oil slicks seen from far away.
import { mkdirSync, writeFileSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';


mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250); } return false; };
const report = {};
const step = async (name, fn) => { try { await fn(); } catch (e) { check(false, `${name} threw ${String(e.message).slice(0, 300)}`); } };
try {
  const a = await r.open('feel2', 'u1', 'Ada', { width: 1280, height: 720 });
  await sleep(3500);
  const ev = (x) => a.eval(x);
  const startRace = async (track) => {
    await ev(`__rally.session.sendCmd({ c: 'set', track: ${track}, bots: 0, laps: 3 }); __rally.session.sendCmd({ c: 'go' })`);
    check(await until(async () => (await ev('__rally.session.phase')) === 2, 90000), `track ${track}: the race starts`);
  };
  const toLobby = async () => { await ev("__rally.session.sendCmd({ c: 'again' })"); await sleep(1200); };
  await startRace(0);
  await ev('__rally.settings.quality = 2; __rally.scene.setQuality(2); 0');

  // Samples the player's kart every 40 ms of real time.
  await ev(`window.__s = []; setInterval(() => { const k = __rally.session.driver.k; window.__s.push([performance.now(), Math.hypot(k.vx, k.vz), k.yaw, Math.atan2(k.vx, k.vz), k.drift, k.driftT, k.boostT, k.x, k.z]); }, 40); 0`);
  const launch = (s) => ev(`(() => { const d = __rally.session.driver; d.place(${s}, 0); d.k.vx = Math.sin(d.k.yaw) * 40; d.k.vz = Math.cos(d.k.yaw) * 40; window.__s.length = 0; return d.k.top; })()`);
  const summary = async (name) => {
    const s = await ev('window.__s');
    let start = -1; let maxSlip = 0; let level1 = -1; let level2 = -1; let peak = 0;
    for (const [t, sp, yaw, path, drift, driftT] of s) {
      peak = Math.max(peak, sp);
      if (drift !== 0) {
        if (start < 0) start = t;
        const d = Math.atan2(Math.sin(path - yaw), Math.cos(path - yaw));
        maxSlip = Math.max(maxSlip, Math.abs(d));
        if (level1 < 0 && driftT >= 0.7) level1 = t;
        if (level2 < 0 && driftT >= 1.5) level2 = t;
      }
    }
    const t0 = s[0]?.[0] ?? 0;
    const row = { startMs: start < 0 ? -1 : Math.round(start - t0), slipDeg: Math.round(maxSlip * 57.3), blueMs: level1 < 0 ? -1 : Math.round(level1 - start), orangeMs: level2 < 0 ? -1 : Math.round(level2 - start), peak: Math.round(peak * 10) / 10, samples: s.length };
    report[name] = row;
    console.log(name, JSON.stringify(row));
    return row;
  };
  const key = (code, type) => a.key(code, type);
  const sequences = {
    'space then steer right': async () => { await key('Space'); await sleep(250); await key('KeyD'); await sleep(1100); await a.shot(`${SHOTS}/rallyfeel-drift-right.png`); await sleep(500); await key('Space', 'keyUp'); await key('KeyD', 'keyUp'); },
    'steer left then space': async () => { await key('KeyA'); await sleep(250); await key('Space'); await sleep(1100); await a.shot(`${SHOTS}/rallyfeel-drift-left.png`); await sleep(500); await key('KeyA', 'keyUp'); await key('Space', 'keyUp'); },
    'shift as drift, right': async () => { await key('KeyD'); await sleep(200); await key('ShiftLeft'); await sleep(1300); await key('ShiftLeft', 'keyUp'); await key('KeyD', 'keyUp'); },
  };
  for (const [name, play] of Object.entries(sequences)) await step(name, async () => {
    await launch(30);
    await sleep(80);
    await play();
    await sleep(900);
    const row = await summary(name);
    check(row.startMs >= 0 && row.startMs < 700, `${name}: the drift starts (${row.startMs} ms)`);
    check(row.slipDeg >= 15, `${name}: the kart slides ${row.slipDeg} degrees off its nose`);
  });
  await step('mouse', async () => {
    await launch(30);
    await key('KeyW');
    await a.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 400, y: 200, button: 'left', clickCount: 1 });
    await key('KeyD');
    await sleep(900);
    const drifted = await ev('window.__s.some((r) => r[4] !== 0)');
    await a.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 400, y: 200, button: 'left', clickCount: 1 });
    await key('KeyD', 'keyUp');
    await key('KeyW', 'keyUp');
    check(drifted, 'a held mouse button on the game drifts');
  });

  // Speed: flat out down the first straight.
  await step('speed', async () => {
    await ev('(() => { const d = __rally.session.driver; d.place(0, 0); d.k.vx = Math.sin(d.k.yaw) * 36; d.k.vz = Math.cos(d.k.yaw) * 36; window.__s.length = 0; })()');
    await key('KeyW');
    await sleep(2600);
    const top = await ev('Math.max(...window.__s.map((r) => r[1]))');
    report.speed = { top, rule: await ev('__rally.session.top') };
    console.log('best speed on the first straight', top, 'room top', report.speed.rule);
    await a.shot(`${SHOTS}/rallyfeel-speed.png`);
    await key('KeyW', 'keyUp');
    check(top > 42, 'the kart passes 42 m/s on the gas');
  });

  // Oil slicks: lay one ahead of the kart and look at it from far to near, at every quality, on every track.
  const slickShot = async (track, q, dist) => {
    if ((await ev('__rally.session.phase')) !== 2) { await toLobby(); await startRace(track); }
    await ev(`(() => { __rally.settings.quality = ${q}; __rally.scene.setQuality(${q}); const s = __rally.session; const race = s.race; const t = race.track; const from = 40; s.driver.place(from, 0); const at = t.at(from + ${dist}, 0); race.slicks.length = 0; race.slicks.push({ id: race.nextSlick++, x: at.x, z: at.z, owner: -1, age: 0 }); return 1; })()`);
    await sleep(1800);
    await a.shot(`${SHOTS}/rallyfeel-slick-t${track}-q${q}-${dist}.png`);
  };
  await step('slicks', async () => {
  await toLobby();
  for (const track of [0, 1, 2]) {
    await startRace(track);
    for (const q of [0, 3]) for (const dist of [90, 45, 20]) await slickShot(track, q, dist);
    await toLobby();
  }
  });
  check(errorsOf(a).length === 0, 'console clean');
  writeFileSync(`${SHOTS}/rallyfeel-report.json`, JSON.stringify(report, null, 1));
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
