// Keyboard, touch and saved settings, from a real page.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const click = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.disabled) return false; e.click(); return true; })()`);
const mine = (p) => p.eval('(() => { const f = __bay.frame(); const me = __bay.session.me(); const b = f.boats.find((q) => q.slot === me.slot); return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, cd: b.dashCd }; })()');
async function waitFor(fn, ms, step = 200) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(step); }
  return false;
}

const r = await rig({ port: Number(process.env.PORT ?? 9401) });
try {
  const a = await r.open('ctl', 'u1', 'Ada');
  await sleep(2500);
  check(await a.eval('__bay.screen()') === 'start', 'it opens on the start screen');
  await a.key('KeyD', 'keyDown');
  await sleep(300);
  check((await a.eval('__bay.input.move()'))[0] === 0, 'keys do nothing while the start screen is up');
  await a.key('KeyD', 'keyUp');
  await click(a, '[data-act=play]');
  await sleep(1000);
  check(await a.eval('__bay.audio.ready'), 'the sound system starts on Play');
  await a.key('KeyD', 'keyDown');
  await sleep(700);
  const moved = await mine(a);
  await a.key('KeyD', 'keyUp');
  check(moved.vx > 3, `holding D drives the boat to the right (speed ${moved.vx.toFixed(1)})`);
  await a.key('KeyW', 'keyDown');
  await a.key('KeyA', 'keyDown');
  await sleep(100);
  const diag = await a.eval('__bay.input.move()');
  check(Math.hypot(diag[0], diag[1]) <= 1.0001 && diag[0] < 0 && diag[1] < 0, 'two keys together stay a unit steer');
  await a.key('KeyW', 'keyUp');
  await a.key('KeyA', 'keyUp');
  await sleep(1500);
  await a.key('Space', 'keyDown');
  await a.key('Space', 'keyUp');
  await sleep(250);
  check((await mine(a)).cd > 1, 'Space dashes and starts the cooldown');
  await a.shot(`${SHOTS}/e2e-dash.png`);
  await sleep(2000);
  const cd = (await mine(a)).cd;
  const btn = await a.eval(`(() => { document.querySelector('#topbar [data-act=help]').focus(); return document.activeElement.dataset.act; })()`);
  await a.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
  await a.send('Input.dispatchKeyEvent', { type: 'char', text: ' ', key: ' ', code: 'Space' });
  await a.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
  await sleep(200);
  check(btn === 'help' && await a.eval(`!document.getElementById('help').classList.contains('hidden')`) && (await mine(a)).cd <= cd, 'Space on a focused button presses the button, not a dash');
  await a.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });

  await a.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await a.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 400, id: 1 }] });
  await a.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120, y: 340, id: 1 }] });
  await sleep(150);
  const steer = await a.eval('__bay.input.move()');
  check(steer[1] < -0.8 && Math.abs(steer[0]) < 0.2, `dragging up on the left steers up (${steer.map((v) => v.toFixed(2))})`);
  check(await a.eval(`document.getElementById('stick').style.display === 'block'`), 'the stick is drawn while dragging');
  await a.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(100);
  check((await a.eval('__bay.input.move()'))[1] === 0, 'letting go stops the steer');
  check(await a.eval(`document.body.classList.contains('touch')`), 'touch controls switch on after a touch');

  const slider = await a.eval(`(() => { const i = document.getElementById('sfx'); i.value = '30'; i.dispatchEvent(new Event('input', { bubbles: true })); return __bay.prefs.prefs.sfx; })()`);
  check(Math.abs(slider - 0.3) < 1e-9, 'the effects slider changes the setting');
  await click(a, '[data-act=shake][data-v="0.5"]');
  await sleep(2600);
  await a.close();
  const b = await r.open('ctl', 'u1', 'Ada');
  await sleep(3000);
  check(await b.eval('Math.abs(__bay.prefs.prefs.sfx - 0.3) < 1e-9 && __bay.prefs.prefs.shake === 0.5'), 'saved settings come back on the next visit');
  check(await b.eval('__bay.fx.shakeScale === 0.5'), 'the saved shake level is applied');
  check(errorsOf(b).length === 0, `console is clean ${JSON.stringify(errorsOf(b)).slice(0, 200)}`);
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
