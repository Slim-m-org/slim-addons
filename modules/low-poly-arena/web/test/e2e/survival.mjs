// Two pages play the survival mode: looks at the station by night, a wave, foes at the boards, and the host page's frame rate.
// GPU=1 draws with the machine's own graphics card instead of the software renderer.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9345), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const [w, h] = (process.env.SIZE ?? '1600x900').split('x').map(Number);
  const a = await r.open('survival', 'u1', 'Ada', { width: w, height: h });
  const b = await r.open('survival', 'u2', 'Bea', { width: w, height: h });
  await sleep(3000);
  await a.eval("__arena.session().setOption('mode', 1)");
  await sleep(3500);
  check(await a.eval('__arena.session().world.id') === 2 && await b.eval('__arena.session().world.id') === 2, 'choosing the mode moves both pages to the station');
  for (const p of [a, b]) await p.eval('__arena.start()');
  await sleep(2500);
  await a.eval('__arena.setQuality(' + (process.env.QUALITY ?? 3) + ')');
  await a.shot(`${SHOTS}/sv-start.png`);
  const views = {
    hall: { x: -5, y: 1.7, z: 2.5, yaw: -1.2, pitch: -0.05 },
    outside: { x: -12, y: 2.2, z: -1.5, yaw: -1.57, pitch: -0.1 },
    above: { x: 4, y: 26, z: 20, yaw: 0, pitch: -1.0 },
    mast: { x: -18, y: 1.7, z: -14, yaw: 2.6, pitch: 0.2 },
  };
  for (const [name, cam] of Object.entries(views)) {
    await a.eval(`__arena.camera(${JSON.stringify(cam)})`);
    await sleep(1200);
    await a.shot(`${SHOTS}/sv-${name}.png`);
  }
  await a.eval('__arena.camera(null)');
  await sleep(20000);
  console.log(await a.eval('JSON.stringify(__arena.session().sv.frame && {wave: __arena.session().sv.frame.wave, foes: __arena.session().sv.frame.foes.length, boards: __arena.session().sv.frame.boards})'));
  await a.eval(`__arena.camera(${JSON.stringify({ x: -3, y: 2.2, z: 1.5, yaw: 0.35, pitch: -0.12 })})`);
  await sleep(1000);
  await a.shot(`${SHOTS}/sv-wave.png`);
  await a.eval('__arena.showPerf(true)');
  await sleep(3000);
  console.log(await a.eval('__arena.perfText()'));
  for (const p of [a, b]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `${p.name} console is clean ${errs.length ? JSON.stringify(errs).slice(0, 600) : ''}`);
  }
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
