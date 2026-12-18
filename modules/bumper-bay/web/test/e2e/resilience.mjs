// Late joiners, a host that leaves, a dropped connection that resumes, a full room, and playing alone.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const click = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.disabled) return false; e.click(); return true; })()`);
const state = (p, expr) => p.eval(`(() => { const s = __bay.state(); return s ? (${expr}) : null; })()`);
async function waitFor(fn, ms, step = 200) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(step); }
  return false;
}
const online = (p) => p.eval('__bay.status().status');
const AUTO = `(() => {
  if (window.__ap) clearInterval(window.__ap);
  window.__ap = setInterval(() => {
    const f = __bay.frame(); const me = __bay.session.me();
    if (!f || !me) return;
    const b = f.boats.find((q) => q.slot === me.slot);
    if (!b || !b.alive) { __bay.force([0, 0]); return; }
    let best = null; let bd = 1e9;
    for (const o of f.boats) { if (o.slot === me.slot || !o.alive) continue; const d = Math.hypot(o.x - b.x, o.y - b.y); if (d < bd) { bd = d; best = o; } }
    if (!best) return;
    let dx = best.x - b.x; let dy = best.y - b.y;
    if (Math.hypot(b.x, b.y) > f.ring - 4) { dx = -b.x; dy = -b.y; }
    const l = Math.hypot(dx, dy) || 1;
    __bay.force([dx / l, dy / l]);
    if (bd < 6 && Math.random() < 0.15) __bay.dash();
  }, 60);
})()`;

let r = await rig({ port: Number(process.env.PORT ?? 9371), max: 4 });
try {
  const ada = await r.open('res', 'u1', 'Ada');
  const bea = await r.open('res', 'u2', 'Bea');
  const cy = await r.open('res', 'u3', 'Cy');
  await sleep(2500);
  for (const p of [ada, bea, cy]) await click(p, '[data-act=play]');
  await sleep(600);
  await click(ada, '[data-act=bots][data-v="0"]');
  await sleep(500);
  await click(bea, '[data-act=start]');
  check(await waitFor(async () => (await state(cy, 's.ph')) === 2, 8000), 'three humans start a match with no bots');
  for (const p of [ada, bea, cy]) await p.eval(AUTO);

  const dee = await r.open('res', 'u4', 'Dee');
  await sleep(2500);
  await click(dee, '[data-act=play]');
  check(await waitFor(async () => (await state(dee, 's.members.length')) === 4, 4000), 'a late joiner appears on every page');
  check(await state(ada, 's.members.find((m) => m.name === "Dee").late') === true, 'a player joining mid round is marked as watching');
  check(await dee.eval('__bay.session.me().late') === true, 'the late joiner knows they are watching');
  await sleep(600);
  await dee.shot(`${SHOTS}/e2e-late-join.png`);
  const err4 = await r.open('res', 'u5', 'Eve');
  await sleep(2500);
  check(await err4.eval('__bay.status().status') === 'closed' && await err4.eval('__bay.status().detail') === 'room_full', 'a fifth player is told the room is full');
  check(await err4.eval(`document.getElementById('closed').textContent.includes('The room is full')`), 'the full room message is on screen');
  await err4.shot(`${SHOTS}/e2e-room-full.png`);
  await err4.close();

  // A hidden page hands the host role on by itself, so find who hosts now instead of assuming.
  const players = [ada, bea, cy];
  const flags = await Promise.all(players.map((p) => p.eval('__bay.session.isHost')));
  const leaving = players[flags.indexOf(true)];
  const staying = players.filter((p) => p !== leaving);
  const epBefore = await state(staying[0], 's.ep');
  await leaving.close();
  check(await waitFor(async () => (await Promise.all(staying.map((p) => p.eval('__bay.session.isHost')))).filter(Boolean).length === 1, 12000), 'when the host leaves exactly one of the others takes over as host');
  check(await waitFor(async () => (await state(staying[0], 's.ep')) > epBefore && (await state(staying[1], 's.ep')) === (await state(staying[0], 's.ep')), 4000), 'guests and the new host agree on a newer epoch');
  const host2 = staying[(await Promise.all(staying.map((p) => p.eval('__bay.session.isHost')))).indexOf(true)];
  const guest2 = staying.find((p) => p !== host2);
  await host2.eval('__bay.warp(3)');
  check(await waitFor(async () => (await state(dee, 's.rd')) >= 2 || (await state(dee, 's.ph')) === 3, 90000, 500), 'the match carries on after the handoff');
  await host2.shot(`${SHOTS}/e2e-after-handoff.png`);
  check(await waitFor(async () => (await state(guest2, 's.members.length')) === 3, 40000, 500), 'the host that left drops off the roster when the relay lets go of the seat');
  check(await waitFor(async () => (await state(dee, 's.members.find((m) => m.name === "Dee").late')) === false, 30000, 500), 'the late joiner plays from the next round');

  const idBefore = await guest2.eval('__bay.session.you');
  await guest2.eval('__bay.drop()');
  await sleep(300);
  check(await waitFor(async () => (await online(guest2)) === 'online', 8000), 'a dropped connection comes back by itself');
  await sleep(1200);
  check(await guest2.eval('__bay.session.you') === idBefore, 'it takes the same seat back');
  check(await state(guest2, `s.members.some((m) => m.name === ${JSON.stringify(guest2.name)})`) === true, 'the same player is still in the roster after the drop');
  for (const p of [...staying, dee]) check(errorsOf(p).length === 0, `${p.name} console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
} finally {
  await r.close();
}

r = await rig({ port: Number(process.env.PORT ?? 9371) + 1 });
try {
  const solo = await r.open('solo', 'u1', 'Sol');
  await sleep(2500);
  await click(solo, '[data-act=play]');
  await sleep(800);
  check(await state(solo, 's.members.length') === 4 && await state(solo, 's.members.filter((m) => m.bot).length') === 3, 'alone with the default setting three bots fill the lobby');
  await click(solo, '[data-act=bots][data-v="0"]');
  await sleep(700);
  check(await state(solo, 's.members.length') === 1, 'bots off leaves one boat');
  check(await solo.eval(`document.querySelector('[data-act=start]').disabled`), 'start is off with nobody to play');
  check(await solo.eval(`document.getElementById('lobby').textContent.includes('Waiting for another player')`), 'the lobby says it is waiting for players');
  await solo.shot(`${SHOTS}/e2e-alone-waiting.png`);
  await click(solo, '[data-act=bots][data-v="1"]');
  await sleep(500);
  await click(solo, '[data-act=start]');
  check(await waitFor(async () => (await state(solo, 's.ph')) === 2, 6000), 'alone with bots a match starts');
  await solo.eval(AUTO);
  await solo.eval('__bay.warp(20)');
  check(await waitFor(async () => (await state(solo, 's.ph')) === 3, 60000, 500), 'a round against bots ends');
  check(errorsOf(solo).length === 0, `console is clean ${JSON.stringify(errorsOf(solo)).slice(0, 200)}`);
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
