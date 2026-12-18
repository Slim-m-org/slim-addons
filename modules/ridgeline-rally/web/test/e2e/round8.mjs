// The How to play modal closes when a race starts under it.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '1280,720', extra: ['--window-size=1280,720'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const ada = await r.open('r8', 'u1', 'Ada', { width: 1280, height: 720 });
  await sleep(3000);
  await ada.eval("__rally.menus.open(__rally.menus.how)");
  await ada.eval("__rally.session.sendCmd({ c: 'set', bots: 2, laps: 2 })");
  await sleep(500);
  await ada.eval("__rally.session.sendCmd({ c: 'go' })");
  await sleep(3000);
  const open = await ada.eval("document.querySelectorAll('.modal.show, .show.modal').length + '|' + [...document.querySelectorAll('.show')].map(e => e.className).join(',')");
  console.log(open);
  check(await ada.eval('__rally.menus.modalOpen === null'), 'how to play closed once the race runs');
  await ada.shot(`${SHOTS}/r8-race.png`);
  check(errorsOf(ada).length === 0, 'no console errors');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
