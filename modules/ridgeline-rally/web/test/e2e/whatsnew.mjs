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
  check(r.srv.store.peek('old', KEY) === version, 'the version is stored when the note appears');
  await stale.shot(`${SHOTS}/whatsnew-ridgeline-rally-desktop.png`);
  await stale.eval('window.__k = 0; window.addEventListener("keydown", () => { window.__k++; }); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 0, 'keys do not reach the game while it is open');
  await stale.key('Escape');
  check(await until(stale, `!${NOTE}`, 3000), 'Escape closes it');
  check(await stale.eval(nothingInert), 'and the page is live again');
  await stale.eval('document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }))');
  check(await stale.eval('window.__k') === 1, 'keys reach the game once it is closed');
  await stale.close();

  const again = await r.open('wn-old', 'old', 'Bea');
  await sleep(3000);
  check(!(await again.eval(NOTE)), 'a reload does not show it again');
  await again.close();

  r.srv.store.seed('play', KEY, '0.0.1');
  const play = await r.open('wn-play', 'play', 'Cy');
  check(await until(play, NOTE, 10000), 'a stale player sees it again on another page');
  await play.eval('window.__rally.setScreen(\'lobby\')');
  check(await until(play, `!${NOTE}`, 3000), 'play beginning under the note closes it');
  check(await play.eval(nothingInert), 'and leaves nothing inert');
  check(await play.eval("!window.__rally.menus.start.classList.contains('show')"), 'while the game carries on');
  await sleep(1500);
  check(!(await play.eval(NOTE)), 'and it does not come back');
  check([stale, again, play].every((p) => errorsOf(p).length === 0), `console is clean ${JSON.stringify([...errorsOf(stale), ...errorsOf(again), ...errorsOf(play)]).slice(0, 300)}`);
} finally { await r.close(); }
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed ? 1 : 0);
