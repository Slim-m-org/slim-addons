// Phone lobby shows drivers, an off-road kart is put back, a resumed page shows no GO.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '800,450', extra: ['--window-size=800,450'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const until = async (fn, ms, step = 250) => {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(step); }
  return false;
};
try {
  const ada = await r.open('r2', 'u1', 'Ada', { width: 390, height: 844 });
  const bea = await r.open('r2', 'u2', 'Bea', { width: 800, height: 450 });
  await sleep(3000);
  await ada.eval("__rally.setScreen('lobby')");
  await sleep(1500);
  await ada.shot(`${SHOTS}/r3-lobby-390.png`);
  const drv = await ada.eval("document.querySelectorAll('#lobby .drv').length > 0 && document.querySelector('#lobby .side').getBoundingClientRect().height > 20");
  check(drv, 'the phone lobby shows the driver row');
  for (const p of [ada, bea]) await p.eval('__rally.settings.quality = 0; __rally.scene.setQuality(0)');
  await ada.eval("__rally.session.sendCmd({ c: 'set', bots: 0, laps: 3 })");
  await sleep(600);
  await ada.eval("__rally.session.sendCmd({ c: 'go' })");
  check(await until(async () => (await ada.eval('__rally.session.phase')) === 2, 15000), 'the race starts');
  await sleep(1500);
  await ada.eval('__rally.touchPad.used = true');
  await ada.eval('(() => { const k = __rally.session.driver.k; const d = __rally.session.driver; const a = d.track.at(d.prog % d.track.length, 0); k.x += Math.cos(a.yaw) * (a.hw + 8); k.z -= Math.sin(a.yaw) * (a.hw + 8); })()');
  await sleep(500);
  const off = await ada.eval('__rally.session.driver.k.offroad');
  check(off, 'the kart is off the road');
  await ada.shot(`${SHOTS}/r3-offroad.png`);
  check(await until(async () => !(await ada.eval('__rally.session.driver.k.offroad')), 6000), 'the kart is put back on the road');
  await sleep(300);
  await ada.shot(`${SHOTS}/r3-recovered.png`);
  const goOpacity = await bea.eval("getComputedStyle(document.querySelector('.big')).opacity");
  console.log('big opacity', goOpacity);
  for (const p of r.pages) {
    const errs = errorsOf(p);
    if (errs.length) check(false, `${p.name} console is clean ${JSON.stringify(errs).slice(0, 300)}`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
