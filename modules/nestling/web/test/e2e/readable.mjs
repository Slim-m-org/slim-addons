// The buttons and the note on the turn bar must be readable on your own turn, in both themes and on a landscape phone.
import { SHOTS, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8881), max: 5 });
const ratio = (p, sel) => p.eval(`(() => {
  const lum = (c) => { const v = c.match(/[\\d.]+/g).slice(0, 3).map(Number).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const el = document.querySelector(${JSON.stringify(sel)});
  if (!el) return -1;
  let bg = el; let b = 'rgba(0, 0, 0, 0)';
  while (bg && /rgba\\(.*, 0\\)|transparent/.test(b)) { b = getComputedStyle(bg).backgroundColor; bg = bg.parentElement; }
  const f = lum(getComputedStyle(el).color); const g = lum(b);
  return (Math.max(f, g) + 0.05) / (Math.min(f, g) + 0.05);
})()`);
try {
  for (const [theme, w, h, tag] of [['dark', 1280, 800, 'dark-desk'], ['light', 1280, 800, 'light-desk'], ['dark', 844, 390, 'dark-land'], ['light', 844, 390, 'light-land']]) {
    const room = `rd-${tag}`;
    const a = await r.open(room, 'u1', 'Ada', { width: w, height: h, theme, mobile: w < 900 });
    await sleep(1200);
    await a.eval('window.__nestling.enter()');
    const b = await r.open(room, 'u2', 'Ben', { theme });
    await sleep(1200);
    await b.eval('window.__nestling.enter()');
    await until(async () => (await screen(b)) === 'lobby');
    await b.eval("document.querySelector('[data-go=start]')?.click()").catch(() => undefined);
    await a.eval("document.querySelector('[data-go=start]')?.click()");
    await until(async () => (await view(a))?.phase === 'setup');
    await until(async () => a.eval("!!document.querySelector('.turn .nudgenote') || !!document.querySelector('.turn .ui-btn')"), 10000);
    await a.eval("[...document.querySelectorAll('.turn .ui-btn')].find((x) => x.textContent === 'Nudge')?.click()");
    await until(async () => a.eval("!!document.querySelector('.turn .nudgenote')"), 5000);
    const yours = await a.eval("document.querySelector('.turn').classList.contains('yours')");
    const btn = await ratio(a, '.turn.yours .ui-btn');
    const note = await ratio(a, '.turn.yours .nudgenote');
    check(yours, `${tag}: the turn bar is marked as yours`);
    check(btn >= 4.5, `${tag}: the button text has contrast ${btn.toFixed(1)}`);
    check(note >= 4.5, `${tag}: the note has contrast ${note.toFixed(1)}`);
    await a.shot(`${SHOTS}/readable-${tag}.png`);
    await a.close();
    await b.close();
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
