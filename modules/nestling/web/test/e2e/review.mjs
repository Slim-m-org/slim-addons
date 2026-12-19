// Setup keeps the hand in view, the recap fits beside the controls, and the feed, marks and focus behave.
import { SHOTS, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });
const has = (p, sel) => p.eval(`!!document.querySelector(${JSON.stringify(sel)})`);
const rect = (p, sel) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, r: b.right, b: b.bottom }; })()`);
const hit = (a, b) => a && b && a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
const sizes = [['desk', 1280, 720, false], ['phone', 390, 844, true], ['land', 844, 390, true]];
try {
  for (const [name, w, h, mobile] of sizes) {
    const p = await r.open(`rev-${name}`, 'u1', 'Ada', { width: w, height: h, mobile });
    await sleep(1000);
    await p.eval('window.__nestling.enter()');
    await until(async () => (await screen(p)) === 'lobby');
    await p.clickSel('[data-go=start]');
    await until(async () => has(p, '[data-keep="0"]'), 10000);
    await sleep(500);
    await p.shot(`${SHOTS}/goalpick-${name}.png`);
    const order = await p.eval("(() => { const t = document.querySelector('.tray'), g = document.querySelector('.guide'); return !!t && !!g && !!(t.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING); })()");
    check(order, `${name}: the note comes after the hand while goals are picked`);
    if (name !== 'land') {
      const t = await rect(p, '.tray');
      check(t.y >= 0 && t.b <= h + 1, `${name}: the hand is inside the window while goals are picked (${Math.round(t.y)}-${Math.round(t.b)})`);
    }
    await p.clickSel('[data-keep="0"]');
    await until(async () => { const v = await view(p); return v?.pend?.kind === 'act' && v.pend.seat === v.me; }, 15000);
    await sleep(400);
    // five 24-character names, one recap, and the controls stay clear of it
    await p.eval(`(() => { const n = window.__nestling; const v = JSON.parse(JSON.stringify(n.session.view)); const s0 = v.seats[0]; v.seats = [0, 1, 2, 3, 4].map((i) => ({ ...s0, name: 'Wwwwwwwwwwwwwwwwwwwwwww' + i })); v.round = 1; n.play.steps.motion = false; n.play.steps.enqueue([['g', 0, 5, 3, 1, 1, 0]], v); })()`);
    await until(async () => has(p, '.recap'), 5000);
    await sleep(200);
    await p.shot(`${SHOTS}/recap-${name}.png`);
    const rc = await rect(p, '.recap');
    check(rc.x >= 0 && rc.r <= w && rc.y >= 0 && rc.b <= h, `${name}: the recap is inside the window`);
    const free = ['.dock', '.side', '[data-act=forage]', '[data-act=nest]'];
    for (const sel of free) { const b = await rect(p, sel); if (b && b.r > b.x) check(!hit(rc, b), `${name}: the recap does not cover ${sel}`); }
    await p.key('Escape');
    await sleep(200);
    check(!(await has(p, '.recap')), `${name}: Escape closes the recap`);
    if (name === 'land') {
      const left = await p.eval("(() => { const n = window.__nestling; const v = n.session.view; v.pend = { seat: 1 - n.session.seat, kind: 'act', opts: [], pay: false, text: '', src: null }; n.play.update(); const d = document.querySelector('.dock'); d.scrollTop = 40; return d.scrollTop; })()");
      check(left === 40, `land: the dock can be scrolled while others play (${left})`);
      const kept = await p.eval("(() => { const n = window.__nestling; n.session.view.v += 1; n.play.update(); return document.querySelector('.dock').scrollTop; })()");
      check(kept === 40, `land: another player's move does not scroll the dock back (${kept})`);
    }
    check(errorsOf(p).length === 0, `${name}: console is clean`);
  }
  // phone: the feed, Look, focus, marks, new table
  const p = await r.open('rev-feed', 'u2', 'Bea', { width: 390, height: 844, mobile: true });
  await sleep(1000);
  await p.eval('window.__nestling.enter()');
  await until(async () => (await screen(p)) === 'lobby');
  await p.tapSel('[data-go=start]');
  await until(async () => has(p, '[data-keep="0"]'), 10000);
  await p.tapSel('[data-keep="0"]');
  await until(async () => { const v = await view(p); return v?.pend?.kind === 'act' && v.pend.seat === v.me; }, 15000);
  const run = (code) => p.eval(`(() => { const n = window.__nestling; const s = n.session; const v = s.view; const me = s.seat; const o = 1 - me; ${code} })()`);
  await run("n.play.steps.motion = false; n.play.steps.lines.push({ kind: 'act', seat: o, text: 'Bot foraged', ver: v.v }); n.play.update();");
  await run("n.play.mode = { k: 'none', picks: [], card: -1, hab: -1, pay: [] }; v.pend = { seat: o, kind: 'act', opts: [], pay: false, text: '', src: null }; v.seats[me].turns = 3; n.play.update();");
  check(await has(p, '.recent .ui-btn'), 'the feed has a Look button for the other player');
  check(await has(p, '.hcard.ok, .hcard.no'), 'marks show while waiting');
  await p.eval("document.querySelector('.recent .ui-btn').focus()");
  await run("n.play.steps.enqueue([['d', o, 1]], v);");
  await sleep(300);
  check(await p.eval("!!document.activeElement?.closest('.recent')"), 'Look keeps focus when a line is added');
  await run("v.seats[me].turns = 0; n.play.update();");
  check(!(await has(p, '.hcard.ok, .hcard.no')), 'no marks once my turns in the round are spent');
  await run("v.seats[me].turns = 3; v.pend = { seat: me, kind: 'card', opts: [], pay: false, text: 'Discard one.', src: null }; n.play.update();");
  check(!(await has(p, '.hcard.ok, .hcard.no')), 'no marks while a choice of mine is open');
  await run("v.pend = { seat: o, kind: 'act', opts: [], pay: false, text: '', src: null }; v.tid = 'another-table'; n.play.update();");
  check(!(await has(p, '.recent')) || !/foraged/.test(await p.eval("document.querySelector('.recent')?.textContent ?? ''")), 'a new table starts with an empty feed');
  check(errorsOf(p).length === 0, 'feed page console is clean');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
