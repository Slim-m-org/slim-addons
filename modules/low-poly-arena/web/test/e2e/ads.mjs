// Every weapon at the hip, halfway and fully aimed, at three fields of view: one screenshot each, cropped round the screen centre.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

const OUT = process.env.ADS_OUT ?? `${SHOTS}/ads`;
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.PORT ?? 9490);
const FOVS = (process.env.FOVS ?? '80,105,120').split(',').map(Number);
const AIMS = [0, 0.5, 1];
const WEAPONS = (process.env.WEAPONS ?? '0,1,2,3,4,5,6,7').split(',').map(Number);
const r = await rig({ port: PORT });
let failed = 0;
try {
  const a = await r.open('ads', 'ua', 'Ada', { width: 1280, height: 720 });
  await sleep(3500);
  await a.eval('(() => { __arena.setQuality(1); __arena.start(); __arena.session().setOption("bots", 0); })()');
  await sleep(2500);
  await a.eval(`(() => { const s = __arena.session(); const m = s.me; m.body.x = 28; m.body.y = 0; m.body.z = 9; m.yaw = 0; m.pitch = 0;
    window.__aim = 0; Object.defineProperty(m, 'aim', { get: () => window.__aim, set: () => {}, configurable: true });
    const c = document.getElementById('cross'); if (c) c.style.display = 'none'; })()`);
  for (const fov of FOVS) {
    await a.eval(`__arena.setFov(${fov}); __arena.setQuality(1)`);
    for (const w of WEAPONS) {
      for (const aim of AIMS) {
        await a.eval(`(() => { const m = __arena.session().me; m.weapon = ${w}; window.__aim = ${aim}; m.punchP = m.punchY = 0; })()`);
        await sleep(aim === 0 ? 700 : 150);
        await a.shot(`${OUT}/w${w}-fov${fov}-aim${aim}.png`);
      }
    }
  }
  const errs = errorsOf(a);
  console.log(errs.length === 0 ? 'PASS' : 'FAIL', 'console clean', JSON.stringify(errs).slice(0, 400));
  if (errs.length) failed = 1;
} finally { await r.close(); }
process.exit(failed);
