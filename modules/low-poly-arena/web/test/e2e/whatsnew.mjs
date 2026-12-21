// The "What's new" note: a first visit stays quiet, a stale stored version shows it once at the start screen, and a reload does not repeat it.
// Pictures go to SHOTS. Usage: node test/e2e/whatsnew.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { SHOTS, errorsOf, rig, seated, sleep, waitFor } from './lib.mjs';

const version = JSON.parse(readFileSync(new URL('../../../manifest.json', import.meta.url), 'utf8')).version;
const KEY = 'whats_new_seen';
const NOTE = '!!document.querySelector(".wn-scrim")';
mkdirSync(SHOTS, { recursive: true });
async function untilEval(page, expr, ms) {
  for (let t = 0; t < ms; t += 100) { if (await page.eval(expr)) return true; await sleep(100); }
  return false;
}

const r = await rig();
async function marked(user) {
  for (let t = 0; t < 3000; t += 100) { if (r.srv.store.peek(user, KEY) === version) return true; await sleep(100); }
  return false;
}
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
// The note and its button sit wholly inside the window.
const fits = `(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const c = q('.wn-card'); const b = q('.wn-btn'); return c.top >= 0 && c.left >= 0 && c.bottom <= innerHeight && c.right <= innerWidth && b.bottom <= c.bottom && b.height >= 28; })()`;
try {
  const first = await r.open('wn', 'new', 'Ada');
  await seated(first);
  await sleep(3000);
  check(!(await first.eval(NOTE)), 'a first visit shows no note');
  check(r.srv.store.peek('new', KEY) === version, 'and stores the current version');

  await first.close();
  r.srv.store.seed('old', KEY, '0.0.1');
  const stale = await r.open('wn-old', 'old', 'Bea');
  await seated(stale);
  check(!!(await waitFor(stale, NOTE, 10000)), 'a stale stored version shows the note');
  check(await stale.eval('document.querySelector(".wn-title").textContent') === `What's new in ${version}`, 'titled with the version');
  check(await stale.eval('document.querySelectorAll(".wn-list li").length') > 0, 'with the change lines');
  check(await stale.eval('document.activeElement === document.querySelector(".wn-btn")'), 'the button has the focus');
  check(r.srv.store.peek('old', KEY) === '0.0.1', 'showing it does not use up the note');
  await stale.shot(`${SHOTS}/whatsnew-desktop.png`);
  await stale.eval('window.__k = 0; window.addEventListener("keydown", () => { window.__k++; }); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 0, 'keys do not reach the game while it is open');
  check(await stale.eval('document.querySelectorAll("body > [inert]").length > 0'), 'the page under the note is inert');
  await stale.key('Escape');
  await waitFor(stale, `!${NOTE}`, 3000, 50);
  check(!(await stale.eval(NOTE)), 'Escape closes it');
  check(await marked('old'), 'dismissing it stores the version');
  check(await stale.eval('document.querySelectorAll("body > [inert]").length === 0'), 'and the page is live again');
  await stale.eval('document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 1, 'keys reach the game once it is closed');
  check(await stale.eval('__arena.session() && true'), 'and the game is still there');
  await stale.close();

  const again = await r.open('wn-old', 'old', 'Bea');
  await seated(again);
  await sleep(3000);
  check(!(await again.eval(NOTE)), 'a reload does not show it again');

  await again.close();
  r.srv.store.delayMs = 2500;
  r.srv.store.seed('pre', KEY, '0.0.1');
  const pre = await r.open('wn-pre', 'pre', 'Ed');
  await sleep(800);
  await pre.eval(`(() => { const el = [...document.body.children].find((e) => e.tagName !== 'SCRIPT'); el.setAttribute('inert', ''); el.dataset.pre = '1'; })()`);
  r.srv.store.delayMs = 0;
  check(await untilEval(pre, NOTE, 15000), 'a stale player sees it with the game page already inert');
  await pre.key('Escape');
  check(await untilEval(pre, `!${NOTE}`, 3000), 'and Escape closes it');
  check(await pre.eval(`document.querySelector('[data-pre]').hasAttribute('inert')`), 'an element the game made inert itself stays inert');
  await pre.close();

  r.srv.store.seed('pad', KEY, '0.0.1');
  const pad = await r.open('wn-pad', 'pad', 'Fy');
  await seated(pad);
  await pad.eval(`window.__down = -1; navigator.getGamepads = () => [{ connected: true, id: 'stub', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: window.__down === i, value: window.__down === i ? 1 : 0 })) }]`);
  check(await untilEval(pad, NOTE, 15000), 'a stale player sees it on a page with a controller');
  await pad.eval('window.__down = 0');
  check(await untilEval(pad, `!${NOTE}`, 3000), 'the controller A button dismisses it');
  await sleep(600);
  check(await pad.eval('!__arena.session().playing'), 'and the same press did not start the game');
  await pad.eval('window.__down = -1');
  await sleep(300);
  check(await marked('pad'), 'a controller dismissal stores the version');
  await pad.eval('window.__down = 9');
  await sleep(600);
  check(await pad.eval('__arena.session().playing'), 'a controller Start press after it is closed starts the game');
  await pad.close();

  r.srv.store.seed('play', KEY, '0.0.1');
  const play = await r.open('wn-play', 'play', 'Cy');
  check(await untilEval(play, NOTE, 15000), 'a stale player sees it on another page');
  await play.eval(`document.querySelector('#play').click()`);
  check(await untilEval(play, `!${NOTE}`, 5000), 'the note closes by itself when the page leaves the start screen');
  check(r.srv.store.peek('play', KEY) === '0.0.1', 'and a note that was barely seen is not used up');
  check(await play.eval('document.querySelectorAll("body > [inert]").length === 0'), 'and leaves nothing inert');
  await sleep(1500);
  check(!(await play.eval(NOTE)), 'and it does not come back');
  await play.close();
  r.srv.store.seed('tap', KEY, '0.0.1');
  const tap = await r.open('wn-tap', 'tap', 'Cy', { width: 740, height: 340, touch: true });
  await seated(tap);
  check(!!(await waitFor(tap, NOTE, 10000)), 'the note shows on a sideways phone');
  check(await tap.eval(fits), 'it fits at 740x340');
  await tap.shot(`${SHOTS}/whatsnew-740x340.png`);
  await tap.click(4, 4);
  await waitFor(tap, `!${NOTE}`, 3000, 50);
  check(!(await tap.eval(NOTE)), 'a tap outside closes it');

  r.srv.store.seed('small', KEY, '0.0.1');
  await tap.close();
  const small = await r.open('wn-small', 'small', 'Di', { width: 664, height: 390, touch: true });
  await seated(small);
  await waitFor(small, NOTE, 10000);
  check(await small.eval(fits), 'it fits at 664x390');
  await small.eval('document.querySelector(".wn-btn").click()');
  check(!(await small.eval(NOTE)), 'Got it closes it');

  for (const p of [first, again, tap, small, play, pre, pad]) check(errorsOf(p).length === 0, `${p.name} console is clean`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
