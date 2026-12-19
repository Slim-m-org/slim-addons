// What the four new guns, the camo picker, the crate and the streak chips look like at a desktop and a phone-landscape size.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const until = async (page, expr, ms = 90000) => { for (let t = 0; t < ms; t += 250) { if (await page.eval(`!!(${expr})`)) return true; await sleep(250); } return false; };
const GUNS = [['triad', 11], ['anvil', 12], ['hush', 13], ['spindle', 14]];
try {
  for (const [w, h] of (process.env.SIZES ?? '1280x720,844x390').split(',').map((x) => x.split('x').map(Number))) {
    const tag = `${w}x${h}`;
    const p = await r.open(`looks${tag}`, `u${w}`, 'Ada', { width: w, height: h });
    check(await until(p, 'document.querySelectorAll(".camocard").length === 21'), `${tag}: the camo picker loads`);
    await p.eval('(() => { const c = __arena.career(); for (let i = 0; i < 700; i++) c.stats.kill(false, false, 0); c.save(performance.now(), true); })()');
    await sleep(1500);
    await p.shot(`${SHOTS}/looks-${tag}-menu.png`);
    await p.eval(`document.querySelector('.camos').open = true`);
    await sleep(800);
    await p.eval(`document.querySelector('.camos').scrollIntoView({ block: 'start' })`);
    await sleep(800);
    await p.shot(`${SHOTS}/looks-${tag}-camos.png`);
    await until(p, '!document.querySelector(".camocrate button").disabled');
    await p.eval(`document.querySelector('.camocrate').scrollIntoView({ block: 'center' })`);
    await sleep(800);
    await p.shot(`${SHOTS}/looks-${tag}-crate.png`);
    await p.eval(`document.querySelector('.camocrate button').click()`);
    await until(p, `/^You got /.test(document.querySelector('.camocrate p').textContent)`);
    await sleep(800);
    await p.shot(`${SHOTS}/looks-${tag}-crate-opened.png`);
    await p.eval('(() => { __arena.setQuality(1); __arena.start(); })()');
    await until(p, '__arena.session().me.alive && __arena.session().me.placed');
    for (const [name, id] of GUNS) {
      await p.eval(`(() => { const m = __arena.session().me; m.loadout = [0, ${id}]; m.weapon = ${id}; })()`);
      await sleep(3500);
      await p.shot(`${SHOTS}/looks-${tag}-${name}.png`);
    }
    console.log(await p.eval(`(() => { const c = document.querySelector('#streaks .chip'); const q = c.getBoundingClientRect(); const top = document.elementFromPoint(q.x + q.width / 2, q.y + 8); return JSON.stringify({ html: document.querySelector('#streaks').innerHTML.slice(0, 600), rect: [q.x, q.y, q.width, q.height], top: top && top.outerHTML.slice(0, 200) }); })()`));
    check(errorsOf(p).length === 0, `${tag}: console is clean`);
  }
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
