// The drawer's tool starts as the pen every turn, and the guess feed follows new lines unless the reader scrolled up.
import { errorsOf, rig, SHOTS, sleep, state, until } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 8816) });
let failed = false;
const fail = (m) => { failed = true; console.log('FAIL', m); };
try {
  const a = await r.open('reset', 'u1', 'Ada', { width: 1100, height: 700 });
  const b = await r.open('reset', 'u2', 'Bo', { width: 1100, height: 700 });
  for (const p of [a, b]) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of [a, b]) await p.eval('window.__inkwell.enter()');
  await sleep(300);
  await a.eval('window.__inkwell.session.setSettings({ drawSec: 120 })');
  await a.eval('window.__inkwell.actions.start()');
  await until(async () => (await state(a))?.phase === 'choose');
  const who = async (p) => (await state(p)).drawer === (await state(p)).me;
  const drawer = (await who(a)) ? a : b;
  const guest = drawer === a ? b : a;
  const turn = async () => (await state(drawer)).turn;
  const t1 = await turn();
  await sleep(500);
  const labels = await drawer.eval('[...document.querySelectorAll(".choice small")].map((e) => e.textContent)');
  console.log('choices', labels.join(' | '));
  if (labels.join() !== 'easy, 120s,medium, 150s,hard, 180s') fail(`choice labels are ${labels.join()}`);
  await drawer.shot(`${SHOTS}/turnreset-choose.png`);
  await drawer.eval('window.__inkwell.actions.pick(2)');
  await until(async () => (await state(drawer))?.phase === 'draw');
  await sleep(500);
  for (const p of [a, b]) {
    const left = await p.eval('window.__inkwell.session.left()');
    console.log(p.name, 'clock after picking hard', Math.round(left / 1000), 's');
    if (left < 170000 || left > 180500) fail(`${p.name} clock is ${left}ms, wanted about 180000`);
  }
  const tool = () => drawer.eval('window.__inkwell.play.brush.tool + "|" + window.__inkwell.play.brush.solid');
  const click = (p, sel) => p.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);
  await click(drawer, '[aria-label="Fill an enclosed area"]');
  await click(drawer, '[aria-label="Eraser, rubs out pen lines, removes shapes whole, and gives the ink back"]');
  console.log('tool before turn end:', await tool());
  // chat: fill the feed past its height, then check it follows
  for (let i = 0; i < 40; i++) await guest.eval(`window.__inkwell.session.guess("nope ${i}")`), await sleep(1100);
  const feed = (p) => p.eval('(() => { const f = document.querySelector(".feed"); return [f.scrollTop, f.scrollHeight, f.clientHeight, f.children.length]; })()');
  const [st, sh, ch, n] = await feed(guest);
  console.log('guest feed', st, sh, ch, n, 'gap', sh - st - ch);
  if (sh - st - ch > 40) fail(`guest feed not at bottom: gap ${sh - st - ch}`);
  const [dt, dh, dc, dn] = await feed(drawer);
  console.log('drawer feed', dt, dh, dc, dn, 'gap', dh - dt - dc);
  if (dh - dt - dc > 40) fail(`drawer feed not at bottom: gap ${dh - dt - dc}`);
  await guest.shot(`${SHOTS}/turnreset-feed.png`);
  if ((await tool()) !== 'eraser|false') fail(`tool changed mid-turn to ${await tool()}`);
  // small upward wheel steps (a touchpad) must leave the reader where they scrolled to
  const fr = await guest.eval('(() => { const r = document.querySelector(".feed").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()');
  for (let i = 0; i < 12; i++) {
    await guest.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: fr[0], y: fr[1], deltaX: 0, deltaY: -10 });
    await sleep(60);
  }
  await sleep(300);
  const [wt, wh, wc] = await feed(guest);
  console.log('guest feed after 12 small wheel steps up, gap', wh - wt - wc);
  if (wh - wt - wc <= 40) fail(`small wheel steps up were snapped back: gap ${wh - wt - wc}`);
  await guest.eval('document.querySelector(".feed").scrollTop = 1e6');
  await sleep(200);
  // lines that arrive while the chat is hidden (a drawer on a short phone) must still be followed once it shows
  await drawer.eval('document.querySelector(".chat").style.display = "none"');
  for (let i = 0; i < 25; i++) await guest.eval(`window.__inkwell.session.guess("hidden ${i}")`), await sleep(1100);
  await drawer.eval('document.querySelector(".chat").style.display = ""');
  await sleep(500);
  const [ht, hh, hc] = await feed(drawer);
  console.log('drawer feed after hidden lines', ht, hh, hc, 'gap', hh - ht - hc);
  if (hh - ht - hc > 40) fail(`drawer feed not at bottom after being hidden: gap ${hh - ht - hc}`);
  // a reader who scrolled up keeps their place
  await guest.eval('document.querySelector(".feed").scrollTop = 0');
  await sleep(200);
  await drawer.eval('window.__inkwell.session.guess("while reading")');
  await sleep(1200);
  const [rt] = await feed(guest);
  if (rt > 5) fail(`reader was pulled from scrollTop 0 to ${rt}`);
  await guest.eval('document.querySelector(".feed").scrollTop = 1e6');
  // end the turn by letting the guest solve it
  const word = await drawer.eval('window.__inkwell.session.myWord');
  await guest.eval(`window.__inkwell.session.guess(${JSON.stringify(word)})`);
  await until(async () => (await state(drawer))?.phase === 'reveal', 15000);
  await until(async () => (await state(drawer))?.phase === 'choose' && (await turn()) !== t1, 20000);
  const nextDrawer = (await who(a)) ? a : b;
  console.log('next drawer is', nextDrawer === drawer ? 'same player' : 'other player');
  await nextDrawer.eval('window.__inkwell.actions.pick(0)');
  await sleep(500);
  for (const p of [a, b]) {
    const left = await p.eval('window.__inkwell.session.left()');
    if (left < 110000 || left > 120500) fail(`${p.name} easy clock is ${left}ms, wanted about 120000`);
  }
  await until(async () => (await state(nextDrawer))?.phase === 'draw');
  await sleep(300);
  for (const p of [a, b]) console.log(p.name, 'tool at new turn:', await p.eval('window.__inkwell.play.brush.tool + "|" + window.__inkwell.play.brush.solid'), 'selected button:', await p.eval('[...document.querySelectorAll(".tools .tl.on")].map(b=>b.getAttribute("aria-label")).join()'));
  for (const p of [a, b]) {
    const got = await p.eval('window.__inkwell.play.brush.tool + "|" + window.__inkwell.play.brush.solid');
    if (got !== 'pen|false') fail(`${p.name}'s tool at the new turn is ${got}, not pen|false`);
  }
  const errs = [...errorsOf(a), ...errorsOf(b)];
  if (errs.length) fail(`console errors ${JSON.stringify(errs)}`);
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'ok');
process.exit(failed ? 1 : 0);
