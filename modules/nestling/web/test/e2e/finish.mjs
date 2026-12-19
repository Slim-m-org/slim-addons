// A whole game against a bot, played out fast, then the results screen, the breakdown and Play again.
import { SHOTS, errorsOf, rig, screen, sleep, until } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });
try {
  for (const [name, w, h, mobile, theme] of [['desk', 1280, 800, false, 'dark'], ['phone', 390, 844, true, 'light'], ['wide', 1440, 900, false, 'light'], ['land', 844, 390, true, 'dark']]) {
    const p = await r.open(`fin-${name}`, 'u1', 'Ada', { width: w, height: h, mobile, theme });
    await sleep(1000);
    await p.eval('window.__nestling.enter()');
    await until(async () => (await screen(p)) === 'lobby');
    await p.clickSel('[data-go=start]');
    await until(async () => p.eval("!!document.querySelector('[data-keep=\"0\"]')"), 10000);
    await p.clickSel('[data-keep="0"]');
    await sleep(500);
    await p.eval('window.__nestling.drive(2)');
    await sleep(600);
    await p.shot(`${SHOTS}/mid-${name}.png`);
    await p.eval('window.__nestling.drive(99)');
    await until(async () => (await screen(p)) === 'results', 10000);
    await sleep(400);
    await p.shot(`${SHOTS}/results-${name}.png`);
    check(await p.eval("document.querySelectorAll('.score tr').length >= 3 && !!document.querySelector('.podium') && !document.querySelector('.results').textContent.includes('Final')"), `${name}: the score table lists everyone`);
    await p.clickSel('[data-go=again]');
    await until(async () => (await screen(p)) === 'lobby', 8000);
    check(true, `${name}: Play again returns to the lobby`);
    check(errorsOf(p).length === 0, `${name}: console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
