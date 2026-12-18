// Phone countdown with the lettering hidden, a farther phone camera, and an oil patch drawn on the road.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '800,450', extra: ['--window-size=800,450'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const ada = await r.open('r4', 'u1', 'Ada', { width: 390, height: 844 });
  await sleep(3000);
  await ada.eval("__rally.setScreen('lobby')");
  await ada.eval('__rally.settings.quality = 0; __rally.scene.setQuality(0)');
  await ada.eval("__rally.session.sendCmd({ c: 'set', bots: 2, laps: 1 })");
  await sleep(600);
  await ada.eval("__rally.session.sendCmd({ c: 'go' })");
  await sleep(2500);
  await ada.shot(`${SHOTS}/r4-countdown-390.png`);
  const hidden = await ada.eval('__rally.scene.trackMesh.gantrySign.visible === false');
  check(hidden, 'gantry lettering hidden on a phone at the line');
  await sleep(4500);
  await ada.eval("__rally.session.race.slicks.push({ id: 900, x: __rally.session.driver.k.x + Math.sin(__rally.session.driver.k.yaw) * 14, z: __rally.session.driver.k.z + Math.cos(__rally.session.driver.k.yaw) * 14, owner: 7, age: 0 })");
  await sleep(700);
  await ada.shot(`${SHOTS}/r4-slick-390.png`);
  const n = await ada.eval('__rally.scene.slicks.group.children.length');
  check(n >= 1, `oil patch mesh present (${n})`);
  check(errorsOf(ada).length === 0, 'no console errors');
} finally {
  for (const p of r.pages) await p.close?.();
  await r.stop?.();
}
process.exit(failed ? 1 : 0);
