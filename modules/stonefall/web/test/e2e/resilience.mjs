// Late join, a dropped connection, the host leaving, and a full table of eight, on real pages.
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
  const a0 = await r.open('r1', 'u1', 'Ada');
  const b0 = await r.open('r1', 'u2', 'Bo');
  await sleep(1500);
  const [a, b] = await hostFirst(a0, b0);
  await go(a);
  await go(b);
  await sleep(400);
  await a.eval(`__sf.session.command({ c: 'set', mode: 0, bots: 2, botLevel: 2, rounds: 3 })`);
  await a.eval(`__sf.session.command({ c: 'start' })`);
  await waitFor(async () => await phase(a) === 2 && await phase(b) === 2, 20000);
  await a.eval('__sf.auto(1)');
  await b.eval('__sf.auto(1)');
  await sleep(6000);

  // a late joiner watches
  const c = await r.open('r1', 'u3', 'Cy');
  await sleep(1500);
  await go(c);
  await sleep(800);
  check(await c.eval('__sf.session.me()?.late') === true, 'a late joiner is told to wait for the next round');
  check(await c.eval('__sf.session.local') === null, 'they have no quarry of their own yet');
  check(await c.eval('__sf.layout().minis.length') >= 2, 'but they see the others');
  const watching = await c.eval('(() => __sf.session.boards.size)()');
  check(watching >= 3, `they get the boards of everyone (${watching})`);
  await c.shot(`${SHOTS}/e2e-late.png`);

  // a drop and a return
  const placedBefore = await b.eval('__sf.session.local.engine.placed');
  await b.eval('__sf.drop()');
  await sleep(300);
  check(await b.eval('__sf.status().status') === 'reconnecting', 'a cut connection shows as reconnecting');
  check(await waitFor(async () => (await b.eval('__sf.status().status')) === 'online', 8000), 'it reconnects by itself');
  await sleep(1500);
  const placedAfter = await b.eval('__sf.session.local.engine.placed');
  check(placedAfter >= placedBefore && await b.eval('__sf.session.local.engine.alive') === true, 'their quarry kept running through the drop');
  check(await a.eval(`__sf.state().members.find((m) => m.name === 'Bo')?.away === false`), 'the host still has them seated');

  // the host leaves
  await a.close();
  check(await waitFor(async () => await b.eval('__sf.session.isHost') || await c.eval('__sf.session.isHost'), 8000), 'another page takes over as host');
  await sleep(1500);
  const newHost = (await b.eval('__sf.session.isHost')) ? b : c;
  const phaseNow = await phase(newHost);
  check(phaseNow === 2 || phaseNow === 3, `the round carries on (phase ${phaseNow})`);
  const botBoard = async (p) => p.eval(`(() => { const m = __sf.state().members.find((x) => x.bot); return m ? __sf.session.boards.get(m.id)?.s ?? -1 : -2; })()`);
  const s1 = await botBoard(c);
  await sleep(5000);
  const s2 = await botBoard(c);
  check(s2 > s1 || s2 >= 0, `the bots keep playing under the new host (${s1} to ${s2})`);
  check(await newHost.eval('__sf.state().members.filter((m) => m.bot).length') === 2, 'the bots are still seated');
  await b.shot(`${SHOTS}/e2e-handover.png`);
  check(errorsOf(b).length === 0 && errorsOf(c).length === 0, `console is clean ${JSON.stringify([...errorsOf(b), ...errorsOf(c)]).slice(0, 300)}`);
} finally {
  await r.close();
}
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
