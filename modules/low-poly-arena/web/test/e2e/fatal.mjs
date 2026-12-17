// The disconnected screen in both themes, and that Escape does not bring the pause card back over it.
import { mkdirSync } from 'node:fs';
import { SHOTS, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ max: 4, port: 9336 });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  for (const theme of ['dark', 'light']) {
    const p = await r.open(`f-${theme}`, `u-${theme}`, 'Tester', { theme });
    for (let i = 0; i < 120; i++) {
      if ((await p.eval(`window.__arena ? __arena.net().status : ''`).catch(() => '')) === 'online') break;
      await sleep(500);
    }
    await p.eval('__arena.start()');
    await r.admin(`bye?user=u-${theme}&reason=removed`);
    await sleep(1500);
    await p.key('Escape');
    await sleep(800);
    const shown = await p.eval(`JSON.stringify({ fatal: !document.getElementById('fatal').classList.contains('hidden'), overlay: !document.getElementById('overlay').classList.contains('hidden'), color: getComputedStyle(document.querySelector('#fatal h2')).color, bg: getComputedStyle(document.getElementById('fatal')).backgroundColor })`);
    console.log(theme, shown);
    const v = JSON.parse(shown);
    check(v.fatal && !v.overlay, `${theme}: the fatal screen shows and no pause card is over it`);
    await p.shot(`${SHOTS}/fatal-${theme}-1280x720.png`);
    await p.close();
  }
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
