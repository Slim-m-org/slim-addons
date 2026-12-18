// Looks at the new routes and rooms of a map from fixed viewpoints: MAP=0 for Arena, 2 for Brine Works, 1 for Pine Ridge.
// GPU=1 draws with the machine's graphics card. PORT and SHOTS pick the debugging port and the folder for the pictures.
import { mkdirSync } from 'node:fs';
import { SHOTS, rig, sleep } from './lib.mjs';
import { VIEWS } from './mapviews.mjs';

mkdirSync(SHOTS, { recursive: true });
const map = Number(process.env.MAP ?? 0);
const views = VIEWS[map];
const aim = (from, to) => ({ x: from[0], y: from[1], z: from[2], yaw: Math.atan2(-(to[0] - from[0]), -(to[2] - from[2])), pitch: Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2])) });
const r = await rig();
try {
  const p = await r.open('maps' + map, 'u1', 'Ada', { width: 1600, height: 900 });
  await sleep(4000);
  await p.eval(`__arena.session().setOption('map', ${map}); __arena.session().setOption('bots', 0)`);
  await sleep(3000);
  await p.eval('__arena.start(); __arena.setQuality(3)');
  await sleep(2500);
  for (const [name, [from, to]] of Object.entries(views)) {
    if (process.env.ONLY && !process.env.ONLY.split(',').some((o) => name.includes(o))) continue;
    await p.eval(`__arena.camera(${JSON.stringify(aim(from, to))})`);
    await sleep(900);
    await p.shot(`${SHOTS}/m${map}-${name}.png`);
  }
  console.log('map', await p.eval('__arena.session().world.id'));
} finally { await r.close(); }
