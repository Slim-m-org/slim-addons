// Every foe kind in a row on Tramway Square, then walking, for a look at the skinned models. Looks only.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9401) });
try {
  const page = await r.open('square', 'u1', 'Ada', { width: 1280, height: 720 });
  await sleep(2500);
  await page.eval("__arena.session().setOption('mode', 2)");
  await sleep(3500);
  await page.eval('__arena.start()');
  await page.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => page.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  await sv('sv.breakMs = 600000; sv.step = () => {}; sv.doors = 127; sv.applyWorld(); return 0;');
  await sleep(1200);
  await page.eval("(() => { const st = document.createElement('style'); st.textContent = '.sv .banner, .sv .wave, .sv .goal, .sv .count { display: none !important }'; document.head.append(st); })()");
  const put = (list, state = 3) => sv(`sv.foes = []; for (const [k, x, z, yaw] of ${JSON.stringify(list)}) { const f = sv.spawnFoe(k, 0, [x, z], true); if (!f) continue; f.body.x = x; f.body.z = z; f.yaw = yaw; f.hp = f.max = 1e9; f.speed = 0; f.state = ${state}; } return 0;`);
  const SET = process.env.SET ?? 'lineup';
  if (process.env.WINDOW) {
    await put([[0, -6, 25.7, 0], [0, -1.5, 26.5, 0]], 1);
    for (const [name, c] of Object.entries({ win: { x: -6, y: 1.6, z: 29, yaw: 0, pitch: -0.03 }, wide: { x: -2, y: 1.7, z: 31, yaw: 0.25, pitch: -0.03 } })) {
      await page.eval(`__arena.camera(${JSON.stringify(c)})`);
      await sleep(1500);
      await page.shot(`${SHOTS}/${SET}-${name}.png`);
    }
    process.exit(0);
  }
  const FACE = Math.PI;
  const row = [0, 1, 2, 3, 4, 5, 6, 7].map((k, i) => [k, -6.5 + i * 0.95, 4 - (i % 2) * 1.8, FACE]);
  await put(row);
  for (const [name, c] of Object.entries({ front: { x: -4.5, y: 1.7, z: 15, yaw: 0, pitch: -0.02 }, close: { x: -4, y: 1.5, z: 9, yaw: 0, pitch: -0.05 }, high: { x: -3, y: 4.5, z: 11, yaw: 0, pitch: -0.4 } })) {
    await page.eval(`__arena.camera(${JSON.stringify(c)})`);
    await sleep(1500);
    await page.shot(`${SHOTS}/${SET}-${name}.png`);
  }
  console.log(await sv('return JSON.stringify(sv.foes.map((f) => [f.kind, f.body.x, f.body.y, f.body.z, f.state]))'));
  console.log(JSON.stringify(errorsOf(page).slice(0, 5)));
} finally { await r.close(); }
