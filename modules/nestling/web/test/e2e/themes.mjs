// Every screen in both themes: the page address decides, and dark is the default.
import { SHOTS, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });
try {
  for (const theme of ['dark', 'light']) {
    const p = await r.open(`th-${theme}`, 'u1', 'Ada', { width: 390, height: 844, mobile: true, theme });
    await sleep(1200);
    check((await p.eval("document.documentElement.classList.contains('light')")) === (theme === 'light'), `${theme}: the page uses the ${theme} theme`);
    await p.shot(`${SHOTS}/th-${theme}-start.png`);
    await p.eval('window.__nestling.enter()');
    await until(async () => (await screen(p)) === 'lobby');
    await p.shot(`${SHOTS}/th-${theme}-lobby.png`);
    await p.tapSel('[data-go=start]');
    await until(async () => (await p.center('[data-keep="0"]')));
    await p.shot(`${SHOTS}/th-${theme}-goal.png`);
    await p.tapSel('[data-keep="0"]');
    await until(async () => (await view(p))?.pend?.kind === 'act' && (await view(p)).pend.seat === (await view(p)).me, 20000);
    await sleep(900);
    await p.tapSel('[data-act=welcome]');
    await sleep(300);
    await p.shot(`${SHOTS}/th-${theme}-turn.png`);
    await p.eval('window.__nestling.startTutorial()');
    await sleep(500);
    await p.shot(`${SHOTS}/th-${theme}-lesson.png`);
    check(errorsOf(p).length === 0, `${theme}: console is clean`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
