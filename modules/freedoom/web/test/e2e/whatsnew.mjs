// SPDX-License-Identifier: GPL-2.0-or-later
// The "What's new" note: a first visit stays quiet, a stale stored version shows it once at the start screen, and a reload does not repeat it.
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

const r = await rig();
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
  check(r.srv.store.peek('old', KEY) === version, 'the version is stored when the note appears');
  await stale.shot(`${SHOTS}/whatsnew-freedoom-desktop.png`);
  await stale.key('Escape');
  check(await until(stale, `!${NOTE}`, 3000), 'Escape closes it');
  check(await stale.eval('__freedoom.mode()') === 'start', 'and the start screen is still up');
  await stale.close();

  const again = await r.open('wn-old', 'old', 'Bea');
  await sleep(4000);
  check(!(await again.eval(NOTE)), 'a reload does not show it again');
  check(errorsOf(stale).length === 0 && errorsOf(again).length === 0, 'console is clean');
} finally { await r.close(); }
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed ? 1 : 0);
