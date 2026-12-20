// Nudge in both directions, host to guest and guest to host, with what the nudged page and the sender see.
import { SHOTS, rig, screen, sleep, until, view, pickTokens } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8851), max: 5 });
const dock = (p) => p.eval("document.querySelector('.dock').innerText");
const banner = (p) => p.eval("(() => { const b = document.querySelector('.banner'); return b.classList.contains('on') ? b.textContent : ''; })()");
try {
  const a = await r.open('nud', 'u1', 'Ada');
  await sleep(1200);
  await a.eval('window.__nestling.enter()');
  const b = await r.open('nud', 'u2', 'Ben', { width: 390, height: 844, mobile: true });
  await sleep(1200);
  await b.eval('window.__nestling.enter()');
  await until(async () => (await screen(b)) === 'lobby');
  await a.clickSel('[data-go=start]');
  await until(async () => (await view(a))?.phase === 'setup');
  await until(async () => a.eval("!!document.querySelector('[data-keep=\"0\"]')"), 10000);
  await a.clickSel('[data-keep="0"]');
  await b.tapSel('[data-keep="0"]');
  await until(async () => (await view(a))?.phase === 'turn' && (await view(b))?.phase === 'turn');
  const pages = [a, b];
  for (let round = 0; round < 2; round++) {
    await until(async () => { const v = await view(a); const w = await view(b); return v?.pend?.kind === 'act' && w?.v === v.v; }, 15000);
    const mover = pages[(await view(a)).pend.seat];
    const other = mover === a ? b : a;
    const who = mover === a ? 'host' : 'guest';
    const from = other === a ? 'Ada' : 'Ben';
    await sleep(500);
    await other.eval("[...document.querySelectorAll('.turn .ui-btn')].find((x) => x.textContent === 'Nudge').click()");
    await sleep(1500);
    const text = await dock(mover);
    check(text.includes(`${from} is waiting for you`), `${who} is nudged and sees the line in the dock`);
    await mover.shot(`${SHOTS}/nudge-${who}-nudged.png`);
    await other.shot(`${SHOTS}/nudge-${who}-sender.png`);
    check(!(await dock(other)).includes('waiting for you'), 'the sender is not nudged');
    const sent = await dock(other);
    check(/nudge sent/i.test(sent), `the sender is told it went out: ${JSON.stringify(sent.slice(0, 120))}`);
    await mover.clickSel('[data-act=forage]');
    await pickTokens(mover, mover === b ? 'tap' : 'click');
    await mover[mover === b ? 'tapSel' : 'clickSel']('[data-go=confirm]');
    await sleep(400);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
