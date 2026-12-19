// Co-op, race, timed and the leaderboard on real pages.
import { mkdirSync } from 'node:fs';
import { SHOTS, hostFirst, errorsOf, rig, sleep } from './lib.mjs';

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
  const a0 = await r.open('mo', 'u1', 'Ada');
  const b0 = await r.open('mo', 'u2', 'Bo');
  await sleep(1500);
  const [a, b] = await hostFirst(a0, b0);
  await go(a);
  await go(b);
  await sleep(500);

  await a.eval(`__sf.session.command({ c: 'set', mode: 1, bots: 0, botLevel: 2, rounds: 3 })`);
  await a.eval(`__sf.session.command({ c: 'start' })`);
  check(await waitFor(async () => await phase(a) === 2 && await phase(b) === 2, 45000), 'co-op starts');
  const wa = await a.eval('__sf.session.local.engine.grid.w');
  const wb = await b.eval('__sf.session.local.engine.grid.w');
  check(wa === wb && wa > 9, `both share one wide quarry (${wa} and ${wb} wide)`);
  await a.eval('__sf.auto(2)');
  await b.eval('__sf.auto(2)');
  await sleep(7000);
  await a.eval('__sf.auto(null)');
  await b.eval('__sf.auto(null)');
  await sleep(2500);
  const cells = (p) => p.eval(`Array.from(__sf.session.coopGrid.cells).join('')`);
  check(await cells(a) === await cells(b), 'the shared grid is the same on both pages');
  check(await a.eval('__sf.state().team.score') > 0, 'the team scores');
  await a.shot(`${SHOTS}/e2e-coop.png`);
  await a.close();
  await b.close();
  const a20 = await r.open('mo2', 'u1', 'Ada');
  const b20 = await r.open('mo2', 'u2', 'Bo');
  await sleep(1500);
  const [a2, b2] = await hostFirst(a20, b20);
  await go(a2);
  await go(b2);
  await sleep(500);
  await a2.eval(`__sf.session.command({ c: 'set', mode: 2, bots: 1, botLevel: 2, rounds: 3 })`);
  await a2.eval(`__sf.session.command({ c: 'start' })`);
  check(await waitFor(async () => await phase(a2) === 2 && await phase(b2) === 2, 45000), 'race starts');
  check(await a2.eval('__sf.session.local.engine.opts.levelByLines') !== undefined, 'race engine is set up');
  await a2.eval('__sf.auto(2)');
  await b2.eval('__sf.auto(0)');
  check(await waitFor(async () => (await phase(a2)) >= 3, 170000, 500), 'a race ends on its own');
  const res = await a2.eval('__sf.state().members.map((m) => m.lines)');
  check(Math.max(...res) >= 40, `someone cleared 40 rows (${res})`);
  await sleep(500);
  await a2.shot(`${SHOTS}/e2e-race.png`);
  check(errorsOf(a2).length === 0 && errorsOf(b2).length === 0, `console is clean ${JSON.stringify([...errorsOf(a2), ...errorsOf(b2)]).slice(0, 300)}`);
} finally {
  await r.close();
}
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
