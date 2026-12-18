// A phone late joiner sees the race (spectate view), not the start menu, and can switch driver by touch.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '800,450', extra: ['--window-size=800,450'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const ada = await r.open('r7', 'u1', 'Ada', { width: 800, height: 450 });
  await sleep(3000);
  await ada.eval("__rally.setScreen('lobby')");
  await ada.eval('__rally.settings.quality = 0; __rally.scene.setQuality(0)');
  await ada.eval("__rally.session.sendCmd({ c: 'set', bots: 2, laps: 2 })");
  await sleep(800);
  await ada.eval("__rally.session.sendCmd({ c: 'go' })");
  await sleep(5000);
  await ada.eval("document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))");
  const bea = await r.open('r7', 'u2', 'Bea', { width: 390, height: 844 });
  for (const t of [1500, 2500, 4000]) {
    await sleep(t);
    const s = await bea.eval("JSON.stringify({ spec: __rally.session.spectating, phase: __rally.session.phase, menu: !!document.querySelector('.start.show, #start.show'), shown: [...document.querySelectorAll('.show')].map(e => e.className) })");
    console.log('late', t, s);
  }
  const shown = await bea.eval("[...document.querySelectorAll('.show')].map(e => e.className).join('|')");
  check(!/start/.test(shown), `start menu hidden for a spectator (${shown})`);
  const hint = await bea.eval("document.querySelector('#hud .watch')?.textContent ?? ''");
  check(/Tap here/i.test(hint), `touch hint (${hint})`);
  const before = await bea.eval('__rally.session.watchSlot');
  await bea.eval("document.querySelector('#hud .watch').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
  await sleep(300);
  const after = await bea.eval('__rally.session.watchSlot');
  check(before !== after, `tap switches driver (${before} -> ${after})`);
  await bea.shot(`${SHOTS}/r7-late-390.png`);
  check(errorsOf(bea).length === 0, 'no console errors');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
