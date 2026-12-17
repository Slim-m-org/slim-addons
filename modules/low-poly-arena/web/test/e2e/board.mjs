// Lifetime stats: earned in a match, kept on the server, shown to others, and there again after a new visit.
import { mkdirSync } from 'node:fs';
import { AUTOPLAY, SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: 9340 });
const say = (ok, ...what) => console.log(ok ? 'PASS' : 'FAIL', ...what);
const board = `document.querySelector('#board').innerText`;
try {
  const a = await r.open('board', 'ua', 'Ada');
  await sleep(3000);
  say((await a.eval(board)).includes('Nobody has finished'), 'an empty board says so');
  await a.eval('__arena.setQuality(0); __arena.start()');
  await a.eval(AUTOPLAY);
  let kills = 0;
  for (let i = 0; i < 150 && kills < 1; i++) { await sleep(1000); kills = await a.eval('__arena.session().scoreboard().find((x) => x.me)?.kills ?? 0'); }
  await a.eval('clearInterval(__ap); __arena.setInput(null); __arena.session().host.clockMs = 50');
  await sleep(2500);
  await a.close();
  r.pages.length = 0;
  const b = await r.open('board2', 'ub', 'Bea');
  await sleep(3500);
  const seen = await b.eval(board);
  say(/1\. Ada/.test(seen) && kills >= 1, 'another player sees them after they left:', kills, 'kills', JSON.stringify(seen));
  const again = await r.open('board3', 'ua', 'Ada');
  await sleep(3500);
  say(await again.eval(`document.querySelector('#board tr.me')?.innerText.includes('Ada') ?? false`), 'and they find them on a new visit');
  await again.shot(`${SHOTS}/board.png`);
  for (const p of [b, again]) say(errorsOf(p).length === 0, 'console clean', errorsOf(p).slice(0, 2));
} finally { await r.close(); }
