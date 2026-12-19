// Three real pages: co-op play, money sent between seats, a guest dropping and returning, a late joiner, and the host leaving.
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ size: '1280,720', max: 4 });
const click = (p, sel) => p.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);
const until = async (fn, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
try {
  const p1 = await r.open('crew', 'u1', 'Ada');
  const p2 = await r.open('crew', 'u2', 'Ben');
  await sleep(2000);
  for (const p of [p1, p2]) await p.eval('__siege.play()');
  await sleep(800);
  const isHost = (p) => p.eval('__siege.session.hostId === __siege.session.you');
  const [a, b] = (await isHost(p1)) ? [p1, p2] : [p2, p1];
  check(await until(() => b.eval('__siege.state() && __siege.state().members.length === 2')), 'both pages are in the lobby');
  check(await b.eval("!document.querySelector('[data-act=start]')"), 'a guest has no Start button');
  await b.eval("document.querySelector('[data-act=level][data-v=\"1\"]')?.click()");
  await sleep(400);
  check(await a.eval('__siege.state().settings.level') === 0, 'a guest cannot change the map');
  await click(a, '[data-act=level][data-v="1"]');
  await click(a, '[data-act=bots][data-v="1"]');
  await sleep(400);
  await click(a, '[data-act=start]');
  check(await until(async () => (await b.eval('__siege.state().ph')) === 1), 'the guest sees the game start');
  check(await b.eval('__siege.session.slot()') === 1, 'the guest has its own seat');
  await a.eval('__siege.sim().players[1].money = 900');
  await sleep(500);
  await click(b, '[data-act=shop][data-v="0"]');
  const [x, y] = await b.eval('__siege.toScreen(2.5, 3.5)');
  await b.click(x, y);
  check(await until(async () => (await a.eval('__siege.sim().towerRows().some((t) => t[1] === 1)')) === true), "the guest's tower is built on the host");
  await sleep(400);
  const mine = await b.eval('__siege.state().members.find((m) => m.slot === 1) && __siege.frame().money[1]');
  await click(a, '[data-act=give][data-to="1"][data-amt="25"]');
  check(await until(async () => (await b.eval('__siege.frame().money[1]')) > mine), 'money sent by the host reaches the guest');
  await click(b, '[data-act=ready]');
  await sleep(500);
  check(await a.eval('__siege.sim().wave') === 0, 'one ready vote does not start the wave');
  await click(a, '[data-act=ready]');
  check(await until(async () => (await a.eval('__siege.sim().wave')) === 1), 'every human ready starts the wave');
  await a.shot(`${SHOTS}/crew-host.png`);
  await b.shot(`${SHOTS}/crew-guest.png`);

  await b.eval('__siege.drop()');
  await sleep(500);
  const c = await r.open('crew', 'u3', 'Cy');
  await sleep(1800);
  await c.eval('__siege.play()');
  check(await until(async () => (await c.eval('__siege.state() && __siege.state().ph')) === 1), 'a late joiner lands in the running game');
  check(await until(async () => (await c.eval('__siege.session.slot()')) >= 0), 'the late joiner gets a seat');
  check(await until(async () => (await b.eval('__siege.status().status')) === 'online', 12000), 'the dropped guest reconnects');
  await c.shot(`${SHOTS}/crew-late.png`);

  await a.close();
  r.pages.splice(r.pages.indexOf(a), 1);
  const handed = await until(async () => (await b.eval('__siege.session.hostId')) !== 'u1' || (await c.eval('__siege.session.hostId')) !== 'u1', 12000);
  check(handed, 'the game moves to another page when the host leaves');
  await sleep(2500);
  const heir = (await b.eval('!!__siege.sim()')) ? b : c;
  check(await heir.eval('__siege.sim().towers.length') >= 1, 'the towers survive the host leaving');
  check(await heir.eval('__siege.sim().wave') >= 1, 'the wave carries on');
  for (const p of [b, c]) check(errorsOf(p).length === 0, `${p.name}: console clean ${JSON.stringify(errorsOf(p)).slice(0, 300)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
