// Phone sizes: 360x640 portrait, 844x390 landscape lobby, with seven rivals, by touch.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep, tapAt } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
async function waitFor(fn, ms, step = 150) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(step); }
  return false;
}

const r = await rig({ port: Number(process.env.PORT ?? 8816) });
try {
  for (const [name, w, h] of [['p360', 360, 640], ['l844', 844, 390]]) {
    const a = await r.open(`ph-${name}`, 'u1', 'Ada', { width: w, height: h, touch: true, dark: true });
    await sleep(1800);
    await a.eval(`document.querySelector('[data-act=play]').click()`);
    await sleep(600);
    await a.shot(`${SHOTS}/${name}-lobby.png`);
    const inView = await a.eval(`(() => { const m = [...document.querySelectorAll('#lobby [data-act=mode]')][0].getBoundingClientRect(); const s = document.querySelector('#lobby [data-act=start]').getBoundingClientRect(); return m.bottom <= innerHeight && s.bottom <= innerHeight; })()`);
    check(inView, `${name}: the mode buttons and Start are both on screen in the lobby`);
    check(await a.eval(`document.querySelector('#lobby [data-act=start]').textContent.startsWith('Start ')`), `${name}: Start names the mode`);
    await a.eval(`__sf.session.command({ c: 'set', mode: 2, bots: 7, botLevel: 1, rounds: 3 }); __sf.session.command({ c: 'start' })`);
    check(await waitFor(async () => (await a.eval('__sf.state()?.ph')) === 2, 60000), `${name}: the race starts`);
    await sleep(2500);
    const lay = await a.eval('__sf.layout()');
    check(lay.minis.length >= 2 && lay.minis.length < 7, `${name}: fewer than seven rivals get a board (${lay.minis.length})`);
    const piece = () => a.eval('(() => { const c = __sf.session.local.engine.cur; return c ? c.rot : -1; })()');
    const rot0 = await piece();
    const lowest = Math.max(...lay.minis.map((m) => m.y + m.h));
    const tx = lay.minis[0].x + lay.minis[0].w / 2;
    await tapAt(a, tx, lowest + 3);
    await sleep(150);
    check(await piece() === rot0 || (await a.eval('__sf.session.local.engine.placed')) > 0, `${name}: a tap in the rivals' area does not turn the piece`);
    const btn = await a.eval(`[...document.querySelectorAll('#pad button')].map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.b, Math.round(r.height)]; })`);
    const small = btn.filter(([, hh]) => hh > 0 && hh < 48);
    if (name === 'p360') check(small.length === 0, `${name}: every pad button is at least 48 px tall ${JSON.stringify(btn)}`);
    await a.eval('document.querySelector("#hud [data-act=help]").click()');
    await sleep(300);
    check(await a.eval(`document.getElementById('help').textContent.includes('Buttons.') && !document.getElementById('help').querySelector('.ui-kbd')`), `${name}: help leads with touch controls and has no key list`);
    await a.eval('document.querySelector("#help [data-act=close]").click()');
    await sleep(200);
    await a.shot(`${SHOTS}/${name}-race.png`);
    const banner = await a.eval(`(() => { const b = document.getElementById('banner'); const hb = document.querySelector('#hud [data-act=help]').getBoundingClientRect(); const r = b.classList.contains('hidden') ? null : b.getBoundingClientRect(); return r ? r.top < hb.bottom && r.bottom > hb.top && r.left < hb.right && r.right > hb.left : false; })()`);
    check(!banner, `${name}: the banner does not cover the help button`);
    check(errorsOf(a).length === 0, `${name}: console is clean ${JSON.stringify(errorsOf(a)).slice(0, 200)}`);
    await a.close();
  }
} finally {
  await r.close();
}
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
