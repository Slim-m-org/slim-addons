// Every drawing tool driven by real touch events on a phone, checked on a second player's page.
import { errorsOf, rig, SHOTS, sleep, state, until } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 8814) });
let failed = false;
const fail = (m) => { failed = true; console.log('FAIL', m); };
try {
  const phone = { width: 390, height: 844, mobile: true };
  const a = await r.open('tools', 'u1', 'Ada', phone);
  const b = await r.open('tools', 'u2', 'Bo', { width: 1100, height: 700 });
  for (const p of [a, b]) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of [a, b]) await p.eval('window.__inkwell.enter()');
  await sleep(300);
  await a.eval('window.__inkwell.actions.start()');
  await until(async () => (await state(a))?.phase === 'choose');
  const st = await state(a);
  const drawer = st.drawer === (await state(a)).me ? a : b;
  const guest = drawer === a ? b : a;
  await drawer.eval('window.__inkwell.actions.pick(0)');
  await until(async () => (await state(drawer))?.phase === 'draw');
  await sleep(300);
  const rect = (p, sel) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
  const touch = async (pts) => {
    await drawer.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
    for (const [x, y] of pts.slice(1)) {
      await drawer.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      await sleep(16);
    }
    await drawer.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(120);
  };
  let repeats = 0;
  const tapOnce = async (sel) => {
    await drawer.eval(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({ block: 'nearest', inline: 'center' })`);
    const [x, y, w, h] = await rect(drawer, sel);
    await touch([[x + w / 2, y + h / 2]]);
  };
  // A tap Chrome does not turn into a click is tapped once more, and counted, so a dead button still fails.
  const tap = async (sel, done) => {
    await tapOnce(sel);
    if (!done || (await until(done, 1500, 50).then(() => true, () => false))) return;
    repeats++;
    await tapOnce(sel);
    if (!(await until(done, 1500, 50).then(() => true, () => false))) fail(`a tap on ${sel} was not taken`);
  };
  const isOn = (sel) => () => drawer.eval(`document.querySelector(${JSON.stringify(sel)}).classList.contains('on')`);
  const pick = (sel) => tap(sel, isOn(sel));
  const [bx, by, bw, bh] = await rect(drawer, '.paper');
  const at = (fx, fy) => [bx + bw * fx, by + bh * fy];
  const count = (p) => p.eval('window.__inkwell.session.board.items.length');
  const kinds = (p) => p.eval('window.__inkwell.session.board.items.map((i) => i.kind).join(",")');
  const matches = (n, k) => async () => (await count(guest)) === n && (await count(drawer)) === n && (k === undefined || (await kinds(guest)) === k);
  const expect = async (label, n, k) => {
    await until(matches(n, k), 3000, 50).catch(() => undefined);
    const gc = await count(guest);
    const dc = await count(drawer);
    const gk = await kinds(guest);
    console.log(label, 'drawer', dc, 'guest', gc, gk);
    if (gc !== n || dc !== n) fail(`${label}: wanted ${n} items, drawer ${dc}, guest ${gc}`);
    if (k !== undefined && gk !== k) fail(`${label}: wanted kinds ${k}, guest ${gk}`);
  };
  await pick('[aria-label="Colour 5"]');
  const wave = [];
  for (let i = 0; i <= 20; i++) wave.push(at(0.1 + (0.3 * i) / 20, 0.2 + 0.1 * Math.sin(i / 2)));
  await touch(wave);
  await expect('pen', 1, '0');
  await pick('[aria-label="Rectangle"]');
  await pick('[aria-label="Colour 12"]');
  await touch([at(0.5, 0.15), at(0.7, 0.3), at(0.9, 0.5)]);
  await expect('rect', 2, '0,2');
  await pick('[aria-label="Ellipse"]');
  await pick('[aria-label="Solid shapes"]');
  await pick('[aria-label="Colour 7"]');
  await touch([at(0.15, 0.55), at(0.3, 0.7), at(0.45, 0.85)]);
  await expect('solid ellipse', 3, '0,2,6');
  await pick('[aria-label="Line"]');
  await pick('[aria-label="Colour 1"]');
  await touch([at(0.05, 0.9), at(0.4, 0.95), at(0.95, 0.92)]);
  await expect('line', 4, '0,2,6,1');
  await pick('[aria-label="Fill an enclosed area"]');
  await pick('[aria-label="Colour 8"]');
  await touch([at(0.52, 0.2)]);
  await expect('fill', 5, '0,2,6,1,4');
  await drawer.shot(`${SHOTS}/t1-phone-drawn.png`);
  await guest.shot(`${SHOTS}/t1-desktop-guest.png`);
  await pick('[aria-label="Eraser, rubs out pen lines, removes shapes whole, and gives the ink back"]');
  const before = await drawer.eval('window.__inkwell.session.board.inkFraction');
  await touch([at(0.2, 0.2), at(0.25, 0.21)]);
  await expect('erase', 6);
  const after = await drawer.eval('window.__inkwell.session.board.inkFraction');
  if (!(after > before)) fail(`erasing did not return ink: ${before} -> ${after}`);
  await tap('[aria-label="Undo (Ctrl+Z)"]', matches(5));
  await expect('undo the erase', 5);
  await tap('[aria-label="Redo (Ctrl+Shift+Z)"]', matches(6));
  await expect('redo the erase', 6);
  await tap('[aria-label="Clear the sheet"]', () => drawer.eval('document.querySelector(\'[aria-label="Clear the sheet"]\').textContent === "Clear?"'));
  await expect('first clear tap only asks', 6);
  await tap('[aria-label="Clear the sheet"]', matches(0));
  await expect('second clear tap clears', 0);
  await tap('[aria-label="Undo (Ctrl+Z)"]', matches(6));
  await expect('undo the clear', 6);
  const press = async (key, mods = 0) => {
    await drawer.send('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key.length === 1 ? key : undefined, modifiers: mods, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) });
    await drawer.send('Input.dispatchKeyEvent', { type: 'keyUp', key, modifiers: mods, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) });
    await sleep(150);
  };
  const tool = () => drawer.eval('window.__inkwell.play.brush.tool');
  await press('e');
  if ((await tool()) !== 'eraser') fail(`key e gave ${await tool()}`);
  await press('o');
  if ((await tool()) !== 'ellipse') fail(`key o gave ${await tool()}`);
  await press('z', 2);
  await expect('Ctrl+Z undoes the erase', 5);
  await press('z', 10);
  await expect('Ctrl+Shift+Z redoes', 6);
  await tap('[aria-label="Your own colour"]');
  await sleep(200);
  await drawer.shot(`${SHOTS}/t2-phone-picker.png`);
  console.log('repeated taps', repeats);
  for (const p of [a, b]) for (const e of errorsOf(p)) fail(`${p.name}: ${e.text}`);
} catch (e) {
  fail(e.stack ?? String(e));
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
