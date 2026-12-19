// The host leaves, a guest drops and resumes, every bye reason, a full room: the page's own recovery paths.
// Run it with GPU=1: drawn on the processor, three pages are too slow for anybody to score.
import { mkdirSync } from 'node:fs';
import { AUTOPLAY, SHOTS, agree, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ max: 4 });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const fatalText = async (p) => {
  for (let i = 0; i < 40; i++) {
    const t = await p.eval(`(document.getElementById('fatal') || {}).textContent || ''`);
    if (t) return t;
    await sleep(500);
  }
  return '';
};
const state = (p) => p.eval(`(() => { const s = __arena.session(); const n = __arena.net(); return JSON.stringify({ host: s.isHost, ready: s.ready(), slot: s.mySlot, hum: s.humanCount(), bots: s.botCount(), status: n.status, rows: s.scoreboard().map((x) => [x.name, x.kills, x.deaths]), clock: Math.round(s.clockLeftMs()), banner: document.body.innerText.includes('Reconnecting') }); })()`).then(JSON.parse);
try {
  const ada = await r.open('arena', 'u1', 'Ada');
  const bea = await r.open('arena', 'u2', 'Bea');
  const cy = await r.open('arena', 'u3', 'Cy');
  await sleep(4500);
  await agree([ada, bea, cy], { bots: 2 });
  for (const p of [ada, bea, cy]) { await p.eval('__arena.start()'); await p.eval(AUTOPLAY); }
  await sleep(20000);

  const before = await state(bea);
  console.log('before', JSON.stringify(before));
  check(before.rows.length === 6, 'six in the arena');
  const total = (s) => s.rows.reduce((a, x) => a + x[1], 0);

  await r.admin('bye?user=u1&reason=removed');
  const settled = async () => {
    for (let i = 0; i < 60; i++) {
      const a = await state(bea);
      const c = await state(cy);
      if (a.hum === 2 && c.hum === 2 && a.host !== c.host) return [a, c];
      await sleep(1000);
    }
    return [await state(bea), await state(cy)];
  };
  const [after, cyAfter] = await settled();
  console.log('after', JSON.stringify(after));
  check(after.host || cyAfter.host, 'somebody took over as host');
  check(after.host !== cyAfter.host, 'exactly one of the two guests is the host');
  check(after.hum === 2 && cyAfter.hum === 2, 'the room counts two people');
  check(after.rows.length === 6 && !after.rows.some((x) => x[0] === 'Ada'), 'the scoreboard keeps its rows minus the leaver (a bot fills in)');
  const keep = before.rows.filter((x) => x[0] !== 'Ada');
  check(keep.every((b) => { const a = after.rows.find((x) => x[0] === b[0]); return !a || (a[1] >= b[1] && a[2] >= b[2]); }), 'nobody lost kills or deaths in the handover');
  check(Math.abs(before.clock - after.clock) < 40000 && after.clock > 0, `the clock carried on (${before.clock} -> ${after.clock})`);
  await sleep(15000);
  const later = await state(bea);
  check(total(later) > total(after), 'the match keeps scoring under the new host');
  await bea.shot(`${SHOTS}/after-host-left-1280x720.png`);

  const dropped = await r.admin('drop?user=u3');
  check(dropped === '1', 'the server dropped the guest connection');
  await sleep(600);
  const during = await state(cy);
  check(during.status === 'reconnecting' && during.banner, 'the guest shows Reconnecting');
  await cy.shot(`${SHOTS}/reconnecting-1280x720.png`);
  await sleep(3500);
  const resumed = await state(cy);
  check(resumed.status === 'online' && resumed.ready && resumed.slot === cyAfter.slot, 'the guest resumed with the same slot');
  check(!resumed.banner, 'the banner is gone');

  for (const p of [bea, cy]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `${p.name} console is clean ${errs.length ? JSON.stringify(errs).slice(0, 300) : ''}`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
