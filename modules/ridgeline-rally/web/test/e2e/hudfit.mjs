// The item box, the alert pill and the drift meter at every phone size and on a desktop: none may sit on another or on the touch buttons.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813), extra: ['--disable-site-isolation-trials', '--disable-features=IsolateSandboxedIframes,IsolateOrigins,site-per-process'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const PARTS = ['.itembox', '.alert', '.drift', '.speed', '.pos', '.mini', '.hud-tl', '.tp-wheel', '.tp-b', '.tp-d', '.tp-x', '.endclock', '.hud-hint'];
try {
  for (const [label, w, h, touch] of [['phone', 390, 844, true], ['land', 844, 390, true], ['desk', 1280, 720, false]]) {
    const a = await r.open(`fit-${label}`, 'u1', 'Ada', { width: w, height: h, touch });
    await sleep(2500);
    await a.eval("__rally.session.sendCmd({ c: 'set', track: 2, bots: 3, laps: 3 })");
    await a.eval("__rally.session.sendCmd({ c: 'go' })");
    for (let i = 0; i < 60 && (await a.eval('__rally.session.phase')) !== 2; i++) await sleep(250);
    if (touch) await a.touchDown(...(await a.eval("(() => { const q = document.querySelector('.tp-x').getBoundingClientRect(); return [q.x + 5, q.y + 5]; })()")));
    await a.eval("(() => { const q = (s) => document.querySelector(s); q('.itembox').classList.add('has'); q('.alert').classList.add('on'); q('.alert').textContent = 'Seeker locked on'; q('.drift').classList.add('on'); q('.drift i').style.width = '60%'; const c = q('.endclock'); c.style.opacity = 1; c.textContent = 'Waiting for Marguerite Okonkwo, Bartholomew Finch +3  23s'; q('.hud-hint').style.opacity = 1; })()");
    await sleep(300);
    const rects = await a.eval(`(() => Object.fromEntries(${JSON.stringify(PARTS)}.map((s) => { const e = document.querySelector(s); if (!e) return [s, null]; const q = e.getBoundingClientRect(); const on = q.width > 0 && getComputedStyle(e).display !== 'none'; return [s, on ? [q.left, q.top, q.right, q.bottom] : null]; })))()`);
    const names = Object.keys(rects).filter((k) => rects[k]);
    const clash = [];
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const p = rects[names[i]];
      const q = rects[names[j]];
      // The pad's buttons are round, so their corners may share a little empty space.
      const round = touch && [names[i], names[j]].every((n) => ['.itembox', '.tp-b', '.tp-d', '.tp-x'].includes(n));
      if (round && Math.hypot(p[0] + p[2] - q[0] - q[2], p[1] + p[3] - q[1] - q[3]) / 2 >= (p[2] - p[0] + q[2] - q[0]) / 2) continue;
      if (p[0] < q[2] - 1 && q[0] < p[2] - 1 && p[1] < q[3] - 1 && q[1] < p[3] - 1) clash.push(`${names[i]}+${names[j]}`);
    }
    check(clash.length === 0, `${label}: nothing overlaps ${clash.join(' ')}`);
    if (touch) check(!!rects['.hud-hint'], `${label}: the steering hint is shown on a phone`);
    const clock = rects['.endclock'];
    check(clock[0] >= 0 && clock[2] <= w, `${label}: the finish clock is on the screen (${clock.map(Math.round)})`);
    await a.shot(`${SHOTS}/hudfit-${label}.png`);
    check(errorsOf(a).length === 0, `${label}: console clean`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
