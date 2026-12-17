// Look at the game from fixed viewpoints at two sizes, at every quality, to judge the art.
import { mkdirSync } from 'node:fs';
import { SHOTS, rig, sleep, AUTOPLAY } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
const views = {
  overview: { x: 0, y: 14, z: 36, yaw: 0, pitch: -0.5 },
  deck: { x: -20, y: 2.5, z: 20, yaw: -0.8, pitch: -0.1 },
  ramp: { x: 0, y: 1.7, z: 28, yaw: 0, pitch: 0.05 },
  corner: { x: 28, y: 1.7, z: 28, yaw: 0.8, pitch: -0.1 },
  under: { x: -10, y: 1.7, z: 0, yaw: -1.57, pitch: 0 },
};
try {
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    const p = await r.open('shots' + w, 'u' + w, 'Ada', { width: w, height: h });
    await sleep(4500);
    await p.eval('__arena.start(); __arena.setQuality(3)');
    await p.eval(AUTOPLAY);
    await sleep(2500);
    for (const [name, cam] of Object.entries(views)) {
      await p.eval(`__arena.camera(${JSON.stringify(cam)})`);
      await sleep(1200);
      await p.shot(`${SHOTS}/${name}-${w}x${h}.png`);
    }
    await p.eval('__arena.camera(null)');
    await sleep(1500);
    await p.shot(`${SHOTS}/fps-${w}x${h}.png`);
    console.log(w, await p.eval('__arena.perfText()'));
  }
} finally { await r.close(); }
