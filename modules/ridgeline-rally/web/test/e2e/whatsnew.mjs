// The "What's new" note: quiet on a first visit, shown once at the start screen after an update, gone on a reload, and out of the way when play begins.
// Usage: node test/e2e/whatsnew.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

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
const nothingInert = 'document.querySelectorAll("body > [inert]").length === 0';

const r = await rig({ port: Number(process.env.PORT ?? 8833) });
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
  check(await stale.eval('document.querySelectorAll("body > [inert]").length > 0'), 'the page under the note is inert');
  check(r.srv.store.peek('old', KEY) === '0.0.1', 'showing it does not use up the note');
  await stale.shot(`${SHOTS}/whatsnew-ridgeline-rally-desktop.png`);
  await stale.eval('window.__k = 0; window.addEventListener("keydown", () => { window.__k++; }); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 0, 'keys do not reach the game while it is open');
  await stale.key('Escape');
  check(await until(stale, `!${NOTE}`, 3000), 'Escape closes it');
  check(await marked('old'), 'dismissing it stores the version');
  check(await stale.eval(nothingInert), 'and the page is live again');
  await stale.eval('document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 1, 'keys reach the game once it is closed');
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
  check(await until(pre, NOTE, 15000), 'a stale player sees it with the game page already inert');
  await pre.key('Escape');
  check(await until(pre, `!${NOTE}`, 3000), 'and Escape closes it');
  check(await pre.eval(`document.querySelector('[data-pre]').hasAttribute('inert')`), 'an element the game made inert itself stays inert');
  await pre.close();

  r.srv.store.seed('pad', KEY, '0.0.1');
  const pad = await r.open('wn-pad', 'pad', 'Fy');
  await pad.eval(`window.__down = -1; navigator.getGamepads = () => [{ connected: true, id: 'stub', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: window.__down === i, value: window.__down === i ? 1 : 0 })) }]`);
  check(await until(pad, NOTE, 15000), 'a stale player sees it on a page with a controller');
  await pad.eval('window.__down = 0');
  check(await until(pad, `!${NOTE}`, 3000), 'the controller A button dismisses it');
  await sleep(600);
  check(await pad.eval("window.__rally.menus.start.classList.contains('show')"), 'and the same press did not start the game');
  await pad.eval('window.__down = -1');
  await sleep(300);
  check(await marked('pad'), 'a controller dismissal stores the version');
  await pad.close();

  r.srv.store.seed('play', KEY, '0.0.1');
  const play = await r.open('wn-play', 'play', 'Cy');
  check(await until(play, NOTE, 10000), 'a stale player sees it again on another page');
  await play.eval('window.__rally.setScreen(\'lobby\')');
  check(await until(play, `!${NOTE}`, 3000), 'the note closes by itself when the page leaves the start screen');
  check(r.srv.store.peek('play', KEY) === '0.0.1', 'and a note that was barely seen is not used up');
  check(await play.eval(nothingInert), 'and leaves nothing inert');
  check(await play.eval("!window.__rally.menus.start.classList.contains('show')"), 'while the game carries on');
  await sleep(1500);
  check(!(await play.eval(NOTE)), 'and it does not come back');
  check([stale, again, play, pre, pad].every((p) => errorsOf(p).length === 0), `console is clean ${JSON.stringify([...errorsOf(stale), ...errorsOf(again), ...errorsOf(play)]).slice(0, 300)}`);
} finally { await r.close(); }
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed ? 1 : 0);
