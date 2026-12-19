// Two pages: the taken colour, the results a guest sees, a left player marked away, the boost popup.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const theme = process.env.THEME ?? 'dark';
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${theme}: ${text}`); if (!ok) failed++; };
const until = async (fn, ms, step = 400) => { for (let t = 0; t < ms; t += step) { if (await fn()) return true; await sleep(step); } return false; };
try {
  const ada = await r.open('sec2', 'u1', 'Ada', { theme });
  const bea = await r.open('sec2', 'u2', 'Bea', { theme });
  await sleep(3000);
  for (const p of [ada, bea]) await p.eval("__rally.setScreen('lobby')");
  await until(async () => (await ada.eval('__rally.session.meta?.people.length')) === 2, 30000);
  const hosts = await Promise.all([ada, bea].map((p) => p.eval('__rally.session.isHost')));
  const host = hosts[0] ? ada : bea;
  const guest = hosts[0] ? bea : ada;
  await guest.eval('__rally.session.setColorPref(1)');
  await sleep(1200);
  await host.eval("__rally.session.sendCmd({ c: 'set', track: 2, bots: 2, laps: 2 }); __rally.session.race.laps = 1");
  await sleep(800);
  await host.shot(`${SHOTS}/sec2-${theme}-lobby-taken.png`);
  await host.eval("__rally.session.sendCmd({ c: 'go' })");
  await sleep(500);
  for (const p of [ada, bea]) await p.eval('__rally.session.autopilot = true');
  check(await until(async () => (await host.eval('__rally.session.phase')) === 3, 240000, 1000), 'the race ends in results');
  await sleep(1500);
  await guest.shot(`${SHOTS}/sec2-${theme}-results-guest.png`);
  check(await guest.eval("document.querySelector('#results .choosing')?.textContent ?? ''") !== '', 'the guest is told who is choosing');
  check((await guest.eval("document.querySelector('#results .newbest')?.textContent ?? ''")).includes('New best lap'), 'a first lap shows New best lap');
  await host.eval("__rally.session.sendCmd({ c: 'again' })");
  await sleep(1500);
  await host.eval("__rally.session.sendCmd({ c: 'go' }); __rally.session.race.laps = 2");
  check(await until(async () => (await host.eval('__rally.session.phase')) === 2, 20000), 'the second race starts');
  await sleep(8000);
  await guest.close();
  await sleep(6000);
  await host.eval('__rally.hud.boostPop(2)');
  await sleep(250);
  await host.shot(`${SHOTS}/sec2-${theme}-away.png`);
  check((await host.eval("document.querySelector('.board .away')?.textContent ?? ''")).includes('away'), 'the player who left is marked away on the board');
  check(errorsOf(host).length === 0, 'console clean');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
