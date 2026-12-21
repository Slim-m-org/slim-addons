// The "What's new" note: a first visit stays quiet, a stale stored version shows it once at the start screen, and a reload does not repeat it.
// Pictures go to SHOTS. Usage: node test/e2e/whatsnew.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { SHOTS, errorsOf, rig, seated, sleep, waitFor } from './lib.mjs';

const version = JSON.parse(readFileSync(new URL('../../../manifest.json', import.meta.url), 'utf8')).version;
const KEY = 'whats_new_seen';
const NOTE = '!!document.querySelector(".wn-scrim")';
mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
// The note and its button sit wholly inside the window.
const fits = `(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const c = q('.wn-card'); const b = q('.wn-card .ui-btn'); return c.top >= 0 && c.left >= 0 && c.bottom <= innerHeight && c.right <= innerWidth && b.bottom <= c.bottom && b.height >= 28; })()`;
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
  check(await stale.eval('document.activeElement === document.querySelector(".wn-card .ui-btn")'), 'the button has the focus');
  check(r.srv.store.peek('old', KEY) === version, 'the version is stored when the note appears');
  await stale.shot(`${SHOTS}/whatsnew-desktop.png`);
  await stale.key('Escape');
  await waitFor(stale, `!${NOTE}`, 3000, 50);
  check(!(await stale.eval(NOTE)), 'Escape closes it');
  check(await stale.eval('__arena.session() && true'), 'and the game is still there');
  await stale.close();

  const again = await r.open('wn-old', 'old', 'Bea');
  await seated(again);
  await sleep(3000);
  check(!(await again.eval(NOTE)), 'a reload does not show it again');

  r.srv.store.seed('tap', KEY, '0.0.1');
  await again.close();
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
  await small.eval('document.querySelector(".wn-card .ui-btn").click()');
  check(!(await small.eval(NOTE)), 'Got it closes it');

  for (const p of [first, again, tap, small]) check(errorsOf(p).length === 0, `${p.name} console is clean`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
