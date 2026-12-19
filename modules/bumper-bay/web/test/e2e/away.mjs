// A page that goes quiet is marked away, and with nobody else to play the match waits instead of paying out wins.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const click = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.disabled) return false; e.click(); return true; })()`);
// The lobby is painted on the next frame, which a busy shared browser can delay, so wait for the control.
const clickWhen = async (p, sel) => { for (let i = 0; i < 40; i++) { if (await click(p, sel)) return true; await sleep(200); } return false; };
async function waitFor(fn, ms, step = 200) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(step); }
  return false;
}
const waiting = (p) => p.eval('__bay.state().wait');
const mute = (p) => p.eval(`(() => { const d = __bay.session.deps; d.realSend ??= d.send; d.send = () => false; })()`);
const unmute = (p) => p.eval(`(() => { const d = __bay.session.deps; d.send = d.realSend; })()`);

const r = await rig({ port: Number(process.env.PORT ?? 8843) });
try {
  for (const [label, w, h] of [['desk', 1280, 720], ['phone', 390, 844]]) {
    const ada = await r.open(`away-${label}`, 'u1', 'Ada', { width: w, height: h });
    const bea = await r.open(`away-${label}`, 'u2', 'Bea', { width: w, height: h });
    for (const p of [ada, bea]) check(await waitFor(() => p.eval(`__bay.status().status === 'online'`), 15000), `${label}: ${p.name} is online`);
    for (const p of [ada, bea]) await clickWhen(p, '[data-act=play]');
    check(await waitFor(async () => (await ada.eval('(__bay.state()?.members ?? []).filter((m) => !m.bot).length')) === 2, 8000), `${label}: both are seated`);
    await clickWhen(ada, '[data-act=bots][data-v="0"]');
    await sleep(400);
    await clickWhen(ada, '[data-act=start]');
    check(await waitFor(async () => (await ada.eval('__bay.state().ph')) === 2, 9000), `${label}: the match is in play`);
    await mute(bea);
    check(await waitFor(async () => (await waiting(ada)) === 'Bea', 8000), `${label}: the host waits for Bea once she goes quiet`);
    await sleep(500);
    check(await ada.eval(`!document.querySelector('#wait').classList.contains('hidden') && /Waiting for Bea/.test(document.querySelector('#wait').textContent)`), `${label}: the host sees Waiting for Bea`);
    check(await ada.eval(`!!document.querySelector('#wait [data-act=tolobby]')`), `${label}: with a button to go back to the lobby`);
    check(await bea.eval(`!document.querySelector('#wait [data-act=tolobby]')`), `${label}: the quiet page is offered no such button`);
    await ada.shot(`${SHOTS}/${label}-away-wait.png`);
    const t = await ada.eval('__bay.state().rd + "," + __bay.session.host.sim.t');
    await sleep(3000);
    check(await ada.eval('__bay.state().rd + "," + __bay.session.host.sim.t') === t, `${label}: the water stands still while waiting`);
    await unmute(bea);
    check(await waitFor(async () => (await waiting(ada)) === '', 6000), `${label}: the match carries on when Bea is back`);
    await mute(bea);
    check(await waitFor(async () => (await waiting(ada)) === 'Bea', 8000), `${label}: and waits again`);
    await clickWhen(ada, '#wait [data-act=tolobby]');
    check(await waitFor(async () => (await ada.eval('__bay.state().ph')) === 0, 4000), `${label}: Back to lobby ends the match`);
    for (const p of [ada, bea]) check(errorsOf(p).length === 0, `${label}: console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
  }
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
