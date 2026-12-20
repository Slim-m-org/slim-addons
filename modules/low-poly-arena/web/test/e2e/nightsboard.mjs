// The records of Long Night through the real storage: three members save nights, and the board shows them by map and team size.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9357) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const until = async (page, expr, ms = 20000) => {
  for (let t = 0; t < ms; t += 250) { if (await page.eval(expr)) return true; await sleep(250); }
  return false;
};
const night = (o) => `__arena.career().nights.add(${JSON.stringify({ map: 4, crew: 2, won: true, time: 7614, wave: 10, kills: 300, ...o })})`;
try {
  const ada = await r.open('records', 'u1', 'Ada', { width: 1280, height: 720 });
  const bea = await r.open('records', 'u2', 'Bea', { width: 390, height: 844 });
  for (const p of [ada, bea]) check(await until(p, '!!__arena.career().store?.limits?.shared'), `${p.name} has storage`);
  for (const p of [ada, bea]) await p.eval(`${night({})}; ${night({ won: false, wave: 19, time: 21034 })}; __arena.career().save(performance.now(), true)`);
  await ada.eval(`${night({ crew: 1, time: 9120 })}; __arena.career().save(performance.now(), true)`);
  await sleep(1500);
  await ada.eval(`${night({ crew: 1, time: 9120 })}; __arena.career().save(performance.now(), true)`);
  for (const p of [ada, bea]) {
    const press = (text) => p.eval(`[...document.querySelectorAll('#board .picks button')].find((b) => b.textContent === ${JSON.stringify(text)})?.click()`);
    await p.eval("[...document.querySelectorAll('#overlay button')].find((b) => b.textContent.trim() === 'Leaderboard' && b.offsetParent)?.click()");
    check(await until(p, "!!document.querySelector('#board .picks')", 40000), `${p.name} sees the board`);
    await press('Tramway Square');
    await press('2 players');
    const text = await p.eval("document.querySelector('#board').innerText");
    check(/Ada, Bea|Bea, Ada/.test(text) && text.includes('12:41.4') && text.includes('19'), `${p.name}: ${text.replace(/\s+/g, ' ')}`);
    await p.eval("document.querySelector('#board').scrollIntoView({ block: 'end' })");
    await sleep(400);
    check(await p.eval("(() => { const b = document.querySelector('#board'); return b.scrollWidth <= b.clientWidth + 1; })()"), `${p.name}: nothing sticks out`);
    await p.shot(`${SHOTS}/nightsboard-${p.name}.png`);
  }
  const errors = [ada, bea].flatMap((p) => errorsOf(p));
  check(errors.length === 0, `clean console ${errors.join(' | ')}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
