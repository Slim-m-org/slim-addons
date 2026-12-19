// Landscape results stay reachable with eight finishers, a second finger cannot steal the wheel, and the hint follows the device.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const rect = (p, s) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; })()`);
try {
  for (const [label, w, h, touch] of [['land', 844, 390, true], ['phone', 390, 844, true], ['laptop', 1280, 720, false]]) {
    const a = await r.open(`r1-${label}`, 'u1', 'Ada', { width: w, height: h, touch });
    if (label === 'laptop') {
      await a.send('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(Navigator.prototype,'maxTouchPoints',{get:()=>10})" });
      const q = await (await fetch(`${r.base}/sessions?room=r1-lap2&user=u1&name=Ada`)).json();
      await a.send('Page.navigate', { url: 'about:blank' });
      await sleep(500);
      await a.send('Page.navigate', { url: `${q.url}&test=1` });
    }
    for (let i = 0; i < 60 && !(await a.eval('!!window.__rally')); i++) await sleep(250);
    await sleep(2000);
    await a.eval("__rally.session.sendCmd({ c: 'set', track: 2, bots: 2, laps: 3 })");
    await a.eval("__rally.session.sendCmd({ c: 'go' })");
    for (let i = 0; i < 60 && (await a.eval('__rally.session.phase')) !== 1; i++) await sleep(100);
    await sleep(1500);
    const hint = await a.eval("document.querySelector('.hud-hint').textContent");
    const shown = await a.eval("getComputedStyle(document.querySelector('.hud-hint')).display !== 'none'");
    if (label === 'laptop') check(/W A S D|Space/.test(hint), `${label}: a touch screen laptop keeps the keyboard hint (${hint})`);
    else check(shown && /wheel/.test(hint), `${label}: the wheel hint is shown (${shown} ${hint})`);
    for (let i = 0; i < 60 && (await a.eval('__rally.session.phase')) !== 2; i++) await sleep(200);
    if (label === 'phone') {
      const [l, t, rr, b] = await rect(a, '.tp-wheel');
      const y = (t + b) / 2;
      const W = rr - l;
      const P = (x, id) => ({ x, y, id });
      const steer = () => a.eval('__rally.touchPad.state.steer');
      await a.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [P(l + W * 0.05, 1)] });
      await sleep(150);
      check((await steer()) < -0.9, 'phone: the first finger holds left');
      await a.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [P(l + W * 0.05, 1), P(l + W * 0.5, 2)] });
      await sleep(150);
      check((await steer()) < -0.9, 'phone: a second finger in the middle does not take over');
      await a.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [P(l + W * 0.5, 2)] });
      await sleep(400);
      check((await steer()) < -0.9, 'phone: lifting the second finger keeps the first one steering');
      await a.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [P(l + W * 0.05, 1)] });
      await sleep(150);
      check((await steer()) === 0, 'phone: lifting the first finger centres the wheel');
    }
    await a.eval("(() => { const R = __rally.session.race; R.racers.forEach((x, i) => { x.finishMs = x.bot ? 150000 + i * 2345 : 149000; }); })()");
    for (let i = 0; i < 60 && (await a.eval('__rally.session.phase')) !== 3; i++) await sleep(250);
    await sleep(800);
    const box = await rect(a, '#results .box');
    const again = await rect(a, '#results .actions button');
    check(!!again && again[1] >= 0 && again[3] <= h && again[0] >= 0 && again[2] <= w, `${label}: Play again is on the screen (${again?.map(Math.round)} of ${w}x${h})`);
    if (label === 'land') {
      await a.eval("document.querySelector('#results .box').scrollTo(0, 0)");
      const top = await rect(a, '#results h2');
      check(box[1] >= 0 && top[1] >= 0, `land: the box starts on the screen (${box.map(Math.round)})`);
    }
    await a.shot(`${SHOTS}/review1-${label}-results.png`);
    check(errorsOf(a).length === 0, `${label}: console clean`);
    await a.close();
    await sleep(500);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
