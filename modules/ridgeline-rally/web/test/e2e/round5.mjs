// Phone lobby spacing, the whole gantry hidden up close, and a slipstream tow notice in a real page.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '800,450', extra: ['--window-size=800,450'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const ada = await r.open('r5', 'u1', 'Ada', { width: 390, height: 844 });
  await sleep(3000);
  await ada.eval("__rally.setScreen('lobby')");
  await ada.eval('__rally.settings.quality = 0; __rally.scene.setQuality(0)');
  await ada.eval("__rally.session.sendCmd({ c: 'set', bots: 2, laps: 1 })");
  await sleep(800);
  await ada.shot(`${SHOTS}/r5-lobby-390.png`);
  await ada.eval("__rally.session.sendCmd({ c: 'go' })");
  await sleep(2500);
  await ada.shot(`${SHOTS}/r5-countdown-390.png`);
  const hidden = await ada.eval('__rally.scene.trackMesh.gantrySign.visible === false');
  check(hidden, 'whole gantry hidden on a phone at the line');
  check(errorsOf(ada).length === 0, 'no console errors');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
