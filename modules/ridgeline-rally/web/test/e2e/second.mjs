// The second-pass screens at one size and theme: dialogs, lobby, race HUD, gas on a touch device without touching, results.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const [label, w, h, touchFlag, theme] = (process.env.VIEW ?? 'desk,1280,720,0,dark').split(',');
const touch = touchFlag === '1';
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}-${theme}: ${text}`); if (!ok) failed++; };
const tag = `${label}-${theme}`;
const click = (a, sel, text) => a.eval(`[...document.querySelectorAll('${sel}')].find((b) => b.textContent.includes('${text}')).click()`);
try {
  const a = await r.open(`sec-${tag}`, 'u1', 'Ada', { width: +w, height: +h, theme, touch });
  await sleep(2500);
  for (const [id, text] of [['how', 'How to play'], ['records', 'Records']]) {
    await click(a, '#start button', text);
    await sleep(800);
    await a.shot(`${SHOTS}/sec-${tag}-${id}.png`);
    if (id === 'how') {
      const fit = await a.eval("(() => { const b = document.querySelector('#how .box'); return [b.scrollHeight, b.clientHeight, innerHeight]; })()");
      console.log(`how box scroll ${fit[0]} client ${fit[1]} viewport ${fit[2]}`);
      if (touch) check(await a.eval("document.querySelector('#how .keys').innerText.includes('Brake')"), 'how to play shows touch controls');
    }
    await a.eval("document.querySelector('.modal.show .actions button:last-child').click()");
    await sleep(300);
  }
  await click(a, '#start button', 'Race');
  await sleep(700);
  await a.shot(`${SHOTS}/sec-${tag}-lobby.png`);
  await a.eval("__rally.session.sendCmd({ c: 'set', track: 2, bots: 3, laps: 2 }); __rally.session.sendCmd({ c: 'go' })");
  for (let i = 0; i < 60 && (await a.eval('__rally.session.phase')) !== 2; i++) await sleep(250);
  await sleep(3000);
  const speed = await a.eval('Math.hypot(__rally.session.driver.k.vx, __rally.session.driver.k.vz)');
  if (touch) check(speed > 5, `the kart moves with no button touched (${speed.toFixed(1)} m/s)`);
  await a.shot(`${SHOTS}/sec-${tag}-race.png`);
  check(errorsOf(a).length === 0, 'console clean');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
