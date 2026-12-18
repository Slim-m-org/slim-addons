// A late joiner watching a race: the HUD shows the watched kart's speed and a labelled place.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '800,450', extra: ['--window-size=800,450'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const ada = await r.open('r6', 'u1', 'Ada', { width: 800, height: 450 });
  await sleep(3000);
  await ada.eval("__rally.setScreen('lobby')");
  await ada.eval('__rally.settings.quality = 0; __rally.scene.setQuality(0)');
  await ada.eval("__rally.session.sendCmd({ c: 'set', bots: 2, laps: 2 })");
  await sleep(800);
  await ada.eval("__rally.session.sendCmd({ c: 'go' })");
  await sleep(5000);
  await ada.eval("document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))");
  const bea = await r.open('r6', 'u2', 'Bea', { width: 800, height: 450 });
  await sleep(9000);
  const spec = await bea.eval('__rally.session.spectating');
  check(spec === true, 'late joiner is spectating');
  const txt = await bea.eval("document.querySelector('#hud .speed b').textContent");
  const lbl = await bea.eval("document.querySelector('#hud .pos').textContent");
  console.log('speed', txt, 'pos', lbl);
  check(Number(txt) > 0, 'watched kart speed shown');
  check(/OF 8 - /.test(lbl), 'place readout names the watched driver');
  await bea.shot(`${SHOTS}/r6-spectate.png`);
  check(errorsOf(bea).length === 0, 'no console errors');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
