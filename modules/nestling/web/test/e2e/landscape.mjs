// A phone on its side and a small desktop window: the board, the actions and the hand all stay reachable.
import { SHOTS, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });
try {
  const p = await r.open('land', 'u1', 'Ada', { width: 844, height: 390, mobile: true, theme: 'dark' });
  await sleep(1200);
  await p.eval('window.__nestling.enter()');
  await until(async () => (await screen(p)) === 'lobby');
  await p.shot(`${SHOTS}/land-lobby.png`);
  await p.tapSel('[data-go=start]');
  await until(async () => p.center('[data-keep="0"]'));
  await p.shot(`${SHOTS}/land-goal.png`);
  await p.tapSel('[data-keep="0"]');
  await until(async () => { const v = await view(p); return v?.pend?.kind === 'act' && v.pend.seat === v.me; }, 25000);
  await sleep(800);
  await p.shot(`${SHOTS}/land-turn.png`);
  const reach = await p.eval(`(() => { const q = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.height > 20; }; return { actions: q('[data-act=forage]'), tray: q('.tray .hcard') }; })()`);
  check(reach.actions === true, 'actions are on screen in landscape');
  await p.tapSel('[data-act=forage]');
  await p.shot(`${SHOTS}/land-forage.png`);
  check(await p.center('.tok.pick') !== null, 'pantry tokens can be reached in landscape');
  check(errorsOf(p).length === 0, 'console is clean');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
