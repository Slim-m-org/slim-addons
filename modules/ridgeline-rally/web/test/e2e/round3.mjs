// Phone HUD spacing, the gantry from behind, the toast clears on item use, a short results table.
import { mkdirSync } from 'node:fs';
import { SHOTS, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '800,450', extra: ['--window-size=800,450'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const ada = await r.open('r3', 'u1', 'Ada', { width: 390, height: 844 });
  await sleep(3000);
  await ada.eval("__rally.setScreen('lobby')");
  await ada.eval('__rally.settings.quality = 0; __rally.scene.setQuality(0)');
  await ada.eval("__rally.session.sendCmd({ c: 'set', bots: 2, laps: 1 })");
  await sleep(600);
  await ada.eval("__rally.session.sendCmd({ c: 'go' })");
  await sleep(2500);
  await ada.shot(`${SHOTS}/r3b-countdown-390.png`);
  await sleep(4500);
  await ada.eval('__rally.touchPad.used = true');
  await sleep(1000);
  await ada.shot(`${SHOTS}/r3b-race-390.png`);
  const gap = await ada.eval("(() => { const a = document.querySelector('.itembox').getBoundingClientRect(); const b = document.querySelector('.tp-d').getBoundingClientRect(); const c = document.querySelector('.tp-x').getBoundingClientRect(); return Math.min(...[b, c].map((x) => Math.hypot(x.x + x.width / 2 - a.x - a.width / 2, x.y + x.height / 2 - a.y - a.height / 2) - (x.width + a.width) / 2)); })()");
  check(gap >= 8, `item box clears the touch buttons (${gap}px)`);
} finally {
  for (const p of r.pages) await p.close?.();
  await r.stop?.();
}
process.exit(failed ? 1 : 0);
