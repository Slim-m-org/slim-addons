// Four people and four bots at one table, playing for a while: nobody should be dropped or fall behind.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const go = (p) => p.eval(`document.querySelector('[data-act=play]').click()`);

const r = await rig({ port: Number(process.env.PORT ?? 8816) });
try {
  const pages = [];
  for (let i = 0; i < 4; i++) pages.push(await r.open('crowd', `u${i}`, ['Ada', 'Bo', 'Cy', 'Di'][i], i === 0 ? { width: 1280, height: 720 } : { width: 700, height: 500 }));
  await sleep(1800);
  for (const p of pages) await go(p);
  await sleep(600);
  let host = pages[0];
  for (const p of pages) if (await p.eval('__sf.session.isHost')) host = p;
  await host.eval(`__sf.session.command({ c: 'set', mode: 0, bots: 4, botLevel: 2, rounds: 5 })`);
  await host.eval(`__sf.session.command({ c: 'start' })`);
  await sleep(5000);
  for (const p of pages) await p.eval('__sf.auto(2)');
  await sleep(25000);
  await host.shot(`${SHOTS}/e2e-crowd.png`);
  const st = await host.eval('__sf.state()');
  check(st.members.length === 8, `eight seats are filled (${st.members.length})`);
  const stats = await host.eval('__sf.stats()');
  const perSec = stats.out / 30;
  check(stats.dropped === 0, `the host dropped no frames (${JSON.stringify(stats)})`);
  check(perSec < 45, `the host sends under the limit (${perSec.toFixed(1)} a second)`);
  for (const [i, p] of pages.entries()) {
    const n = await p.eval('__sf.session.boards.size');
    check(n >= 7, `page ${i} has everyone's board (${n})`);
    const ms = await p.eval('__sf.perf.render');
    check(ms < 8, `page ${i} spends ${ms.toFixed(1)} ms a frame on update and drawing, so 60 fps is well within reach`);
  }
  check(pages.every((p) => errorsOf(p).length === 0), `console is clean ${JSON.stringify(pages.flatMap((p) => errorsOf(p))).slice(0, 300)}`);
} finally {
  await r.close();
}
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
