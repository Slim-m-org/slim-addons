// Every bye reason and a full room: the plain message the page shows for each.
import { mkdirSync } from 'node:fs';
import { SHOTS, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const fatalText = async (p) => {
  for (let i = 0; i < 40; i++) {
    const t = await p.eval(`(document.getElementById('fatal') || {}).textContent || ''`);
    if (t) return t;
    await sleep(500);
  }
  return '';
};
const r = await rig({ max: 4, port: 9335 });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const online = async (p) => {
    for (let i = 0; i < 120; i++) {
      const status = await p.eval(`window.__arena ? __arena.net().status : 'loading'`).catch(() => 'loading');
      if (status === 'online') return;
      await sleep(500);
    }
  };
  const msgs = {};
  for (const reason of ['removed', 'module_off', 'going_away', 'replaced', 'too_slow', 'too_fast', 'bad_ticket']) {
    const p = await r.open(`bye-${reason}`, `x-${reason}`, 'Tester', { width: 640, height: 360 });
    await online(p);
    await r.admin(`bye?user=x-${reason}&reason=${reason}`);
    msgs[reason] = await fatalText(p);
    if (reason === 'removed') await p.shot(`${SHOTS}/bye-removed-640x360.png`);
    await p.close();
  }
  console.log(JSON.stringify(msgs, null, 1));
  check(Object.values(msgs).every((m) => m && m.includes('Disconnected')), 'every bye reason shows a message');
  check(new Set(Object.values(msgs)).size === Object.keys(msgs).length, 'each reason has its own message');

  const held = [];
  for (const u of ['f1', 'f2', 'f3', 'f4']) { const p = await r.open('full', u, u, { width: 320, height: 180 }); held.push(p); await online(p); }
  const fifth = await r.open('full', 'f5', 'f5', { width: 640, height: 360 });
  const full = await fatalText(fifth);
  check(!!full && full.includes('full'), `a full room says so: ${JSON.stringify(full)}`);
  await fifth.shot(`${SHOTS}/room-full-640x360.png`);
  const stats = JSON.parse(await r.admin('stats'));
  check(stats.rateKicks === 0, 'nobody was cut off for rate');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
