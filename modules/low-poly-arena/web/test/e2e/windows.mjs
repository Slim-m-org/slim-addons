// Pictures of the town's windows from inside and from outside, at a few houses. Looks only; it asserts a clean console.
// QUALITY picks the level, PICKS the opening indices (comma list), SHOTS the folder and PREFIX the file names.
import { mkdirSync, readFileSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9562) });
// The opening list comes from OPENINGS in the layout, written out by the caller: OPENINGS=<json file>.
const OPENINGS = JSON.parse(readFileSync(process.env.OPENINGS, 'utf8'));
const PREFIX = process.env.PREFIX ?? 'win';
let failed = 0;
try {
  const page = await r.open('square', 'u1', 'Ada', { width: 800, height: 500 });
  await sleep(2500);
  await page.eval("__arena.session().setOption('mode', 2)");
  for (let i = 0; i < 120 && !(await page.eval('!!__arena.session().host?.ext?.survival && __arena.session().world.id === 4')); i++) await sleep(250);
  await page.eval('__arena.start()');
  await page.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => page.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  await sv('sv.breakMs = 600000; sv.step = () => {}; sv.foes = []; return 0;');
  await sleep(1500);
  await page.eval("(() => { const st = document.createElement('style'); st.textContent = '.sv .banner, .sv .wave, .sv .goal, .sv .count, .hud { display: none !important }'; document.head.append(st); })()");
  const picks = (process.env.PICKS ?? '0,6,12,18,24,30').split(',').map(Number);
  for (const i of picks) {
    const o = OPENINGS[i];
    if (!o) continue;
    const views = {
      inside: { x: o.x + o.dx * 1.4, y: 1.6, z: o.z + o.dz * 1.4, yaw: Math.atan2(o.dx, o.dz), pitch: 0 },
      outside: { x: o.x - o.dx * 5, y: 1.6, z: o.z - o.dz * 5, yaw: Math.atan2(-o.dx, -o.dz), pitch: 0 },
    };
    for (const [name, cam] of Object.entries(views)) {
      await page.eval(`__arena.camera(${JSON.stringify(cam)})`);
      await sleep(900);
      await page.shot(`${SHOTS}/${PREFIX}-${i}-${name}.png`);
    }
  }
  const errs = errorsOf(page);
  if (errs.length) { failed++; console.log('FAIL console', errs.slice(0, 5)); }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
