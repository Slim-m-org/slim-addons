// Pictures of both maps from fixed viewpoints, for comparing how the game looks before and after a change.
// GPU=1 uses the machine's own graphics card. MAPS, QUALITY and SIZE narrow it down; OUT names the folder under shots.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

const dir = `${SHOTS}/${process.env.OUT ?? 'looks'}`;
mkdirSync(dir, { recursive: true });
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const quality = Number(process.env.QUALITY ?? 3);
const maps = (process.env.MAPS ?? '0,1').split(',').map(Number);
const [width, height] = (process.env.SIZE ?? '1600x900').split('x').map(Number);
const VIEWS = [
  {
    corner: [-29, 1.7, -29, -2.35, 0], ramp: [0, 1.7, 26, 0, 0.02], deck: [6, 4.9, 6, 0.8, -0.12], lane: [26, 1.7, 6, 0.5, 0], sun: [-20, 1.7, -14, 3.75, 0.3], above: [34, 24, 40, 0.7, -0.5],
  },
  {
    ridge: [-12, 1.7, 52, 0.1, -0.12], tower: [-40, 5.8, 52, -0.6, -0.12], lookout: [-52, 2.4, 70, -0.55, 0.12], cabin: [40, 1.7, 36, 0.7, -0.02], creek: [20, 1.7, 4, 1.4, 0.02], sun: [10, 1.7, 40, -1.8, 0.35], above: [0, 45, 95, 0, -0.5],
  },
];
const r = await rig({ extra });
let failed = 0;
try {
  const a = await r.open('looks', 'u1', 'Ada', { width, height });
  const b = await r.open('looks', 'u2', 'Bea', { width: 640, height: 360 });
  await sleep(2500);
  await a.shot(`${dir}/start.png`);
  await b.eval('__arena.setQuality(0)');
  await a.eval(`__arena.setQuality(${quality})`);
  for (const p of [a, b]) await p.eval('__arena.start()');
  for (const map of maps) {
    await a.eval(`__arena.session().setOption('map', ${map}); __arena.session().setOption('bots', 0)`);
    await sleep(3500);
    await a.shot(`${dir}/${map}-play.png`);
    // The other player stands in front of the camera, so the characters are judged too.
    await a.eval(`(() => { const v = __arena.session().views()[0]; if (v) __arena.camera({ x: v.x - Math.sin(v.yaw + 0.5) * 3, y: v.y + 1.5, z: v.z - Math.cos(v.yaw + 0.5) * 3, yaw: v.yaw + 0.5 + Math.PI, pitch: -0.1 }); })()`);
    await sleep(500);
    await a.shot(`${dir}/${map}-person.png`);
    for (const [name, [x, y, z, yaw, pitch]] of Object.entries(VIEWS[map])) {
      await a.eval(`(() => { const t = __arena.session().world.terrain; __arena.camera({ x: ${x}, y: ${y} + (t && ${y} < 10 ? t.height(${x}, ${z}) : 0), z: ${z}, yaw: ${yaw}, pitch: ${pitch} }); })()`);
      await sleep(700);
      await a.shot(`${dir}/${map}-${name}.png`);
    }
    await a.eval('__arena.camera(null)');
  }
  console.log(await a.eval('__arena.perfText()'));
  for (const p of [a, b]) {
    const errs = errorsOf(p);
    if (errs.length) { failed = 1; console.log(p.name, JSON.stringify(errs).slice(0, 3000)); }
  }
} finally { await r.close(); }
process.exit(failed);
