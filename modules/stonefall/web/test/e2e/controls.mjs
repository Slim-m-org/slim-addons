// Keyboard, touch buttons, touch gestures and every menu, driven as a person would, with real input events.
import { mkdirSync } from 'node:fs';
import { SHOTS, centerOf, errorsOf, rig, sleep, swipe, tapAt, tapSel } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
async function waitFor(fn, ms, step = 100) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(step); }
  return false;
}
const piece = (p) => p.eval('(() => { const c = __sf.session.local?.engine.cur; return c ? { x: c.x, y: c.y, rot: c.rot, kind: c.kind } : null; })()');
const key = (p, code, type = 'keyDown') => p.send('Input.dispatchKeyEvent', { type, code, key: code, windowsVirtualKeyCode: { ArrowLeft: 37, ArrowRight: 39, ArrowDown: 40, ArrowUp: 38, Space: 32, Escape: 27, KeyC: 67, KeyZ: 90 }[code] ?? 0 });
const tap = async (p, code) => { await key(p, code); await key(p, code, 'keyUp'); };

async function startSolo(p, mode = 0) {
  await p.eval(`__sf.session.command({ c: 'set', mode: ${mode}, bots: 1, botLevel: 0, rounds: 3 })`);
  await p.eval(`__sf.session.command({ c: 'start' })`);
  await waitFor(async () => (await p.eval('__sf.state()?.ph')) === 2, 8000);
}

