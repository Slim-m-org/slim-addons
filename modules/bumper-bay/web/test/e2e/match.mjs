// Three players and bots play a whole match through the dev relay: start screen, lobby, rounds, results, play again.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };

// Steers toward the nearest rival and away from the edge, dashing now and then.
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

const phaseOf = (p) => p.eval('__bay.state() ? __bay.state().ph : -1');
const click = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.disabled) return false; e.click(); return true; })()`);
const visible = (p, id) => p.eval(`!document.getElementById('${id}').classList.contains('hidden')`);
async function waitFor(fn, ms, step = 250) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(step); }
  return false;
}

const r = await rig({ port: Number(process.env.PORT ?? 9361) });
try {
  const names = ['Ada', 'Bea', 'Cy'];
  const pages = [];
  for (let i = 0; i < 3; i++) pages.push(await r.open('match', `u${i + 1}`, names[i]));
  const [ada, bea, cy] = pages;
  check(await waitFor(async () => (await Promise.all(pages.map((p) => p.eval('__bay.status().status')))).every((s) => s === 'online'), 8000), 'all three pages connect');
  await sleep(1500);
  await ada.shot(`${SHOTS}/e2e-start.png`);
  check(await visible(ada, 'start'), 'the start screen is up first');
  for (const p of pages) await click(p, '[data-act=play]');
  await sleep(800);
  check(await waitFor(async () => (await Promise.all(pages.map((p) => p.eval('__bay.state() ? __bay.state().members.length : 0')))).every((n) => n === 3), 4000), 'every lobby lists three players');
  check(await visible(bea, 'lobby'), 'the lobby panel shows');
  check(await bea.eval(`document.querySelectorAll('#lobby ul.roster li').length`) === 3, 'the roster has three rows');
  await click(ada, '[data-act=target][data-v="3"]');
  await click(ada, '[data-act=bots][data-v="2"]');
  await sleep(600);
  await click(ada, '[data-act=fill][data-v="5"]');
  await sleep(900);
  check(await waitFor(async () => (await Promise.all(pages.map((p) => p.eval('__bay.state().settings.target + "," + __bay.state().members.length')))).every((s) => s === '3,5'), 3000), 'the host\'s settings reach everyone (first to 3, five boats)');
  check(await bea.eval(`[...document.querySelectorAll('#lobby [data-act=bots],#lobby [data-act=target],#lobby [data-act=fill],#lobby [data-act=mode],#lobby [data-act=arena],#lobby [data-act=mod]')].every((b) => b.disabled)`), 'a guest sees every setting greyed out');
  await bea.shot(`${SHOTS}/e2e-lobby.png`);
  check(await ada.eval('__bay.session.isHost') === true && await bea.eval('__bay.session.isHost') === false, 'the first page in is the host');
  check(await bea.eval(`document.querySelector('#lobby [data-act=start]').disabled`), 'a guest sees Start greyed out');
  await click(ada, '[data-act=start]');
  check(await waitFor(async () => (await phaseOf(cy)) === 1, 3000), 'the host starts the match and everyone is in the countdown');
  await sleep(1500);
  await cy.shot(`${SHOTS}/e2e-countdown.png`);
  check(await waitFor(async () => (await phaseOf(ada)) === 2, 4000), 'play begins after the countdown');
  for (const p of pages) await p.eval(AUTO);
  await sleep(5000);
  await bea.shot(`${SHOTS}/e2e-play.png`);
  let seenRounds = 0;
  let lastRd = 0;
  const deadline = Date.now() + 170000;
  while (Date.now() < deadline) {
    const ph = await phaseOf(cy);
    const rd = await cy.eval('__bay.state().rd');
    if (rd !== lastRd) { lastRd = rd; seenRounds++; console.log(`round ${rd}`); }
    if (ph === 2) await ada.eval('__bay.warp(2)');
    if (ph === 4) break;
    await sleep(700);
  }
  check(await phaseOf(cy) === 4, `the match ends with results (after ${seenRounds} rounds)`);
  await sleep(800);
  for (const p of pages) await p.eval('window.__ap && clearInterval(window.__ap); __bay.force(null)');
  check(await visible(bea, 'results'), 'the results panel shows');
  await bea.shot(`${SHOTS}/e2e-results.png`);
  const winners = await Promise.all(pages.map((p) => p.eval('__bay.state().win')));
  check(new Set(winners).size === 1 && winners[0] >= 0, `all pages agree on the winner ${winners}`);
  const champ = await ada.eval('(() => { const s = __bay.state(); return s.members.find((m) => m.slot === s.win).wins; })()');
  check(champ === 3, 'the champion has exactly three round wins');
  check(await bea.eval(`document.querySelectorAll('#results tbody tr').length`) === 5, 'the table lists all five boats');
  await click(ada, '#againBtn');
  check(await waitFor(async () => (await Promise.all(pages.map(phaseOf))).every((x) => x === 1), 3000), 'play again starts a new countdown for everyone');
  check(await ada.eval('__bay.state().members.every((m) => m.wins === 0)'), 'the scores start again from zero');
  await sleep(500);
  await cy.shot(`${SHOTS}/e2e-again.png`);
  const mine = await ada.eval('JSON.stringify(__bay.prefs.stats)');
  check(JSON.parse(mine).matches === 1, `lifetime stats counted the match ${mine}`);
  const stats = JSON.parse(await r.admin('stats'));
  check(stats.rateKicks === 0 && stats.sizeKicks === 0, `the relay kicked nobody for rate or size (${stats.rateKicks}, ${stats.sizeKicks})`);
  check(stats.maxFrameIn < 4096 && stats.maxFrameOut < 4096 + 128, `the biggest frames stayed inside the limit (${stats.maxFrameIn} in, ${stats.maxFrameOut} out)`);
  check(stats.peakIn <= 45, `no page sent more than 45 frames in a second (${stats.peakIn})`);
  check(stats.peakOut <= 60, `no page was sent more than 60 frames in a second (${stats.peakOut})`);
  for (const p of pages) check(errorsOf(p).length === 0, `${p.name} console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
