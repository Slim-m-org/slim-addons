// The drawing shortcuts in a real page: they work for the drawer, and stay out of the way of typing, dialogs and guessers.
import { errorsOf, rig, SHOTS, sleep, state, until } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 9446) });
let failed = false;
const check = (ok, m) => { if (!ok) { failed = true; console.log('FAIL', m); } else console.log('ok  ', m); };
const VK = { e: 69, l: 76, z: 90, Escape: 27, Enter: 13 };
const press = async (p, key, mods = 0) => {
  const base = { key, code: key.length === 1 ? `Key${key.toUpperCase()}` : key, windowsVirtualKeyCode: VK[key] ?? key.toUpperCase().charCodeAt(0), modifiers: mods };
  await p.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: key.length === 1 && !mods ? key : undefined });
  await p.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
};
try {
  const a = await r.open('keys', 'u1', 'Ada');
  const b = await r.open('keys', 'u2', 'Bo');
  for (const p of [a, b]) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of [a, b]) await p.eval('window.__inkwell.enter()');
  await sleep(500);
  await a.eval('window.__inkwell.actions.start()');
  await until(async () => (await state(a))?.phase === 'choose');
  const st = await state(a);
  const drawer = (await state(a)).me === st.drawer ? a : b;
  const guesser = drawer === a ? b : a;
  await drawer.eval('window.__inkwell.actions.pick(0)');
  await until(async () => (await state(drawer))?.phase === 'draw');
  await sleep(500);
  const tool = (p) => p.eval('window.__inkwell.play.toolbar.brush.tool');
  const items = (p) => p.eval('window.__inkwell.session.board.items.length');
  const [bx, by, bw, bh] = await drawer.eval('(() => { const r = document.querySelector(".paper").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()');
  const stroke = (y) => drawer.drag([0, 1, 2, 3, 4, 5, 6].map((i) => [bx + bw * (0.2 + i * 0.1), by + bh * y]));

  await press(drawer, 'e');
  check((await tool(drawer)) === 'eraser', 'E picks the eraser for the drawer');
  await press(drawer, 'l');
  check((await tool(drawer)) === 'line', 'L picks the line');
  await press(guesser, 'e');
  check((await tool(guesser)) === 'pen', 'a guesser pressing E changes nothing');

  await drawer.eval('window.__inkwell.play.toolbar.setTool("pen")');
  await stroke(0.3);
  await sleep(300);
  check((await items(drawer)) === 1 && (await items(guesser)) === 1, 'a stroke reaches both pages');
  await press(drawer, 'z', 2);
  await sleep(300);
  check((await items(drawer)) === 0 && (await items(guesser)) === 0, 'Ctrl+Z undoes it on both pages');

  await stroke(0.5);
  await sleep(300);
  await drawer.eval('document.querySelector(".compose input").focus()');
  await press(drawer, 'e');
  await press(drawer, 'z', 2);
  await sleep(300);
  check((await tool(drawer)) === 'pen' && (await items(drawer)) === 1, 'typing in the chat box keeps E and Ctrl+Z to itself');
  await drawer.eval('document.activeElement.blur()');

  await drawer.eval('window.__inkwell.actions.how()');
  await sleep(300);
  await drawer.shot(`${SHOTS}/k-how-open.png`);
  await press(drawer, 'e');
  await press(drawer, 'z', 2);
  await sleep(300);
  check((await tool(drawer)) === 'pen' && (await items(drawer)) === 1, 'with the help open, E and Ctrl+Z do nothing');
  await press(drawer, 'Escape');
  await sleep(300);
  check(!(await drawer.eval('document.querySelector(".ui-overlay.on") !== null')), 'Escape closes the help');
  await press(drawer, 'e');
  check((await tool(drawer)) === 'eraser', 'E works again after the help closes');

  await drawer.eval('window.__inkwell.actions.settings()');
  await sleep(300);
  await press(drawer, 'l');
  check((await tool(drawer)) === 'eraser', 'with settings open, L does nothing');
  await press(drawer, 'Escape');
  await sleep(300);
  await press(drawer, 'l');
  check((await tool(drawer)) === 'line', 'L works after settings close');

  await press(guesser, 'Enter');
  check(await guesser.eval('document.activeElement === document.querySelector(".compose input")'), 'Enter focuses the guess box for a guesser');
  for (const p of [a, b]) for (const e of errorsOf(p)) { failed = true; console.log('FAIL', p.name, e.text); }
} catch (e) {
  failed = true;
  console.log('FAIL', e.stack ?? e);
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
