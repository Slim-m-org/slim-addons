// Six pages and two bots fill the table behind a slow, jittery line: it must stay smooth, inside the relay limits, and finish rounds.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const click = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.disabled) return false; e.click(); return true; })()`);
async function waitFor(fn, ms, step = 250) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(step); }
  return false;
}
const AUTO = `(() => {
  if (window.__ap) clearInterval(window.__ap);
  window.__ap = setInterval(() => {
    const f = __bay.frame(); const me = __bay.session.me();
    if (!f || !me) return;
    const b = f.boats.find((q) => q.slot === me.slot);
    if (!b || !b.alive) { __bay.force([0, 0]); return; }
    let best = null; let bd = 1e9;
    for (const o of f.boats) { if (o.slot === me.slot || !o.alive) continue; const d = Math.hypot(o.x - b.x, o.y - b.y); if (d < bd) { bd = d; best = o; } }
    if (!best) return;
    let dx = best.x - b.x; let dy = best.y - b.y;
    if (Math.hypot(b.x, b.y) > f.ring - 4) { dx = -b.x; dy = -b.y; }
    const l = Math.hypot(dx, dy) || 1;
    __bay.force([dx / l, dy / l]);
    if (bd < 6 && Math.random() < 0.15) __bay.dash();
  }, 60);
})()`;
// Samples a guest's own view of the boats every frame and reports the fastest any boat appeared to move, in units a second.
const WATCH = `(() => {
  window.__jump = 0; let prev = null; let at = 0;
  const step = (now) => {
    const f = __bay.frame();
    if (f) { const cur = new Map(f.boats.filter((b) => b.alive).map((b) => [b.slot, b])); if (prev && now > at) for (const [s, b] of cur) { const p = prev.get(s); if (p) window.__jump = Math.max(window.__jump, Math.hypot(b.x - p.x, b.y - p.y) / ((now - at) / 1000)); } prev = cur; at = now; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
})()`;

const r = await rig({ port: Number(process.env.PORT ?? 9411), netem: { delay: 45, jitter: 25, loss: 0.01 } });
try {
  const pages = [];
  for (let i = 0; i < 6; i++) pages.push(await r.open('crowd', `u${i + 1}`, ['Ada', 'Bea', 'Cy', 'Dee', 'Eli', 'Fay'][i], { width: 960, height: 600 }));
  await sleep(3500);
  for (const p of pages) await click(p, '[data-act=play]');
  await sleep(800);
  await click(pages[0], '[data-act=bots][data-v="2"]');
  await sleep(400);
  await click(pages[0], '[data-act=fill][data-v="5"]');
  await sleep(400);
  await click(pages[0], '[data-act=fill][data-v="6"]');
  await sleep(400);
  await click(pages[0], '[data-act=fill][data-v="7"]');
  await sleep(400);
  await click(pages[0], '[data-act=fill][data-v="8"]');
  await sleep(1500);
  check(await pages[3].eval('__bay.state().members.length') === 8, 'six people and two bots fill the table of eight');
  // The lobby is painted on the next frame, which a busy shared browser can delay, so wait for the button.
  check(await waitFor(() => click(pages[0], '[data-act=start]'), 8000), 'the host can press Start');
  check(await waitFor(async () => (await pages[5].eval('__bay.state().ph')) === 2, 9000), 'the match starts for the page furthest down the line');
  for (const p of pages) await p.eval(AUTO);
  await pages[5].eval(WATCH);
  await sleep(9000);
  await pages[5].shot(`${SHOTS}/e2e-crowd.png`);
  const jump = await pages[5].eval('window.__jump');
  check(jump < 45, `no boat ever seems to move faster than 45 units a second on a laggy line (worst ${jump.toFixed(1)})`);
  const end = Date.now() + 100000;
  let round = await pages[0].eval('__bay.state().rd');
  let saw = false;
  while (Date.now() < end) {
    await pages[0].eval('__bay.warp(2)');
    const ph = await pages[2].eval('__bay.state().ph');
    if (ph === 3 || ph === 4 || (await pages[2].eval('__bay.state().rd')) > round) { saw = true; break; }
    await sleep(600);
  }
  check(saw, 'a round finishes with eight boats');
  const stats = JSON.parse(await r.admin('stats'));
  check(stats.rateKicks === 0 && stats.sizeKicks === 0, `nobody was kicked (${stats.rateKicks}, ${stats.sizeKicks})`);
  check(stats.peakIn <= 45 && stats.peakOut <= 60, `rates stayed inside the budget (in ${stats.peakIn}, out ${stats.peakOut})`);
  check(stats.maxFrameOut < 4096 + 128, `frames stayed small (${stats.maxFrameOut} bytes)`);
  for (const p of pages) check(errorsOf(p).length === 0, `${p.name} console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
