// The drawer's screen at the size in W, H (MOBILE=1 for a phone), with a picture on the sheet, in dark and light.
import { errorsOf, rig, SHOTS, sleep, state, until } from './lib.mjs';

const W = Number(process.env.W ?? 1280);
const H = Number(process.env.H ?? 800);
const mobile = process.env.MOBILE === '1';
const tag = process.env.TAG ?? `${W}x${H}`;
const r = await rig({ port: Number(process.env.PORT ?? 8814) });
let failed = false;
try {
  const a = await r.open('l2', 'u1', 'Ada', { width: W, height: H, mobile });
  const b = await r.open('l2', 'u2', 'Bo', { width: 390, height: 844, mobile: true });
  for (const p of [a, b]) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of [a, b]) await p.eval('window.__inkwell.enter()');
  await sleep(300);
  await a.shot(`${SHOTS}/${tag}-lobby.png`);
  await a.eval('window.__inkwell.actions.start()');
  await until(async () => (await state(a))?.phase === 'choose');
  await sleep(300);
  await a.shot(`${SHOTS}/${tag}-choose.png`);
  await a.eval('window.__inkwell.actions.pick(0)');
  await until(async () => (await state(a))?.phase === 'draw');
  await sleep(300);
  const [bx, by, bw, bh] = await a.eval('(() => { const r = document.querySelector(".paper").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()');
  const pt = (fx, fy) => ({ x: bx + bw * fx, y: by + bh * fy });
  const stroke = async (pts) => {
    if (mobile) {
      await a.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
      for (const p of pts.slice(1)) await a.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
      await a.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await a.drag(pts.map((p) => [p.x, p.y]));
    await sleep(200);
  };
  const click = async (sel) => {
    const [x, y] = await a.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (mobile) await stroke([{ x, y }]); else await a.click(x, y);
    await sleep(150);
  };
  await click('[aria-label="Colour 5"]');
  await stroke(Array.from({ length: 24 }, (_, i) => pt(0.1 + i * 0.012, 0.25 + 0.12 * Math.sin(i / 3))));
  await click('[aria-label="Ellipse"]');
  await click('[aria-label="Colour 11"]');
  await stroke([pt(0.5, 0.2), pt(0.65, 0.4), pt(0.85, 0.7)]);
  await click('[aria-label="Fill an enclosed area"]');
  await click('[aria-label="Colour 7"]');
  await stroke([pt(0.7, 0.45)]);
  await sleep(400);
  await a.shot(`${SHOTS}/${tag}-draw.png`);
  await b.shot(`${SHOTS}/${tag}-guest-phone.png`);
  await a.eval('document.documentElement.classList.add("light"); document.body.classList.add("light")');
  await sleep(300);
  await a.shot(`${SHOTS}/${tag}-draw-light.png`);
  for (const p of [a, b]) for (const e of errorsOf(p)) { failed = true; console.log('FAIL', e.text); }
} catch (e) {
  failed = true;
  console.log('FAIL', e.stack ?? e);
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
