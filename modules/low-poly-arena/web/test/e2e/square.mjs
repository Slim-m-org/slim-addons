// Screenshots of Tramway Square from eye height at the spots that matter and once from above: looks only, it asserts a clean console.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9347) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const [w, h] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
  const page = await r.open('square', 'u1', 'Ada', { width: w, height: h });
  await sleep(2500);
  await page.eval("__arena.session().setOption('mode', 2)");
  for (let i = 0; i < 120 && !(await page.eval('!!__arena.session().host?.ext?.survival && __arena.session().world.id === 4')); i++) await sleep(250);
  await page.eval('__arena.start()');
  await page.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => page.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  check(await page.eval('__arena.session().world.id') === 4, 'Long Night opens on Tramway Square');
  await sv('sv.breakMs = 600000; sv.step = () => {}; sv.doors = 127; sv.applyWorld(); return 0;');
  await sleep(1500);
  await page.eval("(() => { const st = document.createElement('style'); st.textContent = '.sv .banner, .sv .wave, .sv .goal, .sv .count { display: none !important }'; document.head.append(st); })()");
  const SET = process.env.SET ?? 'v2';
  const put = (list) => sv(`sv.foes = []; for (const [k, x, z, yaw] of ${JSON.stringify(list)}) { const f = sv.spawnFoe(k, 0, [x, z], true); if (!f) continue; f.body.x = x; f.body.z = z; f.yaw = yaw; f.hp = f.max = 1e9; f.speed = 0; f.state = 3; } return 0;`);
  // Eight eye-height shots with foes in most of them, and one from above.
  const spots = {
    spawn: { c: { x: -4.5, y: 1.7, z: 15, yaw: 0, pitch: -0.02 }, foes: [[0, -2, 4, 0], [1, 3, -2, 0], [2, 1, -9, 0], [0, -4, 0, 0]] },
    westlane: { c: { x: -11, y: 1.7, z: 9, yaw: 3.14, pitch: -0.02 }, foes: [[0, -11, -2, 0], [1, -10, -6, 0]] },
    cut: { c: { x: 4.9, y: 1.7, z: 12, yaw: 0, pitch: -0.04 }, foes: [[0, 5, 4, 0], [2, 4, -3, 0], [1, 6, -9, 0]] },
    loft: { c: { x: -26.6, y: 4.1, z: -13.2, yaw: -1.05, pitch: -0.28 }, foes: [[0, -23, -9, 0], [1, -21, -12.5, 0], [0, -25, -8.4, 0]] },
    terrace: { c: { x: -9.75, y: 3.5, z: -14.25, yaw: 2.4, pitch: -0.1 }, foes: [[0, -4, -4, 0], [0, 0, 0, 0]] },
    north: { c: { x: 0, y: 1.7, z: -16, yaw: 3.14, pitch: 0.02 }, foes: [[0, 2, 2, 0], [1, -1, -3, 0], [2, 0, 6, 0]] },
    inn: { c: { x: -21, y: 1.7, z: 2.5, yaw: 0.1, pitch: 0.2 }, foes: [[0, -23, -3, 0], [1, -19, -4.5, 0]] },
    stall: { c: { x: 3, y: 1.7, z: -14.9, yaw: 1.57, pitch: 0.04 }, foes: [[0, 9, -11, 0], [2, 14, -9, 0]] },
    wave: { c: { x: 4.9, y: 1.7, z: 17.2, yaw: 0, pitch: -0.03 }, foes: [[0, 3.8, 8.0, 3.14], [0, 6.4, 6.0, 3.14], [1, 3.4, 4.0, 3.14], [0, 6.800000000000001, 2.0, 3.14], [2, 3.4, 0.0, 3.14], [0, 6.4, -2.0, 3.14], [1, 3.8, -4.0, 3.14], [0, 6.4, -6.0, 3.14], [3, 3.4, -8.0, 3.14], [0, 6.800000000000001, -10.0, 3.14], [5, 3.4, -12.0, 3.14], [0, 6.4, -14.0, 3.14], [1, 3.8, -16.0, 3.14], [0, 6.4, -18.0, 3.14]] },
    above: { c: { x: 0, y: 50, z: 3, yaw: 0, pitch: -1.45 }, foes: [] },
  };
  for (const [name, { c, foes }] of Object.entries(spots)) {
    await put(foes);
    await page.eval(`__arena.camera(${JSON.stringify(c)})`);
    await sleep(1400);
    await page.shot(`${SHOTS}/${SET}-${name}.png`);
  }
  // One foe at 5, 15 and 25 m down the avenue, and the same view empty, for the contrast measurement.
  for (const d of [5, 15, 25]) {
    for (const withFoe of [true, false]) {
      await put(withFoe ? [[0, 11.5, 17.5 - d, 0]] : []);
      await page.eval(`__arena.camera(${JSON.stringify({ x: 11.5, y: 1.7, z: 17.5, yaw: 0, pitch: -0.02 })})`);
      await sleep(900);
      await page.shot(`${SHOTS}/${SET}-contrast-${d}-${withFoe ? 'foe' : 'none'}.png`);
    }
  }
  await put([]);
  const errs = errorsOf(page);
  check(errs.length === 0, `clean console ${errs.slice(0, 3).join(' | ')}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
