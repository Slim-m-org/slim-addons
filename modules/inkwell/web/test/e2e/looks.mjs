// Screens at phone and desktop sizes, with touch drawing on the phone.
import { errorsOf, rig, say, SHOTS, sleep, state, until } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 9445) });
let failed = false;
try {
  const phone = { width: 390, height: 844, mobile: true };
  const a = await r.open('looks', 'u1', 'Ada', phone);
  const b = await r.open('looks', 'u2', 'Bo', phone);
  const c = await r.open('looks', 'u3', 'Cy', { width: 1100, height: 700 });
  for (const p of [a, b, c]) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  await sleep(500);
  await a.shot(`${SHOTS}/m1-start.png`);
  for (const p of [a, b, c]) await p.eval('window.__inkwell.enter()');
  await sleep(400);
  await a.shot(`${SHOTS}/m2-lobby.png`);
  await a.eval('window.__inkwell.actions.start()');
  await until(async () => (await state(a))?.phase === 'choose');
  const st = await state(a);
  const pages = [a, b, c];
  let drawer;
  for (const p of pages) if ((await state(p)).me === st.drawer) drawer = p;
  const guesser = pages.find((p) => p !== drawer && p !== c) ?? b;
  await sleep(300);
  await drawer.shot(`${SHOTS}/m3-choose.png`);
  await drawer.eval('window.__inkwell.actions.pick(0)');
  await until(async () => (await state(drawer))?.phase === 'draw');
  await sleep(300);
  const box = await drawer.eval('(() => { const r = document.querySelector(".paper").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()');
  const [bx, by, bw, bh] = box;
  const touch = async (pts) => {
    await drawer.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
    for (const [x, y] of pts.slice(1)) await drawer.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await drawer.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const wave = [];
  for (let i = 0; i <= 30; i++) wave.push([bx + (bw * i) / 30, by + bh * (0.5 + 0.25 * Math.sin(i / 3))]);
  await touch(wave);
  await sleep(400);
  const seen = await guesser.eval('window.__inkwell.session.board.strokes.length');
  if (seen < 1) { failed = true; console.log('FAIL touch stroke not seen', seen); }
  await say(guesser, 'a wrong guess');
  await sleep(300);
  await drawer.shot(`${SHOTS}/m4-draw-drawer.png`);
  await guesser.shot(`${SHOTS}/m4-draw-guesser.png`);
  await c.shot(`${SHOTS}/d4-draw-wide.png`);
  for (const p of [a, b, c]) for (const e of errorsOf(p)) { failed = true; console.log('FAIL', p.name, e.text); }
} catch (e) {
  failed = true;
  console.log('FAIL', e.stack ?? e);
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
