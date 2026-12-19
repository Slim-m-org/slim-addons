// Someone who is out can reach Practice and the watch arrows with Tab, and step through players without losing their place.
import { errorsOf, rig, sleep } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 9440) });
try {
  const a = await r.open('watchkeys', 'u1', 'Ada');
  const key = async (code, keyCode, text) => {
    await a.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: text ?? code, windowsVirtualKeyCode: keyCode, ...(text ? { text } : {}) });
    await a.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: text ?? code, windowsVirtualKeyCode: keyCode });
    await sleep(80);
  };
  const focused = () => a.eval("document.activeElement.dataset?.act ?? ''");
  const watched = () => a.eval("document.querySelector('#watch .who b').textContent");
  await sleep(1500);
  await a.eval("document.querySelector('[data-act=play]').click()");
  await sleep(500);
  await a.eval("__sf.session.command({ c: 'set', mode: 0, bots: 3, botLevel: 0, rounds: 3 }); __sf.session.command({ c: 'start' })");
  for (let i = 0; i < 100 && (await a.eval('__sf.state().ph')) !== 2; i++) await sleep(150);
  await a.eval('document.activeElement.blur(); __sf.session.local.engine.alive = false');
  await sleep(1200);
  const target = await a.eval('__sf.prefs.prefs.target');
  const seen = [];
  for (let i = 0; i < 10 && (await focused()) !== 'wnext'; i++) { await key('Tab', 9); seen.push(await focused()); }
  check(seen.includes('practice') && seen.includes('wprev') && seen.at(-1) === 'wnext', `Tab reaches Practice and both arrows (${seen})`);
  check((await a.eval('__sf.prefs.prefs.target')) === target, 'and leaves the saved target alone');
  const names = [await watched()];
  for (let i = 0; i < 2; i++) { await key('Space', 32, ' '); await sleep(200); names.push(await watched()); }
  check(names[0] !== names[1] && names[1] !== names[2], `Space steps from player to player (${names})`);
  check((await focused()) === 'wnext', 'and the arrow keeps the focus');
  const [x, y] = await a.eval("(() => { const q = document.querySelector('[data-act=wnext]').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()");
  for (const type of ['mousePressed', 'mouseReleased']) await a.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  await sleep(200);
  check((await focused()) === '', 'a mouse click gives the keys back to the game');
  check(errorsOf(a).length === 0, 'console is clean');
} finally { await r.close(); }
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed ? 1 : 0);
