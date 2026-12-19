// A friend opens the page during a solo game: nothing changes while they are on the start screen, and they sit down between waves once they press Play.
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ size: '1280,720', max: 8 });
const until = async (fn, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; };
const toast = (p) => p.eval("(() => { const t = document.querySelector('#toast'); return t.classList.contains('hidden') ? '' : `${t.classList.contains('ui-notice--bad') ? 'bad: ' : ''}${t.textContent}`; })()");
const endWave = (p) => p.eval('(() => { const s = __siege.sim(); s.spawned = s.list.length; s.enemies = []; })()');
try {
  const a = await r.open('join', 'u1', 'Ada');
  await sleep(1500);
  await a.eval('__siege.play()');
  await sleep(400);
  await a.eval("document.querySelector('[data-act=start]').click()");
  await sleep(400);
  const c = await r.open('join', 'u3', 'Cy', { width: 390, height: 844, touch: true });
  check(await until(() => a.eval('__siege.state().members.length === 2')), 'the host knows the newcomer');
  await sleep(5000);
  check(await a.eval('__siege.sim().players.length') === 1, 'someone still on the start screen does not make the waves bigger');
  await a.eval('__siege.sim().startWave()');
  await c.eval('__siege.play()');
  await sleep(3000);
  check(await c.eval('__siege.session.slot()') === -1, 'they watch while the wave runs');
  check(/You join the crew when this wave is over/.test(await c.eval("document.querySelector('#crew').textContent")), 'and are told when they can play');
  await c.shot(`${SHOTS}/join-watching.png`);
  await a.eval('__siege.sim().players[0].money = 3000');
  await endWave(a);
  check(await until(() => c.eval('__siege.session.slot() === 1')), 'they sit down when the wave is over');
  check(await until(async () => (await toast(c)) === 'You joined the crew. Waves are now sized for 2 players.'), `the newcomer is told (${await toast(c)})`);
  check((await toast(a)) === 'Cy joined the crew. Waves are now sized for 2 players.', `the host is told (${await toast(a)})`);
  await a.shot(`${SHOTS}/join-host.png`);
  await c.shot(`${SHOTS}/join-seated.png`);
  check(await c.eval('__siege.frame().money[1]') > 2500, 'with a fair share of money');
  await c.eval("document.querySelector('[data-act=shop][data-v=\"0\"]').click()");
  await c.eval("(() => { const s = __siege.session; s.command({ c: 'place', kind: 0, cx: 4, cy: 2 }); })()");
  check(await until(() => a.eval('__siege.sim().towers.some((t) => t.slot === 1)')), 'and their tower is built');
  await c.eval('__siege.ui.handlers.menu()');
  const money = await a.eval('Math.floor(__siege.sim().players[1].money)');
  await sleep(8000);
  check(await a.eval('Math.floor(__siege.sim().players[1].money)') >= money, 'a look at the menu does not let a bot spend their money');
  for (const p of [a, c]) check(errorsOf(p).length === 0, `${p.name}: console clean ${JSON.stringify(errorsOf(p)).slice(0, 300)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
