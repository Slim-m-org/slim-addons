// Look at the forest map from fixed viewpoints, through the scope, and on the start screen.
// GPU=1 draws with the machine's own graphics card instead of the software renderer.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const quality = Number(process.env.QUALITY ?? 3);
try {
  const [w, h] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
  const a = await r.open('forest', 'u1', 'Ada', { width: w, height: h });
  const b = await r.open('forest', 'u2', 'Bea', { width: w, height: h });
  await sleep(3500);
  await a.shot(`${SHOTS}/start.png`);
  await b.eval("__arena.session().setOption('map', 1); __arena.session().setOption('bots', 0)");
  await a.eval(`__arena.setQuality(${quality})`);
  await b.eval('__arena.setQuality(0)');
  await sleep(4000);
  check(await a.eval('__arena.session().world.id') === 1, 'both pages moved to the forest');
  await a.shot(`${SHOTS}/forest-start.png`);
  for (const p of [a, b]) await p.eval('__arena.start()');
  await sleep(3000);
  check(await a.eval('__arena.session().botCount()') === 0, 'no bots');
  check(await a.eval('__arena.session().me.alive') && await b.eval('__arena.session().me.alive'), 'both play');
  await a.shot(`${SHOTS}/forest-fps.png`);
  await a.eval('__arena.setInput({ aim: true })');
  await sleep(1500);
  await a.shot(`${SHOTS}/forest-scope.png`);
  await a.eval('__arena.setInput(null)');
  const g = (x, z, up) => a.eval(`__arena.session().world.terrain.height(${x}, ${z}) + ${up}`);
  const views = {
    ridge: { x: -12, y: await g(-12, 52, 1.7), z: 52, yaw: 0.1, pitch: -0.12 },
    tower: { x: -40, y: await g(-40, 52, 5.8), z: 52, yaw: -0.6, pitch: -0.12 },
    lookout: { x: -52, y: await g(-52, 70, 2.4), z: 70, yaw: -0.55, pitch: 0.12 },
    cabin: { x: 40, y: await g(40, 36, 1.7), z: 36, yaw: 0.7, pitch: -0.02 },
    creek: { x: 20, y: await g(20, 4, 1.7), z: 4, yaw: 1.4, pitch: 0.02 },
    above: { x: 0, y: 48, z: 95, yaw: 0, pitch: -0.5 },
  };
  for (const [name, cam] of Object.entries(views)) {
    await a.eval(`__arena.camera(${JSON.stringify(cam)})`);
    await sleep(1200);
    await a.shot(`${SHOTS}/forest-${name}.png`);
  }
  await sleep(1500);
  console.log(await a.eval('__arena.perfText()'));
  for (const p of [a, b]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `${p.name} console is clean ${errs.length ? JSON.stringify(errs).slice(0, 400) : ''}`);
  }
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
