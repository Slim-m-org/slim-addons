// The first-tower square stays under the placement ghost, and the send buttons are big enough for a thumb.
import { errorsOf, rig, sleep } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ max: 4 });
// Counts gold-ish pixels inside the hint square: the hint fill and edge are the only strong yellow on the map.
const gold = (page, x, y, half) => page.eval(`(() => { const c = document.querySelector('canvas'); const k = c.getContext('2d'); const d = c.width / c.getBoundingClientRect().width; const im = k.getImageData(Math.round((${x} - ${half}) * d), Math.round((${y} - ${half}) * d), Math.round(${half} * 2 * d), Math.round(${half} * 2 * d)).data; let n = 0; for (let i = 0; i < im.length; i += 4) if (im[i] > 220 && im[i + 1] > 170 && im[i + 2] < 120) n++; return n; })()`);
try {
  const a = await r.open('first', 'u1', 'Ada'); await sleep(2500);
  await a.eval('__siege.play()'); await sleep(600);
  await a.eval("document.querySelector('[data-act=\"start\"]').click()"); await sleep(1500);
  const spot = await a.eval('__siege.hintCell()');
  const [x, y] = await a.eval(`__siege.toScreen(${spot[0]} + 0.5, ${spot[1]} + 0.5)`);
  const cs = await a.eval('__siege.renderer.cs');
  const before = await gold(a, x, y, cs * 0.5);
  await a.eval("document.querySelector('[data-act=\"shop\"][data-v=\"0\"]').click()");
  await a.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - cs * 3, y: y + cs * 2 });
  await sleep(600);
  const during = await gold(a, x, y, cs * 0.5);
  check(before > 20, `the square is drawn before a tower is picked (${before})`);
  check(during > 20, `the square is still drawn with a tower picked (${during})`);

  const p = await r.open('first', 'u2', 'Ben', { width: 390, height: 844, touch: true }); await sleep(2500);
  await p.eval('__siege.play()'); await sleep(800);
  const host = (await a.eval('__siege.session.hostId === __siege.session.you')) ? a : p;
  await host.eval("document.querySelector('[data-act=\"start\"]').click()"); await sleep(2000);
  const hs = await p.eval(`[...document.querySelectorAll('[data-act="give"]')].filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().height))`);
  check(hs.length > 0 && hs.every((h) => h >= 40), `send buttons are at least 40 px high on a phone (${hs})`);
  check(errorsOf(a).length + errorsOf(p).length === 0, 'console clean');
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
