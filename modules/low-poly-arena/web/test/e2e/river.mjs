// Pine Ridge's river from the bank, from above, at a ford, at a rapid and from just above the waterline.
// TAG names the set (before, after); QUALITY picks the graphics level, 3 by default.
import { mkdirSync } from 'node:fs';
import { agree, SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const tag = process.env.TAG ?? 'river';
const quality = Number(process.env.QUALITY ?? 3);
const r = await rig({});
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const a = await r.open('river', 'u1', 'Ada', { width: 1600, height: 900 });
  const b = await r.open('river', 'u2', 'Bea', { width: 640, height: 360 });
  await sleep(3500);
  await agree([b, a], { map: 1, bots: 0 });
  await a.eval(`__arena.setQuality(${quality})`);
  await b.eval('__arena.setQuality(0)');
  await sleep(4000);
  check(await a.eval('__arena.session().world.id') === 1, 'on Pine Ridge');
  for (const p of [a, b]) await p.eval('__arena.start()');
  await sleep(2500);
  const g = (x, z) => a.eval(`__arena.session().world.terrain.height(${x}, ${z})`);
  const cz = (x) => 6 * Math.sin(x * 0.05);
  // yaw 0 looks toward -z; yaw pi/2 toward -x.
  const views = {
    bank: { x: -22, z: cz(-22) + 9, up: 1.7, yaw: 1.1, pitch: -0.1 },
    above: { x: -10, z: 34, abs: 38, yaw: 0.35, pitch: -0.85 },
    ford: { x: 6, z: cz(6) + 10, up: 1.7, yaw: 0.25, pitch: -0.18 },
    bar: { x: 20, z: cz(20) + 8, up: 1.7, yaw: -0.9, pitch: -0.2 },
    rapids: { x: 63, z: cz(63) - 7, up: 1.7, yaw: -2.2, pitch: -0.2 },
    edge: { x: -36, z: cz(-36) + 3.5, abs: -2.55, yaw: 1.0, pitch: -0.04 },
    waterline: { x: -78, z: cz(-78) + 4, abs: -2.45, yaw: 1.0, pitch: -0.02 },
    upstream: { x: -88, z: cz(-88) + 6, up: 1.7, yaw: 1.35, pitch: -0.02 },
    downstream: { x: 88, z: cz(88) - 6, up: 1.7, yaw: -1.4, pitch: -0.02 },
    westwall: { x: -97, z: cz(-97) + 3, up: 1.7, yaw: 1.5, pitch: 0.02 },
    eastwall: { x: 97, z: cz(97) - 3, up: 1.7, yaw: -1.6, pitch: 0.02 },
    stand: { x: -60, z: 8, up: 5.2, yaw: 0.5, pitch: -0.35 },
  };
  for (const [name, v] of Object.entries(views)) {
    const y = v.abs ?? (await g(v.x, v.z)) + v.up;
    await a.eval(`__arena.camera(${JSON.stringify({ x: v.x, y, z: v.z, yaw: v.yaw, pitch: v.pitch })})`);
    await sleep(1400);
    await a.shot(`${SHOTS}/${tag}-${name}.png`);
  }
  for (const p of [a, b]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `${p.name} console is clean ${errs.length ? JSON.stringify(errs).slice(0, 400) : ''}`);
  }
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
