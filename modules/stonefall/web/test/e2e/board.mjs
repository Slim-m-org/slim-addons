// A timed game, the saved totals, and a leaderboard shared by two people.
import { mkdirSync } from 'node:fs';
import { SHOTS, hostFirst, errorsOf, rig, sleep, tapSel } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
async function waitFor(fn, ms, step = 150) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(step); }
  return false;
}
const phase = (p) => p.eval('__sf.state()?.ph');
const go = (p) => p.eval(`document.querySelector('[data-act=play]').click()`);

const r = await rig({ port: Number(process.env.PORT ?? 8816) });
try {
  const a0 = await r.open('lb', 'u1', 'Ada');
  const b0 = await r.open('lb', 'u2', 'Bo');
  await sleep(1500);
  const [a, b] = await hostFirst(a0, b0);
  await go(a);
  await go(b);
  await sleep(500);
  await a.eval(`__sf.session.command({ c: 'set', mode: 3, bots: 0, botLevel: 2, rounds: 3 })`);
  await a.eval(`__sf.session.command({ c: 'start' })`);
  check(await waitFor(async () => await phase(a) === 2 && await phase(b) === 2, 45000), 'a timed game starts');
  await waitFor(async () => (await a.eval('!!__sf.session.local')) && (await b.eval('!!__sf.session.local')), 10000);
  await a.eval('__sf.auto(2)');
  await b.eval('__sf.auto(0)');
  await sleep(4000);
  await a.eval('__sf.session.local.engine.time = 117');
  await b.eval('__sf.session.local.engine.time = 117');
  await a.eval('__sf.session.host.phaseT = 117');
  check(await waitFor(async () => (await phase(a)) >= 3, 20000), 'the game ends when the clock runs out');
  await sleep(1200);
  const sa = await a.eval('__sf.state().members.map((m) => m.score)');
  check(sa.every((x) => x > 0), `both have a score (${sa})`);
  check(await a.eval(`!document.getElementById('results').classList.contains('hidden')`), 'the results show');
  await a.shot(`${SHOTS}/e2e-timed-results.png`);
  await sleep(1500);
  await b.eval(`document.querySelector('[data-act=menu]')?.click()`);
  await sleep(500);
  await tapSel(b, '[data-act=board]');
  await b.eval(`document.querySelector('#board [data-act=boardtab][data-v="1"]').click()`);
  await sleep(500);
  const names = await b.eval(`JSON.stringify(Array.from(document.querySelectorAll('#board tr')).map((e) => e.textContent.trim().slice(0, 60)))`);
  check(names.includes('Ada') && names.includes('Bo'), `the leaderboard lists both players ${names.slice(0, 200)}`);
  await b.shot(`${SHOTS}/e2e-leaderboard.png`);
  check(errorsOf(a).length === 0 && errorsOf(b).length === 0, `console is clean ${JSON.stringify([...errorsOf(a), ...errorsOf(b)]).slice(0, 300)}`);
} finally {
  await r.close();
}
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
