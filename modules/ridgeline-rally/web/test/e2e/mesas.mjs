// The desert mesas stand on the floor from base to cap: looked at from the track in four directions.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const a = await r.open('mesas', 'u1', 'Ada', { width: 1280, height: 720 });
  await sleep(2500);
  await a.eval("__rally.session.sendCmd({ c: 'set', track: 2, bots: 1, laps: 2 }); __rally.session.sendCmd({ c: 'go' })");
  for (let i = 0; i < 480 && (await a.eval('__rally.session.phase')) !== 2; i++) await sleep(250);
  check((await a.eval('__rally.session.phase')) === 2 && (await a.eval('__rally.session.def.id')) === 2, 'racing on the dunes');
  await a.eval('__rally.scene.chase = () => {}');
  for (let k = 0; k < 4; k++) {
    await a.eval(`(() => { const t = __rally.session.race.track; let cx = 0, cz = 0; for (let i = 0; i < t.n; i++) { cx += t.px[i] / t.n; cz += t.pz[i] / t.n; } const c = __rally.scene.camera; c.position.set(cx, 60, cz); const ang = ${k} * Math.PI / 2 + 0.6; c.lookAt(cx + Math.cos(ang) * 1000, 70, cz + Math.sin(ang) * 1000); })()`);
    await sleep(400);
    await a.shot(`${SHOTS}/mesas-${k}.png`);
  }
  check(errorsOf(a).length === 0, 'console clean');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
