// Twelve real pages in one arena, plus the stress option: the relay's own counters decide whether it stayed inside its limits.
import { mkdirSync } from 'node:fs';
import { AUTOPLAY, SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ max: 12 });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const pages = [];
  for (let i = 0; i < 12; i++) {
    const big = i === 0;
    pages.push(await r.open('twelve', `t${i}`, `P${i + 1}`, { width: big ? 1280 : 320, height: big ? 720 : 180 }));
    await sleep(400);
  }
  await sleep(6000);
  for (const p of pages) { await p.eval('__arena.start(); __arena.setQuality(0)'); await p.eval(AUTOPLAY); }
  await sleep(30000);
  const state = JSON.parse(await pages[3].eval('JSON.stringify({ hum: __arena.session().humanCount(), rows: __arena.session().scoreboard().length, kills: __arena.session().scoreboard().reduce((a, x) => a + x.kills, 0) })'));
  console.log(JSON.stringify(state));
  check(state.hum === 12, 'twelve people in the arena');
  check(state.kills > 5, `kills land (${state.kills})`);
  const a = JSON.parse(await r.admin('stats'));
  await sleep(10000);
  const b = JSON.parse(await r.admin('stats'));
  console.log(JSON.stringify({ a, b }));
  await pages[3].eval('__arena.showPerf(true)');
  await sleep(1500);
  console.log(await pages[3].eval('__arena.perfText()'));
  await pages[0].shot(`${SHOTS}/twelve-1280x720.png`);
  check(b.rateKicks === 0 && b.sizeKicks === 0, 'nobody was cut off for rate or size');
  console.log(`peak msgs/s per peer in ${b.peakIn} out ${b.peakOut}; largest frame in ${b.maxFrameIn} B out ${b.maxFrameOut} B; peak out ${b.peakBytesOut} B/s`);
  check(b.peakIn <= 60 && b.maxFrameIn <= 4096 && b.maxFrameOut <= 4200, 'inside the relay limits');
  const errs = pages.flatMap((p) => errorsOf(p));
  check(errs.length === 0, `consoles clean ${JSON.stringify(errs).slice(0, 300)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