const r = await rig({ port: Number(process.env.PORT ?? 8816) });
try {
  const a = await r.open('keys', 'u1', 'Ada');
  await sleep(1500);
  check(await a.eval('__sf.screen()') === 'start', 'it opens on the start screen');
  check(await a.eval(`!document.getElementById('start').classList.contains('hidden')`), 'the menu is on screen');
  await a.click(...Object.values(await centerOf(a, '[data-act=play]')).slice(0, 2));
  await sleep(500);
  check(await a.eval('__sf.screen()') === 'play' && await a.eval(`!document.getElementById('lobby').classList.contains('hidden')`), 'Play opens the lobby by mouse');
  check(await a.eval('__sf.audio.ready'), 'the sound system starts on Play');
  await startSolo(a);
  const p0 = await piece(a);
  await tap(a, 'ArrowLeft');
  await sleep(80);
  const p1 = await piece(a);
  check(p1.x === p0.x - 1, `Left moves the piece one cell (${p0.x} to ${p1.x})`);
  await key(a, 'ArrowRight');
  await sleep(700);
  await key(a, 'ArrowRight', 'keyUp');
  const p2 = await piece(a);
  check(p2.x > p1.x + 2, `holding Right repeats (${p1.x} to ${p2.x})`);
  await tap(a, 'ArrowUp');
  await sleep(60);
  const p3 = await piece(a);
  check(p3.rot === (p2.rot + 1) % 4, 'Up turns the piece right');
  await tap(a, 'KeyZ');
  await sleep(60);
  check((await piece(a)).rot === p2.rot, 'Z turns it back');
  const held = await a.eval('__sf.session.local.engine.cur.kind');
  await tap(a, 'KeyC');
  await sleep(60);
  check(await a.eval('__sf.session.local.engine.holdKind') === held, 'C holds the piece');
  const placed = await a.eval('__sf.session.local.engine.placed');
  await tap(a, 'Space');
  await sleep(100);
  check(await a.eval('__sf.session.local.engine.placed') === placed + 1, 'Space drops it at once');
  await a.shot(`${SHOTS}/e2e-keys.png`);

  // Settings by keyboard rebinding
  await key(a, 'Escape');
  await sleep(200);
  check(await a.eval(`!document.getElementById('settings').classList.contains('hidden')`), 'Escape opens settings');
  await a.eval(`document.querySelector('[data-act=rebind][data-a=left][data-v="0"]').click()`);
  await sleep(100);
  await key(a, 'KeyJ');
  await key(a, 'KeyJ', 'keyUp');
  await sleep(200);
  check(await a.eval(`__sf.prefs.prefs.keys.left[0]`) === 'KeyJ', 'a key can be rebound');
  await key(a, 'Escape');
  await sleep(200);
  const before = await piece(a);
  await key(a, 'KeyJ');
  await key(a, 'KeyJ', 'keyUp');
  await sleep(100);
  check((await piece(a)).x === before.x - 1, 'the new key moves the piece');
  await a.eval(`document.querySelector('#hud [data-act=menu]').click()`);
  await sleep(300);
  check(await a.eval('__sf.screen()') === 'play' && await a.eval(`!document.getElementById('confirm').classList.contains('hidden')`), 'Home in a running round asks first');
  await a.eval(`document.querySelector('#confirm [data-act=close]').click()`);
  await sleep(200);
  check(await a.eval('__sf.screen()') === 'play', 'Keep playing stays in the round');
  await a.eval(`document.querySelector('#hud [data-act=menu]').click()`);
  await a.eval(`document.querySelector('#confirm [data-act=gomenu]').click()`);
  await sleep(300);
  check(await a.eval('__sf.screen()') === 'start', 'Menu in the question goes back to the start screen');
  check(errorsOf(a).length === 0, `console is clean ${JSON.stringify(errorsOf(a)).slice(0, 200)}`);
  await a.close();

  // The same on a phone with touch only
  const b = await r.open('touch', 'u2', 'Bo', { width: 390, height: 844, touch: true });
  await sleep(1500);
  check(await b.eval(`document.body.classList.contains('touch')`), 'touch controls switch on for a touch screen');
  check(await tapSel(b, '[data-act=help]'), 'How to play can be tapped');
  await sleep(300);
  check(await b.eval(`!document.getElementById('help').classList.contains('hidden')`), 'a tap opens How to play');
  await tapSel(b, '#help [data-act=close]');
  await sleep(300);
  check(await b.eval(`document.getElementById('help').classList.contains('hidden')`), 'a tap closes it');
  await tapSel(b, '[data-act=settings]');
  await sleep(300);
  check(await b.eval(`!document.getElementById('settings').classList.contains('hidden')`), 'Settings opens by touch');
  await b.eval(`document.getElementById('settings').scrollTop = 0`);
  await tapSel(b, '#settings [data-act=close]');
  await sleep(200);
  check(await tapSel(b, '[data-act=board]'), 'Leaderboard can be tapped');
  await sleep(600);
  check(await b.eval(`!document.getElementById('board').classList.contains('hidden')`), 'it opens');
  await b.shot(`${SHOTS}/e2e-board.png`);
  await tapSel(b, '#board [data-act=close]');
  await sleep(200);
  await tapSel(b, '[data-act=play]');
  await sleep(500);
  check(await b.eval('__sf.screen()') === 'play', 'Play works by touch');
  await tapSel(b, '#lobby [data-act=mode][data-v="2"]');
  await sleep(300);
  check(await b.eval('__sf.state().settings.mode') === 2, 'a mode button works by touch');
  await tapSel(b, '#lobby [data-act=mode][data-v="0"]');
  await tapSel(b, '#lobby [data-act=start]');
  check(await waitFor(async () => (await b.eval('__sf.state()?.ph')) === 2, 9000), 'Start works by touch and a round begins');
  await sleep(300);
  check(await b.eval(`document.getElementById('pad').classList.contains('on')`), 'the touch buttons are showing');
  const q0 = await piece(b);
  await tapSel(b, '#pad [data-b=left]');
  await sleep(100);
  const q1 = await piece(b);
  check(q1.x === q0.x - 1, `the left button moves the piece (${q0.x} to ${q1.x})`);
  await tapSel(b, '#pad [data-b=right]', 90);
  await sleep(100);
  const q15 = await piece(b);
  check(q15.x === q1.x + 1, `a short tap on right moves one cell (${q1.x} to ${q15.x})`);
  await tapSel(b, '#pad [data-b=right]', 600);
  await sleep(100);
  const q2 = await piece(b);
  check(q2.x >= q15.x + 2, `holding the right button repeats (${q15.x} to ${q2.x})`);
  await tapSel(b, '#pad [data-b=cw]');
  await sleep(100);
  check((await piece(b)).rot === (q2.rot + 1) % 4, 'the rotate button turns the piece');
  await tapSel(b, '#pad [data-b=ccw]');
  await tapSel(b, '#pad [data-b=hold]');
  await sleep(100);
  check(await b.eval('__sf.session.local.engine.holdKind') >= 0, 'the hold button holds');
  const n0 = await b.eval('__sf.session.local.engine.placed');
  await tapSel(b, '#pad [data-b=hard]');
  await sleep(150);
  check(await b.eval('__sf.session.local.engine.placed') === n0 + 1, 'the hard drop button drops');
  // gestures on the board
  const lay = await b.eval('__sf.layout()');
  const bx = lay.board.x + lay.board.w / 2;
  const by = lay.board.y + lay.board.h / 2;
  const g0 = await piece(b);
  await swipe(b, [bx, by], [bx + lay.board.cell * 3.4, by], 160);
  await sleep(100);
  const g1 = await piece(b);
  check(g1.x >= g0.x + 3, `dragging sideways slides the piece (${g0.x} to ${g1.x})`);
  await tapAt(b, bx, by - 60);
  await sleep(100);
  check((await piece(b)).rot !== g1.rot, 'tapping the board turns the piece');
  const n1 = await b.eval('__sf.session.local.engine.placed');
  await swipe(b, [bx, by - 80], [bx, by + lay.board.cell * 6], 40, 3);
  await sleep(150);
  check(await b.eval('__sf.session.local.engine.placed') === n1 + 1, 'a quick flick down drops the piece');
  await b.shot(`${SHOTS}/e2e-touch.png`);
  const mini = lay.minis[0];
  await tapAt(b, mini.x + mini.w / 2, mini.y + mini.h / 2);
  await sleep(200);
  check(await b.eval('__sf.session.local.targetMode') === 4, 'tapping a small quarry chooses it as the target');
  check(errorsOf(b).length === 0, `console is clean ${JSON.stringify(errorsOf(b)).slice(0, 200)}`);
  await b.close();
} finally {
  await r.close();
}
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
