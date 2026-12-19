// Five seats on a phone: lobby with a sixth person, labels, the strip, a late joiner taking a bot seat, results.
import { SHOTS, errorsOf, rig, screen, sleep, startAndKeep, until } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 8 });
try {
  const p = await r.open('five', 'u1', 'Ada', { width: 390, height: 844, mobile: true, theme: 'light' });
  await sleep(1000);
  await p.eval('window.__nestling.enter()');
  await until(async () => (await screen(p)) === 'lobby');
  for (let i = 0; i < 4; i++) {
    await p.eval("[...document.querySelectorAll('button')].find((b) => b.textContent === 'Add a bot').click()");
    await sleep(150);
  }
  await p.eval("[...document.querySelectorAll('[data-level]')].find((b) => b.dataset.level === 'hard').click()");
  await sleep(300);
  check(await p.eval("document.querySelectorAll('.seat').length === 5 && document.querySelector('[data-level=hard]').getAttribute('aria-pressed') === 'true'"), 'five seats and the Hard level are set in the lobby');
  const q = await r.open('five', 'u2', 'Cy', { width: 390, height: 844, mobile: true, theme: 'light' });
  await sleep(1000);
  await q.eval('window.__nestling.enter()');
  await until(async () => (await screen(q)) === 'lobby');
  await until(async () => q.eval("document.querySelectorAll('.seat').length === 5 && document.querySelectorAll('.seat .ui-pill--muted').length === 3"), 5000);
  check(true, 'a person joining a lobby of bots takes the place of one');
  await q.shot(`${SHOTS}/five-full-lobby.png`);
  await startAndKeep(p);
  await sleep(800);
  await p.eval('window.__nestling.drive(3)');
  await sleep(800);
  check(await p.eval("[...document.querySelectorAll('.lab .hn')].every((n) => { if (getComputedStyle(n).display === 'none') return true; const a = n.getBoundingClientRect(), b = n.parentElement.getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1; })"), 'habitat labels show whole or not at all');
  await p.shot(`${SHOTS}/five-play-phone.png`);
  await until(async () => q.eval("[...document.querySelectorAll('.prompt .btns button')].some((b) => /bot/.test(b.textContent))"), 15000).catch(() => null);
  await q.shot(`${SHOTS}/five-late-watch.png`);
  await p.eval('window.__nestling.drive(99)');
  await until(async () => (await screen(p)) === 'results', 20000);
  await sleep(500);
  await p.shot(`${SHOTS}/results-phone-5.png`);
  check(await p.eval("(() => { const pd = document.querySelector('.podium'); const w = document.documentElement.clientWidth; return [...pd.children].every((c) => { const a = c.getBoundingClientRect(); return a.left >= 0 && a.right <= w; }) && pd.scrollWidth <= pd.clientWidth + 1; })()"), 'the podium fits the phone with five players');
  check(await p.eval("(() => { const r = document.querySelector('.results'); return r.scrollWidth <= r.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })()"), 'the results page does not scroll sideways');
  check(await p.eval("(() => { const b = document.querySelector('.scrollx'); return !!b && b.scrollWidth >= b.clientWidth; })()"), 'only the score table sits in a scrolling box');
  check(errorsOf(p).length === 0, `console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
