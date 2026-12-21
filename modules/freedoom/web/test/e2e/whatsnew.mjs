// SPDX-License-Identifier: GPL-2.0-or-later
// The "What's new" note: a first visit stays quiet, a stale stored version shows it once at the start screen, and a reload does not repeat it.
import { mkdirSync, readFileSync } from 'node:fs';
import { SHOTS, errorsOf as allErrors, rig, sleep } from './lib.mjs';

// A scripted click is no user gesture, so the engine's pointer lock request is refused; that is not the note's doing.
const errorsOf = (page) => allErrors(page).filter((l) => !/user gesture is required to request Pointer Lock/.test(l.text));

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

async function untilEval(page, expr, ms) {
  for (let t = 0; t < ms; t += 100) { if (await page.eval(expr)) return true; await sleep(100); }
  return false;
}

const r = await rig();
async function marked(user) {
  for (let t = 0; t < 3000; t += 100) { if (r.srv.store.peek(user, KEY) === version) return true; await sleep(100); }
  return false;
}
try {
  const first = await r.open('wn-new', 'new', 'Ada');
  await sleep(4000);
  check(!(await first.eval(NOTE)), 'a first visit shows no note');
  check(r.srv.store.peek('new', KEY) === version, 'and stores the current version');
  await first.close();

  r.srv.store.seed('old', KEY, '0.0.1');
  const stale = await r.open('wn-old', 'old', 'Bea');
  check(await until(stale, NOTE, 15000), 'a stale stored version shows the note');
  check(await stale.eval('document.querySelector(".wn-title").textContent') === `What's new in ${version}`, 'titled with the version');
  check(r.srv.store.peek('old', KEY) === '0.0.1', 'showing it does not use up the note');
  await stale.shot(`${SHOTS}/whatsnew-freedoom-desktop.png`);
  await stale.eval('window.__k = 0; window.addEventListener("keydown", () => { window.__k++; }); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 0, 'keys do not reach the game while it is open');
  check(await stale.eval('document.querySelectorAll("body > [inert]").length > 0'), 'the page under the note is inert');
  await stale.key('Escape');
  check(await until(stale, `!${NOTE}`, 3000), 'Escape closes it');
  check(await marked('old'), 'dismissing it stores the version');
  check(await stale.eval('document.querySelectorAll("body > [inert]").length === 0'), 'and the page is live again');
  await stale.eval('document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 1, 'keys reach the game once it is closed');
  check(await stale.eval('__freedoom.mode()') === 'start', 'and the start screen is still up');
  await stale.close();

  const again = await r.open('wn-old', 'old', 'Bea');
  await sleep(4000);
  check(!(await again.eval(NOTE)), 'a reload does not show it again');
  r.srv.store.seed('tap', KEY, '0.0.1');
  const small = await r.open('wn-tap', 'tap', 'Di', { width: 740, height: 340 });
  check(await until(small, NOTE, 15000), 'the note shows at 740x340');
  check(await small.eval(`(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const c = q('.wn-card'); const b = q('.wn-btn'); return c.top >= 0 && c.left >= 0 && c.bottom <= innerHeight && c.right <= innerWidth && b.bottom <= c.bottom && b.height >= 28; })()`), 'and fits');
  await small.shot(`${SHOTS}/whatsnew-freedoom-740x340.png`);
  await small.close();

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

  r.srv.store.seed('late', KEY, '0.0.1');
  r.srv.store.delayMs = 3000;
  const late = await r.open('wn-late', 'late', 'Gi');
  await sleep(1200);
  await late.eval(`document.getElementById('play').click()`);
  await sleep(8000);
  check(!(await late.eval(NOTE)), 'the note does not appear while a game is starting, however late the store answers');
  check(r.srv.store.peek('late', KEY) === '0.0.1', 'and it is not marked');
  r.srv.store.delayMs = 0;
  await late.close();

  r.srv.store.seed('play', KEY, '0.0.1');
  const play = await r.open('wn-play', 'play', 'Cy');
  check(await untilEval(play, NOTE, 15000), 'a stale player sees it on another page');
  await play.eval(`document.querySelector('#play').click()`);
  check(await untilEval(play, `!${NOTE}`, 5000), 'the note closes by itself when the page leaves the start screen');
  check(r.srv.store.peek('play', KEY) === '0.0.1', 'and a note that was barely seen is not used up');
  check(await play.eval('document.querySelectorAll("body > [inert]").length === 0'), 'and leaves nothing inert');
  await sleep(1500);
  check(!(await play.eval(NOTE)), 'and it does not come back');
  check(errorsOf(stale).length === 0 && errorsOf(again).length === 0 && errorsOf(play).length === 0 && errorsOf(late).length === 0 && errorsOf(pre).length === 0, `console is clean ${JSON.stringify([...errorsOf(stale), ...errorsOf(again), ...errorsOf(play)]).slice(0, 400)}`);
} finally { await r.close(); }
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed ? 1 : 0);
