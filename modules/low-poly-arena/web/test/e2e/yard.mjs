// Pictures of the salt yard from fixed viewpoints and above, with the frame time of each map. SHOTS names the folder.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

const dir = `${SHOTS}/${process.env.OUT ?? 'yard'}`;
mkdirSync(dir, { recursive: true });
const quality = Number(process.env.QUALITY ?? 3);
const [width, height] = (process.env.SIZE ?? '1600x900').split('x').map(Number);
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
// [eye x, y, z, look at x, y, z]
const VIEWS = {
  south: [0, 2.6, 21, 0, 6, 0],
  hoppers: [8, 2.6, -6, 18, 4, -19],
  pump: [-9, 2.6, -1, -19, 3, -9],
  bay: [14, 2.6, 21, 17, 3, 3],
  pipes: [-5, 2.6, 22, -20, 3, 20],
  gallery: [6.8, 6.0, -6.8, -2, 5, 6],
  top: [3.4, 9.8, 3.4, 18, 8, -18],
  channel: [-15, 1.7, 16.2, 5, 1, 16.2],
  horizon: [-3.4, 9.8, -3.4, 30, 11, -40],
  kiln: [-13, 2.6, 12, 0, 7, 0],
  stairs: [0, 6, 14, 0, 6, 3],
  above: [0, 46, 0.1, 0, 0, 0],
};
const look = ([x, y, z, tx, ty, tz]) => ({ x, y, z, yaw: Math.atan2(-(tx - x), -(tz - z)), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) });
const r = await rig({ port: Number(process.env.PORT ?? 9344) });
let failed = 0;
try {
  const a = await r.open('yard', 'u1', 'Ada', { width, height });
  await sleep(2500);
  await a.eval(`__arena.setQuality(0); __arena.start(); __arena.session().setOption('bots', 0)`);
  for (const map of (process.env.MAPS ?? '2').split(',').map(Number)) {
    // The host ignores a map change inside its first 1.5 simulated seconds, which a slow page takes a while to reach.
    for (let i = 0; i < 20 && (await a.eval('__arena.session().world.id')) !== map; i++) {
      await a.eval(`__arena.session().setOption('map', ${map})`);
      await sleep(1500);
    }
    await a.eval(`__arena.setQuality(${quality})`);
    await sleep(2500);
    if (map === 2) {
      for (const [name, v] of Object.entries(VIEWS)) {
        if (only && !only.includes(name)) continue;
        await a.eval(`__arena.camera(${JSON.stringify(look(v))})`);
        await sleep(700);
        await a.shot(`${dir}/${name}.png`);
      }
    }
    await a.eval(`__arena.camera(${JSON.stringify(look(map === 2 ? [3.4, 9.8, 3.4, 14, 8, -10] : [6, 1.7, 6, 20, 1.7, 20]))})`);
    await sleep(500);
    await a.eval('window.__calls = 0; window.__tris = 0; window.__n = 0; (function f() { const i = __arena.renderer().renderer.info.render; window.__calls += i.calls; window.__tris += i.triangles; window.__n++; requestAnimationFrame(f); })()');
    await sleep(8000);
    const stats = await a.eval(`({ ...__arena.perf(), calls: window.__calls / window.__n, tris: window.__tris / window.__n, frames: window.__n })`);
    console.log(`map ${map}`, JSON.stringify(stats));
  }
  const errs = errorsOf(a);
  if (errs.length) { failed = 1; console.log(JSON.stringify(errs).slice(0, 3000)); }
} finally { await r.close(); }
process.exit(failed);
