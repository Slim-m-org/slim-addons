// Three players, one full short match, and a screenshot of every screen.
import { errorsOf, rig, say, SHOTS, sleep, state, until } from './lib.mjs';

const r = await rig();
let failed = false;
const fail = (m) => { failed = true; console.log('FAIL', m); };
try {
  const names = ['Ada', 'Bo', 'Cy'];
  const pages = [];
  for (let i = 0; i < 3; i++) pages.push(await r.open('room1', `u${i + 1}`, names[i]));
  for (const p of pages) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  await sleep(600);
  await pages[0].shot(`${SHOTS}/01-start.png`);
  for (const p of pages) await p.eval('window.__inkwell.enter()');
  await sleep(400);
  await pages[0].shot(`${SHOTS}/02-lobby.png`);
  const host = pages.find((p, i) => i === 0);
  await host.eval('window.__inkwell.session.setSettings({ rounds: 1, drawSec: 45 })');
  await host.eval('window.__inkwell.actions.start()');
  await until(async () => (await state(host))?.phase === 'choose');
  await sleep(400);
  for (let t = 0; t < 3; t++) {
    const st = await state(host);
    const drawerPage = pages.find((p) => p.user && true && false) ?? null;
    const drawerIdx = await (async () => { for (const p of pages) { const s = await state(p); if (s.me === st.drawer) return pages.indexOf(p); } return -1; })();
    const d = pages[drawerIdx];
    await d.shot(`${SHOTS}/03-choose-drawer.png`);
    await pages[(drawerIdx + 1) % 3].shot(`${SHOTS}/03-choose-guesser.png`);
    await d.eval('window.__inkwell.actions.pick(0)');
    await until(async () => (await state(d))?.phase === 'draw');
    await sleep(300);
    const word = await d.eval('window.__inkwell.session.myWord');
    const box = await d.eval('(() => { const r = document.querySelector(".paper").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()');
    const [bx, by, bw, bh] = box;
    const pts = [];
    for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; pts.push([bx + bw * (0.5 + 0.25 * Math.cos(a)), by + bh * (0.5 + 0.3 * Math.sin(a))]); }
    await d.drag(pts);
    await sleep(500);
    await say(pages[(drawerIdx + 1) % 3], 'nonsense');
    await sleep(300);
    if (t === 0) { await d.shot(`${SHOTS}/04-draw-drawer.png`); await pages[(drawerIdx + 1) % 3].shot(`${SHOTS}/04-draw-guesser.png`); }
    const strokes = await pages[(drawerIdx + 1) % 3].eval('window.__inkwell.session.board.items.length');
    if (strokes < 1) fail(`guesser saw ${strokes} strokes`);
    for (let k = 1; k <= 2; k++) await say(pages[(drawerIdx + k) % 3], word);
    await until(async () => (await state(host))?.phase === 'reveal', 8000);
    await sleep(300);
    if (t === 0) await pages[(drawerIdx + 1) % 3].shot(`${SHOTS}/05-reveal.png`);
    await until(async () => { const s = await state(host); return s?.phase === 'choose' || s?.phase === 'results'; }, 12000);
  }
  await until(async () => (await state(host))?.phase === 'results', 10000);
  await sleep(500);
  await pages[0].shot(`${SHOTS}/06-results.png`);
  console.log('scores', JSON.stringify((await state(host)).scores));
  const shots = await pages[1].eval('document.querySelectorAll(".gallery .shot").length');
  if (shots < 3) fail(`gallery has ${shots} drawings, wanted 3`);
  await pages[1].shot(`${SHOTS}/07-results-guest.png`);
  const at = (p, sel) => p.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const [gx, gy] = await at(pages[0], '.results .ui-btn--primary');
  await pages[0].click(gx, gy);
  await until(async () => (await state(host))?.phase === 'lobby', 4000).catch(() => fail('host Play again did nothing'));
  for (const p of pages) for (const e of errorsOf(p)) fail(`${p.name}: ${e.text}`);
} catch (e) {
  fail(e.stack ?? String(e));
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
