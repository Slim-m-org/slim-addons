// A real race at speed: wind streaks and the drift meter on screen, with the keys held down.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  for (const [label, w, h] of [['desk', 1280, 720], ['phone', 390, 844]]) {
    const a = await r.open(`feel-${label}`, 'u1', 'Ada', { width: w, height: h, touch: label === 'phone' });
    await sleep(2500);
    await a.eval("__rally.session.sendCmd({ c: 'set', bots: 3, laps: 3 })");
    await a.eval("__rally.session.sendCmd({ c: 'go' })");
    for (let i = 0; i < 60 && (await a.eval('__rally.session.phase')) !== 2; i++) await sleep(250);
    if (label === 'desk') await a.key('KeyW');
    else await a.touchDown(...(await a.eval("(() => { const q = document.querySelector('.tp-x').getBoundingClientRect(); return [q.x + 5, q.y + 5]; })()")));
    await sleep(3100);
    const sp = await a.eval('Math.hypot(__rally.session.driver.k.vx, __rally.session.driver.k.vz)');
    check(sp > 24, `${label}: up to speed ${sp.toFixed(1)}`);
    await a.shot(`${SHOTS}/feel-${label}-speed.png`);
    if (label === 'desk') {
      await a.key('Space');
      await a.key('KeyA');
      for (let i = 0; i < 40 && !((await a.eval('__rally.session.driver.k.driftT')) > 0.4); i++) await sleep(250);
      check(await a.eval('__rally.session.driver.k.drift') === -1, 'desk: space and a turn start a drift');
      const bar = await a.eval("(() => { const d = document.querySelector('.drift'); const q = d.getBoundingClientRect(); return [getComputedStyle(d).opacity, d.className, q.x, q.y, q.width, q.height, d.firstChild.style.width, d.children.length]; })()");
      console.log(JSON.stringify(bar));
      check(Number(bar[0]) > 0.9 && parseFloat(bar[6]) > 5 && bar[7] === 3, 'desk: the drift meter shows its fill and two ticks');
      await a.shot(`${SHOTS}/feel-desk-drift.png`);
      await a.key('Space', 'keyUp');
      await a.key('KeyA', 'keyUp');
    }
    check(errorsOf(a).length === 0, `${label}: console clean`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
