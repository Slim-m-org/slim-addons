// Incoming gravel and a knocked out player's view, to look at, plus the checks behind them.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
async function waitFor(fn, ms, step = 150) {
  for (let t = 0; t < ms; t += step) { if (await fn()) return true; await sleep(step); }
  return false;
}

const r = await rig({ port: Number(process.env.PORT ?? 8816) });
try {
  const a = await r.open('out', 'u1', 'Ada', { width: 1280, height: 720, dark: true });
  await sleep(1500);
  await a.eval(`document.querySelector('[data-act=play]').click()`);
  await sleep(500);
  await a.eval(`__sf.session.command({ c: 'set', mode: 0, bots: 3, botLevel: 0, rounds: 3 }); __sf.session.command({ c: 'start' })`);
  check(await waitFor(async () => await a.eval('__sf.state().ph') === 2, 20000), 'the round is running');
  await a.eval(`__sf.session.local.engine.receive(6, __sf.state().members.find((m) => m.bot).id)`);
  await sleep(700);
  await a.shot(`${SHOTS}/incoming-gravel.png`);
  await a.eval('__sf.session.local.engine.alive = false');
  await sleep(2500);
  await a.shot(`${SHOTS}/knocked-out.png`);
  const out = await a.eval('JSON.stringify({ out: __sf.session.out, focus: __sf.session.focus, place: __sf.session.me().place })');
  const o = JSON.parse(out);
  check(o.out && o.focus !== '' && o.place > 0, `knocked out, following a board, placed ${o.place}`);
  check(errorsOf(a).length === 0, 'console is clean');
} finally { await r.close(); }
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
