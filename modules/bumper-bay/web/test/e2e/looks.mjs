// Screenshots of every screen at desktop and phone size, plus the panels, for a person to look at.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const click = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.disabled) return false; e.click(); return true; })()`);
const r = await rig({ port: Number(process.env.PORT ?? 9391) });
try {
  const sizes = { desk: [1280, 720], phone: [390, 844], tablet: [820, 1180], small: [800, 450] };
  for (const [label, [w, h]] of Object.entries(sizes)) {
    const a = await r.open(`looks-${label}`, 'u1', 'Ada', { width: w, height: h });
    await sleep(2500);
    await a.shot(`${SHOTS}/looks-${label}-start.png`);
    await click(a, '[data-act=help]');
    await sleep(300);
    await a.shot(`${SHOTS}/looks-${label}-help.png`);
    await a.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(200);
    check(await a.eval(`document.getElementById('help').classList.contains('hidden')`), `${label}: Escape closes the help`);
    await click(a, '[data-act=settings]');
    await sleep(300);
    await a.shot(`${SHOTS}/looks-${label}-settings.png`);
    await click(a, '#settings [data-act=close]');
    await click(a, '[data-act=play]');
    await sleep(700);
    await a.shot(`${SHOTS}/looks-${label}-lobby.png`);
    const fit = await a.eval(`(() => { const s = document.querySelector('#lobby .foot .ui-btn'); const b = s.getBoundingClientRect(); return b.bottom <= innerHeight && b.top >= 0; })()`);
    check(fit, `${label}: the start button is on screen in the lobby`);
    await click(a, '[data-act=start]');
    await sleep(1500);
    await a.shot(`${SHOTS}/looks-${label}-countdown.png`);
    await sleep(6000);
    await a.shot(`${SHOTS}/looks-${label}-play.png`);
    check(errorsOf(a).length === 0, `${label}: console is clean ${JSON.stringify(errorsOf(a)).slice(0, 200)}`);
  }
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
