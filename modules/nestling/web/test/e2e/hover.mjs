// Hover previews on the hand, the face-up cards and the board: they must follow the pointer and never stick or cover their card.
import { SHOTS, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8821), max: 5 });
const ev = (p, code) => p.eval(`(() => { const n = window.__nestling; const g = n.session.table.g; ${code} })()`);
const cards = (p) => p.eval("[...document.querySelectorAll('.hover-card')].map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })");
const rectOf = (p, sel, i = 0) => p.eval(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${i}]; if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })()`);
const overlap = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
const inside = (a, w, h) => a[0] >= 0 && a[1] >= 0 && a[0] + a[2] <= w && a[1] + a[3] <= h;
try {
  const a = await r.open('hover', 'u1', 'Ada');
  await sleep(1200);
  await a.eval('window.__nestling.enter()');
  const b = await r.open('hover', 'u2', 'Ben', { width: 390, height: 844, mobile: true });
  await sleep(1200);
  await b.eval('window.__nestling.enter()');
  await until(async () => (await screen(b)) === 'lobby');
  await a.clickSel('[data-go=start]');
  await until(async () => (await view(a))?.phase === 'setup');
  await until(async () => a.eval("!!document.querySelector('[data-keep=\"0\"]')"), 10000);
  await a.clickSel('[data-keep="0"]');
  await b.tapSel('[data-keep="0"]');
  await until(async () => (await view(a))?.phase === 'turn' && (await view(b))?.phase === 'turn');
  await ev(a, `const s0 = g.seats[0]; s0.hand = ['long-tailed-tit','robin','blackbird','wren'].map(n.idx); s0.board[0].push({ c: n.idx('long-tailed-tit'), eggs: 0 }); s0.board[1].push({ c: n.idx('wren'), eggs: 0 }); n.session.publish(true);`);
  await sleep(500);
  const rerender = () => a.eval('window.__nestling.play.update()');
  for (const [name, sel, at] of [['hand', '.tray .hcard', 1], ['display', '.display .hcard[data-disp]', 1], ['board', '.brow .tile', 0]]) {
    const c = await a.centerSoon(sel, at);
    await a.move(c[0], c[1]);
    await until(async () => (await cards(a)).length === 1, 3000);
    const box = (await cards(a))[0];
    const of = await rectOf(a, sel, at);
    check(!overlap(box, of), `${name}: the preview does not cover its card`);
    check(inside(box, 1280, 800), `${name}: the preview stays on screen`);
    await a.shot(`${SHOTS}/hover-${name}-desk.png`);
    await rerender();
    await sleep(100);
    await a.move(c[0] + 1, c[1] + 1);
    await sleep(700);
    check((await cards(a)).length === 1, `${name}: the preview is back after the table redrew under the pointer`);
    await a.move(5, 5);
    await sleep(200);
    check((await cards(a)).length === 0, `${name}: the preview goes when the pointer leaves`);
    // Redraw while the preview is still waiting to appear.
    await a.move(c[0], c[1]);
    await sleep(150);
    await rerender();
    await sleep(900);
    const got = await cards(a);
    const now = await rectOf(a, sel, at);
    check(got.length === 0 || (got.length === 1 && !overlap(got[0], now) && got[0][0] > 0 && got[0][1] > 0), `${name}: no stray preview when the card was redrawn before it showed`);
    await a.move(5, 5);
    await sleep(200);
    check((await cards(a)).length === 0, `${name}: nothing stuck after leaving`);
  }
  // A click must not bring the big card up over what the click opened.
  await ev(a, `const s0 = g.seats[0]; s0.food = {seed:3,berry:1,grub:3,fish:0}; n.session.publish(true);`);
  await ev(a, 'g.active = 0; g.pend.seat = 0; g.v += 1; n.session.publish(true);');
  await until(async () => a.eval("!!document.querySelector('[data-act=welcome]')"), 5000);
  await a.clickSel('[data-act=welcome]');
  await sleep(200);
  const rc = await a.centerSoon('.tray [data-bird=robin]');
  await a.move(rc[0], rc[1]);
  await until(async () => (await cards(a)).length === 1, 3000);
  await a.click(rc[0], rc[1]);
  await sleep(150);
  await a.move(rc[0] + 1, rc[1]);
  await sleep(900);
  check((await cards(a)).length === 0, 'after a click the card does not pop up again while the pointer rests');
  await a.shot(`${SHOTS}/hover-after-click.png`);
  await a.move(5, 5);
  await sleep(100);
  await a.key('Escape');
  await sleep(200);
  // Wheel over the face-up row: a preview must not stay behind for a card that moved away.
  const dc = await a.centerSoon('.display .hcard[data-disp]', 0);
  await a.move(dc[0], dc[1]);
  await until(async () => (await cards(a)).length === 1, 3000);
  await a.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: dc[0], y: dc[1], deltaX: 200, deltaY: 0 });
  await sleep(250);
  const stale = await a.eval("(() => { const c = document.querySelector('.hover-card'); if (!c) return false; const t = document.elementFromPoint(" + dc[0] + ", " + dc[1] + ")?.closest('[data-bird]'); return !t || String(window.__nestling.idx(t.dataset.bird)) !== c.querySelector('canvas').dataset.idx; })()");
  check(!stale, 'after the row scrolled, no preview is left for a card that moved away');
  await a.move(5, 5);
  await sleep(200);
  // A log that overflows scrolls itself at every redraw; that must not blink the preview.
  await a.eval("(() => { const p = window.__nestling.play; p.steps.lines = Array.from({ length: 60 }, (_, i) => ({ kind: 'act', seat: 0, text: `Ada did thing number ${i}` })); p.update(); })()");
  const lc = await a.centerSoon('.display .hcard[data-disp]', 0);
  await a.move(lc[0], lc[1]);
  await until(async () => (await cards(a)).length === 1, 3000);
  let blinks = 0;
  for (let i = 0; i < 8; i++) {
    await a.eval('window.__nestling.play.update()');
    await sleep(60);
    if ((await cards(a)).length !== 1) blinks++;
    await sleep(190);
  }
  check(blinks === 0, `the preview does not blink while the log redraws (${blinks} of 8 samples empty)`);
  await a.move(5, 5);
  await sleep(200);
  // Phone: a touch must never leave a preview, and a long press opens the card sheet only.
  const c = await b.centerSoon('.tray .hcard', 0);
  if (c) {
    await b.tap(c[0], c[1]);
    await sleep(700);
    check((await cards(b)).length === 0, 'phone: a tap shows no hover card');
    await b.shot(`${SHOTS}/hover-phone.png`);
  }
  const errs = errorsOf(a).concat(errorsOf(b));
  check(errs.length === 0, `no page errors ${JSON.stringify(errs.slice(0, 2))}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
