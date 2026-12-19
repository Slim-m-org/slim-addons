// A short three player game, then the end screen on a phone: standings, awards, gallery, a picture and the collage, by touch.
import { errorsOf, rig, say, SHOTS, sleep, state, until } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 8814) });
let failed = false;
const fail = (m) => { failed = true; console.log('FAIL', m); };
try {
  const phone = { width: 390, height: 844, mobile: true };
  const pages = [await r.open('res', 'u1', 'Ada', { width: 1100, height: 700 }), await r.open('res', 'u2', 'Bo', phone), await r.open('res', 'u3', 'Cy', phone)];
  for (const p of pages) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of pages) await p.eval('window.__inkwell.enter()');
  await sleep(300);
  const host = pages[0];
  await host.eval('window.__inkwell.session.setSettings({ rounds: 1, drawSec: 45 })');
  await host.eval('window.__inkwell.actions.start()');
  for (let t = 0; t < 3; t++) {
    await until(async () => (await state(host))?.phase === 'choose', 12000);
    const st = await state(host);
    let di = -1;
    for (let i = 0; i < 3; i++) if ((await state(pages[i])).me === st.drawer) di = i;
    const d = pages[di];
    await sleep(300);
    await d.eval('window.__inkwell.actions.pick(0)');
    await until(async () => (await state(d))?.phase === 'draw');
    await sleep(200);
    const word = await d.eval('window.__inkwell.session.myWord');
    const sess = 'window.__inkwell.session';
    const kinds = [[2, 0xe5484d], [3, 0x3e63dd], [1, 0x1b1d2e], [6, 0x46b36b]];
    for (let k = 0; k < kinds.length; k++) {
      const [kind, color] = kinds[k];
      await d.eval(`${sess}.draw({ id: ${k + 1 + t * 10}, kind: ${kind}, color: ${color}, width: ${k % 3}, at: 0, pts: [${100 + k * 120}, ${100 + k * 40}, ${260 + k * 120}, ${240 + k * 60}] })`);
    }
    await sleep(300);
    for (let k = 1; k <= 2; k++) { await say(pages[(di + k) % 3], word); await sleep(500); }
    await until(async () => (await state(host))?.phase === 'reveal', 8000);
    if (t === 0) await pages[(di + 1) % 3].shot(`${SHOTS}/r1-reveal-phone.png`);
  }
  await until(async () => (await state(host))?.phase === 'results', 20000);
  await sleep(600);
  const guest = pages[1];
  await guest.shot(`${SHOTS}/r2-results-phone.png`);
  await pages[0].shot(`${SHOTS}/r2-results-desktop.png`);
  const n = await guest.eval('document.querySelectorAll(".gallery .shot").length');
  if (n !== 3) fail(`gallery has ${n}, wanted 3`);
  const tap = async (p, sel) => {
    const [x, y] = await p.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await sleep(100);
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(500);
  };
  await tap(guest, '.gallery .shot');
  const open = await guest.eval('document.querySelector(".lightbox").classList.contains("on") && document.querySelector(".lightbox img").naturalWidth');
  if (!open) fail('tapping a drawing did not open it');
  await guest.shot(`${SHOTS}/r3-picture-phone.png`);
  await tap(guest, '[aria-label="Close"]');
  if (await guest.eval('document.querySelector(".lightbox").classList.contains("on")')) fail('close did nothing');
  await tap(guest, '.galhead .ui-btn');
  const w = await guest.eval('document.querySelector(".lightbox img").naturalWidth');
  if (!w || w < 800) fail(`collage width ${w}`);
  await guest.shot(`${SHOTS}/r4-collage-phone.png`);
  await tap(guest, '[aria-label="Close"]');
  if (await guest.eval('getComputedStyle(document.querySelector(".endrow .ui-btn")).display !== "none"')) fail('a guest still has a button to end the results');
  await tap(host, '.endrow .ui-btn');
  await until(async () => (await state(host))?.phase === 'lobby', 4000).catch(() => fail('Back to lobby did nothing'));
  for (const p of pages) for (const e of errorsOf(p)) fail(`${p.name}: ${e.text}`);
} catch (e) {
  fail(e.stack ?? String(e));
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
