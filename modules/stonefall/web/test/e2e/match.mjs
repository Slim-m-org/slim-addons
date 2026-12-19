// A real match between pages: the same pieces, gravel that crosses the wire, rounds, and a result.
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
const KILL_BOTS = `(() => { const h = __sf.session.host; for (const m of h.members.filter((x) => x.bot && x.alive)) { h.knockOut(m); h.seats.get(m.id).engine.alive = false; } })()`;
const go = (p) => p.eval(`document.querySelector('[data-act=play]').click()`);

const r = await rig({ port: Number(process.env.PORT ?? 8816) });
try {
  const a0 = await r.open('m1', 'u1', 'Ada');
  const b0 = await r.open('m1', 'u2', 'Bo');
  await sleep(1500);
  const [a, b] = await hostFirst(a0, b0);
  await go(a);
  await go(b);
  await sleep(500);
  check(await a.eval('__sf.state().members.filter((m) => !m.bot).length') === 2, 'both players are in the lobby');
  check(await b.eval(`document.querySelector('#lobby [data-act=start]')?.disabled === true`), 'a guest cannot press Start');
  check(await b.eval(`document.querySelectorAll('#lobby [data-act=mode]').length === 0`), 'a guest sees the mode but has no buttons to change it');
  await a.eval(`__sf.session.command({ c: 'set', mode: 0, bots: 2, botLevel: 2, rounds: 2 })`);
  await sleep(400);
  check(await b.eval('__sf.state().settings.bots') === 2 && await b.eval('__sf.state().members.length') === 4, 'the host settings reach the guest, with the bots');
  await a.eval(`document.querySelector('#lobby [data-act=start]').click()`);
  check(await waitFor(async () => await phase(a) === 2 && await phase(b) === 2, 20000), 'the round starts on both pages');
  const qa = await a.eval('__sf.session.local.engine.preview(9).join()');
  const qb = await b.eval('__sf.session.local.engine.preview(9).join()');
  check(qa === qb, `both pages deal the same pieces (${qa})`);
  await a.eval('__sf.auto(2)');
  await b.eval('__sf.auto(2)');
  await a.shot(`${SHOTS}/e2e-match-a.png`);
  const rubble = await waitFor(async () => (await a.eval('__sf.session.local.engine.sent')) > 0 || (await b.eval('__sf.session.local.engine.sent')) > 0, 60000, 500);
  check(rubble, 'a clear sends gravel');
  await sleep(4000);
  const seesBot = await b.eval(`(() => { const m = __sf.state().members.find((x) => x.bot); const bd = __sf.session.boards.get(m.id); return !!bd && bd.g.length > 0; })()`);
  check(seesBot, 'a guest sees the bots quarries fill');
  const stats = await b.eval('__sf.stats()');
  check(stats.maxFrame < 1500 && stats.dropped === 0, `frames stay small and nothing is dropped (${JSON.stringify(stats)})`);
  await b.eval('__sf.auto(null)');
  await b.eval('__sf.session.local.engine.alive = false');
  await sleep(1600);
  await a.eval(KILL_BOTS);
  check(await waitFor(async () => await phase(a) === 3 || await phase(a) === 4, 8000), 'the round ends when the others are out');
  check(await a.eval('__sf.state().members.find((m) => m.id === __sf.session.you).wins') === 1, 'the winner scores');
  await sleep(500);
  await b.shot(`${SHOTS}/e2e-match-roundend.png`);
  check(await waitFor(async () => await phase(a) === 2, 12000), 'the next round starts by itself');
  await a.eval(KILL_BOTS);
  await b.eval('__sf.session.local.engine.alive = false');
  check(await waitFor(async () => await phase(a) === 4, 12000), 'the match ends at the target');
  await sleep(600);
  check(await a.eval(`!document.getElementById('results').classList.contains('hidden')`), 'the results show');
  await a.shot(`${SHOTS}/e2e-match-results.png`);
  check(await b.eval(`document.querySelector('#results [data-act=again]') === null`), 'only the host gets Play again');
  await a.eval(`document.querySelector('#results [data-act=again]').click()`);
  check(await waitFor(async () => await phase(b) === 1 || await phase(b) === 2, 5000), 'Play again starts another match for everyone');
  check(errorsOf(a).length === 0 && errorsOf(b).length === 0, `console is clean ${JSON.stringify([...errorsOf(a), ...errorsOf(b)]).slice(0, 300)}`);
} finally {
  await r.close();
}
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
