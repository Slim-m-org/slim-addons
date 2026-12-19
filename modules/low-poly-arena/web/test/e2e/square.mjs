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
  await sleep(3500);
  await page.eval('__arena.start()');
  await page.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => page.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  check(await page.eval('__arena.session().world.id') === 4, 'Long Night opens on Tramway Square');
  await sv('sv.breakMs = 600000; sv.step = () => {}; sv.doors = 127; sv.applyWorld(); return 0;');
  await sleep(1500);
  const spots = {
    spawn: { x: -4.5, y: 1.7, z: 15, yaw: 0, pitch: -0.02 },
    westlane: { x: -11, y: 1.7, z: -6, yaw: -1.57, pitch: -0.02 },
    cut: { x: 4.9, y: 1.7, z: 10, yaw: 0, pitch: -0.04 },
    eastlane: { x: 12.5, y: 1.7, z: 13, yaw: 0, pitch: -0.02 },
    terrace: { x: -9.75, y: 3.5, z: -14.25, yaw: 2.4, pitch: -0.1 },
    north: { x: 0, y: 1.7, z: -15, yaw: 3.14, pitch: 0.05 },
    inn: { x: -22.5, y: 1.7, z: 3.2, yaw: 3.14, pitch: -0.03 },
    depot: { x: 22.5, y: 1.7, z: -2, yaw: 1.57, pitch: -0.03 },
    tower: { x: 0, y: 1.7, z: 15, yaw: 0, pitch: 0.55 },
    above: { x: 0, y: 48, z: 3, yaw: 0, pitch: -1.45 },
  };
  for (const [name, c] of Object.entries(spots)) {
    await page.eval(`__arena.camera(${JSON.stringify(c)})`);
    await sleep(900);
    await page.shot(`${SHOTS}/sq-${name}.png`);
  }
  const errs = errorsOf(page);
  check(errs.length === 0, `clean console ${errs.slice(0, 3).join(' | ')}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
