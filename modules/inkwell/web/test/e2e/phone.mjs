// A phone-sized drawer draws with a finger, the others see it, and the next wait shows it with its word.
import { errorsOf, rig, say, SHOTS, sleep, state, until } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 9430) });
const inked = (p) => p.eval('(() => { const c = document.querySelector(".paper canvas") ?? document.querySelector("canvas.paper"); const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128 && d[i] < 90 && d[i + 1] < 90) n++; return n; })()');
try {
  const pages = [];
  for (const [i, n] of ['Ada', 'Bo', 'Cy', 'Di'].entries()) pages.push(await r.open('phone', `u${i + 1}`, n, { width: 390, height: 844, mobile: true }));
  for (const p of pages) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of pages) await p.eval('window.__inkwell.enter()');
  await sleep(500);
  await pages[0].shot(`${SHOTS}/phone-lobby.png`);
  await pages[0].eval('window.__inkwell.session.setSettings({ rounds: 1, drawSec: 45 })');
  await pages[0].eval('window.__inkwell.actions.start()');
  await until(async () => (await state(pages[0]))?.phase === 'choose');
  const ids = await Promise.all(pages.map((p) => state(p)));
  const d = pages[ids.findIndex((s) => s.me === s.drawer)];
  const rest = pages.filter((p) => p !== d);
  await d.eval('window.__inkwell.actions.pick(0)');
  await until(async () => (await state(d))?.phase === 'draw');
  await sleep(400);
  const [x, y, w, h] = await d.eval('(() => { const b = document.querySelector(".paper").getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()');
  const at = (i) => [{ x: x + w * (0.5 + 0.25 * Math.cos(i / 5)), y: y + h * (0.5 + 0.3 * Math.sin(i / 5)) }];
  await d.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let i = 1; i <= 32; i++) await d.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i) });
  await d.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(700);
  check(await inked(d) > 200, 'a finger draws on the sheet');
  for (const p of rest) check(await inked(p) > 200, `${p.name} sees the drawing`);
  await rest[0].shot(`${SHOTS}/phone-guess.png`);
  const strip = await rest[0].eval('(() => { const s = document.querySelector(".scores"); return [s.scrollWidth <= s.clientWidth + 1, getComputedStyle(s).maskImage]; })()');
  check(strip[0] && strip[1] === 'none', `four scores fit without a fade (${strip})`);
  const hit = await rest[0].eval('(() => { const row = document.querySelector(".sc.drawing"); const t = row.querySelector(".pts"); t.textContent = "1840 pts"; const g = document.createRange(); g.selectNodeContents(t); const a = g.getBoundingClientRect(), b = row.querySelector(".mark").getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; })()');
  check(!hit, 'the pencil does not cover a four-digit score');
  await rest[0].shot(`${SHOTS}/phone-strip.png`);
  const word = await d.eval('window.__inkwell.session.myWord');
  for (const p of rest) { await say(p, word); await sleep(300); }
  await until(async () => (await state(d))?.phase === 'choose', 20000);
  await sleep(500);
  const now = await Promise.all(pages.map((p) => state(p)));
  const waiting = pages.find((_, i) => now[i].me !== now[i].drawer);
  check((await waiting.eval('document.querySelector(".lastshot")?.textContent ?? ""')).includes(word), 'the wait shows the last drawing and its word');
  const fits = await waiting.eval('(() => { const a = document.querySelector(".lastshot").getBoundingClientRect(), b = document.querySelector(".over.on").getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; })()');
  check(fits, 'and it fits the box');
  await waiting.shot(`${SHOTS}/phone-wait.png`);
  for (const p of pages) check(errorsOf(p).length === 0, `${p.name}: console clean`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
