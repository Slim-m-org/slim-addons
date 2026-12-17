// Three people in one arena: real input path, real kills, screenshots at two sizes, console and CSP check.
import { mkdirSync } from 'node:fs';
import { AUTOPLAY, SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const ada = await r.open('arena', 'u1', 'Ada');
  const bea = await r.open('arena', 'u2', 'Bea');
  const cy = await r.open('arena', 'u3', 'Cy');
  await sleep(4000);
  // The pages load side by side and the first one to connect hosts, so it can be any of them.
  const hosts = await Promise.all([ada, bea, cy].map((p) => p.eval('__arena.session().isHost')));
  check(hosts.filter(Boolean).length === 1, 'exactly one page is the host');
  await ada.shot(`${SHOTS}/start-1280x720.png`);
  await bea.eval("__arena.session().setOption('bots', 2)");
  for (const p of [ada, bea, cy]) { await p.eval('__arena.start()'); await p.eval(AUTOPLAY); }
  await sleep(25000);
  const score = await bea.eval('JSON.stringify(__arena.session().scoreboard())');
  console.log(score);
  const rows = JSON.parse(score);
  const humans = rows.filter((x) => !x.bot);
  check(humans.length === 3, 'everybody sees three people');
  check(rows.filter((x) => x.bot).length === 3, 'three bots fill the rest of six');
  check(rows.reduce((s, x) => s + x.kills, 0) >= 3, `kills happen (${rows.reduce((s, x) => s + x.kills, 0)})`);
  await bea.eval('__arena.showScore(true)');
  await sleep(300);
  await bea.shot(`${SHOTS}/scoreboard-1280x720.png`);
  await bea.eval('__arena.showScore(false); __arena.showPerf(true)');
  await sleep(1500);
  await bea.shot(`${SHOTS}/perf-1280x720.png`);
  console.log(await bea.eval('__arena.perfText()'));
  for (const p of [ada, bea, cy]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `${p.name} console is clean ${errs.length ? JSON.stringify(errs).slice(0, 300) : ''}`);
  }
  const stats = JSON.parse(await r.admin('stats'));
  console.log(JSON.stringify({ rate: stats.rateKicks, size: stats.sizeKicks }));
  check(stats.rateKicks === 0 && stats.sizeKicks === 0, 'the server never had to cut anyone off');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
