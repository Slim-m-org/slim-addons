// Three people in one room: lobby, a full race on the harbour circuit, results, and back to the lobby.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '800,450', extra: ['--window-size=800,450'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const until = async (fn, ms, step = 250) => {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(step); }
  return false;
};
try {
  const size = { width: 480, height: 270 };
  const ada = await r.open('arena', 'u1', 'Ada', size);
  const bea = await r.open('arena', 'u2', 'Bea', size);
  const cy = await r.open('arena', 'u3', 'Cy', size);
  const all = [ada, bea, cy];
  for (const p of all) await p.eval("__rally.settings.quality = 0; __rally.scene.setQuality(0)");
  await until(async () => (await Promise.all(all.map((p) => p.eval('__rally.session.meta?.people.length')))).every((n) => n === 3), 90000, 500);
  const hosts = await Promise.all(all.map((p) => p.eval('__rally.session.isHost')));
  check(hosts.filter(Boolean).length === 1, 'exactly one page is the host');
  await ada.shot(`${SHOTS}/play-start.png`);
  for (const p of all) await p.eval("__rally.setScreen('lobby')");
  await until(async () => (await Promise.all(all.map((p) => p.eval('__rally.session.meta?.people.length')))).every((n) => n === 3), 60000, 500);
  const people = await Promise.all(all.map((p) => p.eval('__rally.session.meta?.people.length')));
  check(people.every((n) => n === 3), `everyone sees three drivers (${people})`);
  const host = all[hosts.indexOf(true)];
  const guests = all.filter((p) => p !== host);
  for (const g of guests) await g.eval("__rally.session.sendCmd({ c: 'set', track: 0, laps: 5 }); __rally.session.sendCmd({ c: 'go' })");
  await sleep(1200);
  check((await host.eval('__rally.session.phase')) === 0, 'a guest cannot start the race');
  check((await host.eval('__rally.session.meta.laps')) !== 5, 'a guest cannot change the settings');
  const locked = await Promise.all(guests.map((g) => g.eval("[document.querySelector('#lobby .card').disabled, document.querySelector('.cta button').disabled, document.querySelector('.cta .hint').textContent].join('|')")));
  check(locked.every((t) => t.startsWith('true|true|') && t.endsWith('is choosing')), `guests see greyed settings (${locked})`);
  await host.eval("__rally.session.sendCmd({ c: 'set', track: 1, laps: 2, bots: 2 }); __rally.session.race.laps = 1");
  await sleep(1500);
  const set = await Promise.all(all.map((p) => p.eval('JSON.stringify([__rally.session.meta.track, __rally.session.meta.laps, __rally.session.meta.bots])')));
  check(set.every((s) => s === '[1,1,2]'), `settings reach everyone (${set})`);
  await bea.shot(`${SHOTS}/play-lobby.png`);
  await host.eval("__rally.session.sendCmd({ c: 'go' })");
  await sleep(500);
  for (const p of all) await p.eval('__rally.session.autopilot = true');
  await sleep(2500);
  const phases = await Promise.all(all.map((p) => p.eval('__rally.session.phase')));
  check(phases.every((n) => n === 1), `countdown on every page (${phases})`);
  await ada.shot(`${SHOTS}/play-countdown.png`);
  check(await until(async () => (await ada.eval('__rally.session.phase')) === 2, 8000), 'the race starts');
  await sleep(14000);
  await bea.shot(`${SHOTS}/play-race-a.png`);
  await sleep(8000);
  await cy.shot(`${SHOTS}/play-race-b.png`);
  const finished = await until(async () => (await ada.eval('__rally.session.phase')) === 3, 240000, 1000);
  check(finished, 'the race ends in results');
  const rows = JSON.parse(await bea.eval('JSON.stringify(__rally.session.standings().map(r => [r.name, r.place, r.finishMs]))'));
  console.log(JSON.stringify(rows));
  check(rows.length === 8, 'eight on the grid, three people and five bots');
  check(['Ada', 'Bea', 'Cy'].every((n) => rows.find((x) => x[0] === n)?.[2] > 0), 'the three people finished');
  await sleep(1500);
  await ada.shot(`${SHOTS}/play-results.png`);
  await host.eval("__rally.session.sendCmd({ c: 'again' })");
  await sleep(1500);
  const back = await Promise.all(all.map((p) => p.eval('__rally.session.phase')));
  check(back.every((n) => n === 0), `everyone is back in the lobby (${back})`);
  for (const p of all) {
    const errs = errorsOf(p);
    check(errs.length === 0, `${p.name} console is clean ${errs.length ? JSON.stringify(errs).slice(0, 400) : ''}`);
  }
  const stats = JSON.parse(await r.admin('stats'));
  check(stats.rateKicks === 0 && stats.sizeKicks === 0, `the server never cut anyone off (${stats.rateKicks}/${stats.sizeKicks}, biggest frame ${stats.maxFrameOut})`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
