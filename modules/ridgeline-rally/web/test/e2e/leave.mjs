// The way back to the chat: on the start screen and in settings, from a page of its own and from inside a frame.
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig();
const shown = "[...document.querySelectorAll('button')].filter((b) => b.offsetParent && /Leave game|Use the back/.test(b.textContent))";
const named = (t) => `[...document.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.includes('${t}'))`;
try {
  for (const [label, width, height] of [['desk', 1280, 720], ['phone', 390, 844]]) {
    const a = await r.open(`leave-${label}`, 'u1', 'Ada', { width, height });
    await sleep(2500);
    check(await a.eval(`${shown}.length`) === 1, `${label}: the start screen has it`);
    check(await a.eval('document.documentElement.scrollWidth <= innerWidth'), `${label}: nothing runs off the side`);
    await a.shot(`${SHOTS}/leave-${label}-start.png`);
    await a.eval(`window.__left = []; window.close = () => __left.push('close'); ${shown}[0].click()`);
    await sleep(1000);
    check(await a.eval('__left.join()') === 'close', `${label}: it closes a page of its own`);
    check(await a.eval(`${shown}[0].textContent.includes('Use the back')`), `${label}: still here, it says where to go`);
    await a.eval(`${named('Settings')}.click()`);
    await sleep(500);
    check(await a.eval(`${shown}.length`) >= 1, `${label}: settings has it`);
    await a.shot(`${SHOTS}/leave-${label}-settings.png`);
    check(errorsOf(a).length === 0, `${label}: the console is clean ${JSON.stringify(errorsOf(a)).slice(0, 200)}`);
  }
  // Framed, as the web app shows it: the page asks its parent and does not close anything.
  const p = await r.open('leave-frame', 'u1', 'Ada');
  for (let i = 0; i < 40 && await p.eval(`${shown}.length`) === 0; i++) await sleep(500);
  await p.eval(`window.__got = []; window.close = () => __got.push('closed'); window.parent = { postMessage: (d) => __got.push(d) }; ${shown}[0].click()`);
  check(await p.eval('__got.join()') === 'slimm:leave', 'framed, it asks the app to leave');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
