// The "What's new" note: a first visit stays quiet, a stale stored version shows it once at the start screen, and a reload does not repeat it.
// Usage: node test/e2e/whatsnew.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep, tapAt } from './lib.mjs';

const version = JSON.parse(readFileSync(new URL('../../../manifest.json', import.meta.url), 'utf8')).version;
const KEY = 'whats_new_seen';
const NOTE = '!!document.querySelector(".wn-scrim")';
mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
async function until(page, expr, ms) {
  for (let t = 0; t < ms; t += 100) { if (await page.eval(expr)) return true; await sleep(100); }
  return false;
}
const fits = `(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const c = q('.wn-card'); const b = q('.wn-btn'); return c.top >= 0 && c.left >= 0 && c.bottom <= innerHeight && c.right <= innerWidth && b.bottom <= c.bottom && b.height >= 28; })()`;

async function untilEval(page, expr, ms) {
  for (let t = 0; t < ms; t += 100) { if (await page.eval(expr)) return true; await sleep(100); }
  return false;
}

const r = await rig({ port: Number(process.env.PORT ?? 8826) });
async function marked(user) {
  for (let t = 0; t < 3000; t += 100) { if (r.srv.store.peek(user, KEY) === version) return true; await sleep(100); }
  return false;
}
try {
  const first = await r.open('wn-new', 'new', 'Ada');
  await sleep(3000);
  check(!(await first.eval(NOTE)), 'a first visit shows no note');
  check(r.srv.store.peek('new', KEY) === version, 'and stores the current version');
  await first.close();

  r.srv.store.seed('old', KEY, '0.0.1');
  const stale = await r.open('wn-old', 'old', 'Bea');
  check(await until(stale, NOTE, 10000), 'a stale stored version shows the note');
  check(await stale.eval('document.querySelector(".wn-title").textContent') === `What's new in ${version}`, 'titled with the version');
  check(await stale.eval('document.activeElement === document.querySelector(".wn-btn")'), 'the button has the focus');
  check(r.srv.store.peek('old', KEY) === '0.0.1', 'showing it does not use up the note');
  await stale.shot(`${SHOTS}/whatsnew-stonefall-desktop.png`);
  await stale.eval('window.__k = 0; window.addEventListener("keydown", () => { window.__k++; }); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 0, 'keys do not reach the game while it is open');
  check(await stale.eval('document.querySelectorAll("body > [inert]").length > 0'), 'the page under the note is inert');
  await stale.key('Escape');
  check(await until(stale, `!${NOTE}`, 3000), 'Escape closes it');
  check(await marked('old'), 'dismissing it stores the version');
  check(await stale.eval('document.querySelectorAll("body > [inert]").length === 0'), 'and the page is live again');
  await stale.eval('document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 1, 'keys reach the game once it is closed');
  check(await stale.eval(`!!document.querySelector('[data-act=play]')`), 'the start screen is still there');
  await stale.close();

  const again = await r.open('wn-old', 'old', 'Bea');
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

  r.srv.store.seed('play', KEY, '0.0.1');
  const play = await r.open('wn-play', 'play', 'Cy');
  check(await untilEval(play, NOTE, 15000), 'a stale player sees it on another page');
  await play.eval(`document.querySelector('[data-act=play]').click()`);
  check(await untilEval(play, `!${NOTE}`, 5000), 'the note closes by itself when the page leaves the start screen');
  check(r.srv.store.peek('play', KEY) === '0.0.1', 'and a note that was barely seen is not used up');
  check(await play.eval('document.querySelectorAll("body > [inert]").length === 0'), 'and leaves nothing inert');
  await sleep(1500);
  check(!(await play.eval(NOTE)), 'and it does not come back');
  r.srv.store.seed('tap', KEY, '0.0.1');
  const tap = await r.open('wn-tap', 'tap', 'Cy', { width: 740, height: 340, touch: true });
  check(await until(tap, NOTE, 10000), 'the note shows on a sideways phone');
  check(await tap.eval(fits), 'it fits at 740x340');
  await tap.shot(`${SHOTS}/whatsnew-stonefall-740x340.png`);
  await tapAt(tap, 4, 4);
  check(await until(tap, `!${NOTE}`, 3000), 'a tap outside closes it');
  check(errorsOf(tap).length === 0 && errorsOf(stale).length === 0, `console is clean ${JSON.stringify([...errorsOf(tap), ...errorsOf(stale)]).slice(0, 300)}`);
} finally { await r.close(); }
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed ? 1 : 0);
