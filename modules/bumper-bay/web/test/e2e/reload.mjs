// A player who reloads gets their own boat, team and score back, and two people with one name are told apart.
import { errorsOf, rig, sleep } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const click = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.disabled) return false; e.click(); return true; })()`);
async function waitFor(fn, ms, step = 200) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(step); }
  return false;
}
const seats = (p) => p.eval('JSON.stringify(__bay.state().members.filter((m) => !m.bot).map((m) => [m.slot, m.name, m.wins, m.ko]))').then(JSON.parse);

const r = await rig({ port: Number(process.env.PORT ?? 8843) });
try {
  const a = await r.open('reload', 'u1', 'Sam');
  const b = await r.open('reload', 'u2', 'Sam');
  const c = await r.open('reload', 'u3', 'Cy');
  await sleep(2200);
  for (const p of [a, b, c]) await click(p, '[data-act=play]');
  check(await waitFor(async () => (await seats(a)).length === 3, 5000), 'three people are in the lobby');
  await sleep(700);
  const names = await a.eval(`[...document.querySelectorAll('#lobby ul.roster li')].map((l) => l.textContent)`);
  check(names.filter((t) => t.includes('Sam')).length === 2 && names.some((t) => t.includes('Sam (2)')), `two Sams are told apart in the lobby: ${JSON.stringify(names)}`);
  await a.eval(`__bay.session.command({ c: 'set', bots: 0 })`);
  await sleep(300);
  await click(a, '#lobby [data-act=start]');
  check(await waitFor(async () => (await a.eval('__bay.state().ph')) === 2, 9000), 'the match is in play');
  const before = await seats(a);
  const bSlot = await b.eval('__bay.session.me().slot');
  await a.eval(`(() => { const m = __bay.session.host.members.find((q) => q.slot === ${bSlot}); m.wins = 3; m.ko = 7; })()`);
  await sleep(400);
  await b.close();
  await waitFor(async () => (await a.eval('__bay.session.host.away.length')) === 1, 6000);
  console.log(`away seats after the page closed: ${await a.eval('__bay.session.host.away.length')}`);
  const b2 = await r.open('reload', 'u2', 'Sam');
  await sleep(2200);
  await click(b2, '[data-act=play]');
  check(await waitFor(async () => (await b2.eval('__bay.session.me() && __bay.session.me().slot')) === bSlot, 6000), 'the reloaded page gets the same slot');
  const after = await seats(a);
  const mine = after.find((s) => s[0] === bSlot);
  check(mine && mine[2] === 3 && mine[3] === 7, `and its score: ${JSON.stringify(after)} (was ${JSON.stringify(before)})`);
  check(await a.eval('__bay.session.host.away.length') === 0, 'nothing is left away');
  check(await waitFor(async () => (await b2.eval('JSON.stringify(__bay.frame().boats.map((q) => q.slot))')).includes(String(bSlot)), 3000), 'the boat comes back too');
  for (const p of [a, c, b2]) check(errorsOf(p).length === 0, 'console is clean');
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
