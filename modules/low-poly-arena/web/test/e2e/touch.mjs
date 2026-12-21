// A phone page played with emulated touch: it taps Play with no pointer lock, moves, looks, fires and hits, jumps, reloads, strikes, opens the menu and returns.
// MODE=shots only plays and takes the pictures; SIZE=844x390 or 390x844; THEME=dark or light.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, frames, rig, seated, sleep, spawned, waitFor } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const [W, H] = (process.env.SIZE ?? '844x390').split('x').map(Number);
const THEME = process.env.THEME ?? 'dark';
const FULL = (process.env.MODE ?? 'full') === 'full';
const TAG = `touch-${W}x${H}-${THEME}${process.env.COARSE === '1' ? '-phone' : ''}`;
const r = await rig({ port: Number(process.env.PORT ?? 9494), size: `${W},${H}` });
let failed = 0;
const check = (ok, what, extra = '') => {
  console.log(ok ? 'PASS' : 'FAIL', what, extra);
  if (!ok) failed = 1;
};
const until = async (fn, ms = 15000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const v = await fn();
    if (v) return v;
    await sleep(50);
  }
  return false;
};
const fingers = (p) => {
  const pts = new Map();
  const send = (type) => p.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, [x, y]]) => ({ x, y, id })) });
  return {
    down: (id, x, y) => (pts.set(id, [x, y]), send('touchStart')),
    move: (id, x, y) => (pts.set(id, [x, y]), send('touchMove')),
    up: (id) => (pts.delete(id), send('touchEnd')),
    cancel: () => (pts.clear(), send('touchCancel')),
  };
};
const center = async (p, sel) => p.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; })()`);
try {
  const a = await r.open('touch', 'ua', 'Ada', { width: 1280, height: 720 });
  const b = await r.open('touch', 'ub', 'Bea', { width: W, height: H, theme: THEME });
  await Promise.all([seated(a), seated(b)]);
  await a.eval('(() => { __arena.setQuality(1); __arena.start(); })()');
  await b.eval('__arena.setQuality(1)');
  await a.eval("__arena.session().setOption('bots', 0)");
  // A laptop with a touch screen has a fine main pointer; COARSE=1 plays a phone, where the pad is there from the start.
  const COARSE = process.env.COARSE === '1';
  await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: COARSE ? 'coarse' : 'fine' }] });
  await frames(b, 8);
  const touch = fingers(b);
  const cls = () => b.eval("document.documentElement.classList.contains('touch')");
  // Chrome's touch emulation also turns the main pointer coarse, so a laptop is told apart by what it does next.
  if (COARSE) check(await until(cls, 4000), 'a phone shows the pad from the start', await b.eval("matchMedia('(pointer: coarse)').matches + ' ' + document.documentElement.className"));
  else {
    await frames(b, 40);
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 50, y: 50 });
    check(await until(async () => !(await cls()), 3000), 'moving the mouse leaves the pad away');
  }
  await b.shot(`${SHOTS}/${TAG}-menu.png`);
  if (!FULL) {
    await b.eval("document.querySelector('#controlsBtn').click()");
    await frames(b, 10);
    await b.shot(`${SHOTS}/${TAG}-controls.png`);
    await b.eval("document.querySelector('#controlsBtn').click()");
    await frames(b, 5);
  }
  await b.eval("document.querySelector('#play').scrollIntoView({ block: 'center' })");
  const [px, py] = await center(b, '#play');
  await touch.down(1, px, py);
  await touch.up(1);
  check(await until(() => cls(), 4000), 'a real touch shows the pad');
  check(await until(() => b.eval("document.querySelector('#overlay').classList.contains('hidden')"), 6000), 'tapping Play starts without a pointer lock');
  check(await b.eval('document.pointerLockElement === null'), 'no lock was needed');
  await frames(b, 20);
  await b.shot(`${SHOTS}/${TAG}-play.png`);
  if (!FULL) {
    await touch.down(2, ...(await center(b, '#touchmenu')));
    await touch.up(2);
    await waitFor(b, "!document.querySelector('#overlay').classList.contains('hidden')", 5000, 50);
    await frames(b, 8);
    await b.shot(`${SHOTS}/${TAG}-paused.png`);
    check(errorsOf(b).length === 0, 'console clean', JSON.stringify(errorsOf(b)).slice(0, 400));
  } else {
    await Promise.all([spawned(a), spawned(b)]);
    const hostIsA = await a.eval('__arena.session().isHost');
    const HOST = hostIsA ? a : b;
    const slots = { a: await a.eval('__arena.session().mySlot'), b: await b.eval('__arena.session().mySlot') };
    // Each page has been told where the other stands, and so has the host.
    const placed = async (name, x, z) => {
      const own = name === 'a' ? a : b;
      const other = name === 'a' ? b : a;
      await waitFor(own, `Math.hypot(__arena.session().me.body.x - ${x}, __arena.session().me.body.z - ${z}) < 1`, 10000, 50);
      await waitFor(HOST, `(() => { const e = [...__arena.session().host.ents.values()].find((q) => q.slot === ${slots[name]}); return Math.hypot(e.body.x - ${x}, e.body.z - ${z}) < 1; })()`, 10000, 50);
      await waitFor(other, `(() => { const v = __arena.session().views().find((q) => q.slot === ${slots[name]}); return v && Math.hypot(v.x - ${x}, v.z - ${z}) < 1; })()`, 10000, 50);
      // The host rewinds a target by up to half a second and keeps 0.6 s of where it was, so a shot at a teleported player waits those out.
      return waitFor(HOST, `__arena.session().host.t - window.__tp >= 1100`, 10000, 50);
    };
    const where = async (name, x, y, z, yaw) => {
      await HOST.eval(`(() => { const e = [...__arena.session().host.ents.values()].find((x) => x.slot === ${slots[name]}); window.__tp = __arena.session().host.t; e.body.x = ${x}; e.body.y = ${y}; e.body.z = ${z}; e.yaw = ${yaw}; e.hp = 100; e.protectUntil = 0; e.rc = (e.rc + 1) & 255; })()`);
      await (name === 'a' ? a : b).eval('(() => { __arena.session().me.alive = true; })()');
    };
    const hpOf = (slot) => HOST.eval(`[...__arena.session().host.ents.values()].find((x) => x.slot === ${slot}).hp`);
    const me = (expr) => b.eval(`(() => { const m = __arena.session().me; return ${expr}; })()`);

    // Move: the left thumb pushes forward.
    await where('a', 27.5, 0, 0, 0);
    await where('b', 27.5, 0, 20, 0);
    await placed('a', 27.5, 0);
    await placed('b', 27.5, 20);
    const z0 = await me('m.body.z');
    await touch.down(10, 120, H - 120);
    await touch.move(10, 120, H - 120 - 50);
    check(await until(async () => Math.abs((await me('m.body.z')) - z0) > 0.5, 20000), 'the left thumb moves the player', `z ${z0} -> ${await me('m.body.z')}`);
    await b.shot(`${SHOTS}/${TAG}-move.png`);
    await touch.up(10);

    // Look: the right thumb turns the view toward the target.
    await where('b', 27.5, 0, 6, 0);
    await where('a', 27.5, 0, 4.4, 0);
    await placed('a', 27.5, 4.4);
    await placed('b', 27.5, 6);
    await me('(m.yaw = 0.4, m.pitch = 0, null)');
    const aim = async () => b.eval('(() => { const s = __arena.session(); const m = s.me; const v = s.views().find((x) => x.slot !== s.mySlot); return v ? Math.atan2(-(v.x - m.body.x), -(v.z - m.body.z)) - m.yaw : 0; })()');
    const yaw0 = await me('m.yaw');
    let x = Math.round(W * 0.7);
    await touch.down(11, x, Math.round(H * 0.4));
    for (let i = 0; i < 6 && Math.abs(await aim()) > 0.04; i++) {
      const err = await aim();
      x += Math.round(-err / 0.00288);
      await touch.move(11, x, Math.round(H * 0.4));
      await frames(b, 10);
    }
    await touch.up(11);
    const yaw1 = await me('m.yaw');
    check(Math.abs(yaw1 - yaw0) > 0.1 && Math.abs(await aim()) < 0.12, 'the right thumb turns the view onto the target', `yaw ${yaw0.toFixed(2)} -> ${yaw1.toFixed(2)}`);
    await me('(m.pitch = Math.atan2(1.2 - 1.62, 1.6), null)');

    // Fire: the button hits, and dragging from it still turns the view.
    const hp0 = await hpOf(slots.a);
    const [fx, fy] = await center(b, '[data-btn=fire]');
    await touch.down(12, fx, fy);
    await frames(b, 6);
    await touch.move(12, fx + 6, fy);
    await frames(b, 3);
    await touch.up(12);
    check(await until(async () => (await hpOf(slots.a)) < hp0, 15000), 'fire hits the other player', `${hp0} -> ${await hpOf(slots.a)}`);
    await b.shot(`${SHOTS}/${TAG}-fire.png`);

    // Jump.
    await where('a', 27.5, 0, 0, 0);
    const [jx, jy] = await center(b, '[data-btn=jump]');
    await touch.down(13, jx, jy);
    const top = (await waitFor(b, '(() => { const y = __arena.session().me.body.y; return y > 0.3 ? y : 0; })()', 8000, 20)) || 0;
    await touch.up(13);
    check(top > 0.3, 'jump lifts the player', `peak ${top.toFixed(2)}`);

    // Reload after a shot, then a quick strike.
    await waitFor(b, '__arena.session().me.body.onGround', 8000, 50);
    await where('b', 27.5, 0, 6, 0);
    await where('a', 27.5, 0, 4.4, 0);
    await placed('a', 27.5, 4.4);
    await placed('b', 27.5, 6);
    await touch.down(14, fx, fy);
    await frames(b, 3);
    await touch.up(14);
    await frames(b, 10);
    const [rx, ry] = await center(b, '[data-btn=reload]');
    await touch.down(15, rx, ry);
    await touch.up(15);
    check(await until(() => me('m.reloading'), 8000), 'reload starts');
    await until(async () => !(await me('m.reloading')), 15000);
    await where('a', 27.5, 0, 4.4, 0);
    await placed('a', 27.5, 4.4);
    const hpm = await hpOf(slots.a);
    const [mx, my] = await center(b, '[data-btn=melee]');
    await touch.down(16, mx, my);
    await touch.up(16);
    check(await until(async () => (await hpOf(slots.a)) < hpm, 15000), 'melee strikes', `${hpm} -> ${await hpOf(slots.a)}`);

    // The menu: a held stick is let go when it opens, and play resumes without a stuck input.
    await touch.down(20, 120, H - 120);
    await touch.move(20, 120, H - 120 - 50);
    await frames(b, 10);
    await touch.down(21, ...(await center(b, '#touchmenu')));
    await frames(b, 4);
    await touch.up(21);
    check(await until(() => b.eval("!document.querySelector('#overlay').classList.contains('hidden')"), 5000), 'the Menu button opens the menu');
    check(await b.eval("document.querySelector('#touch').classList.contains('hidden')"), 'the pad hides behind the menu');
    await touch.up(20);
    await frames(b, 40);
    check(await b.eval("!document.querySelector('#overlay').classList.contains('hidden')"), 'lifting a slow tap does not press the menu behind it');
    await b.shot(`${SHOTS}/${TAG}-paused.png`);
    await b.eval("document.querySelector('#play').scrollIntoView({ block: 'center' })");
    await touch.down(22, ...(await center(b, '#play')));
    await touch.up(22);
    check(await until(() => b.eval("document.querySelector('#overlay').classList.contains('hidden')"), 5000), 'Play returns to the match');
    const zs = await me('m.body.z');
    await frames(b, 90);
    check(Math.abs((await me('m.body.z')) - zs) < 0.3, 'nothing stays held after the menu', `z ${zs} -> ${await me('m.body.z')}`);

    // A thumb that rests on Swap changes the gun once.
    await b.eval("(() => { const w = __arena.session().me; window.__guns = []; let last = null; const t = setInterval(() => { const g = document.querySelector('#ammo').textContent.replace(/[0-9/ ]+/g, ''); if (g !== last) { window.__guns.push(g); last = g; } }, 20); setTimeout(() => clearInterval(t), 4000); return 0; })()");
    await frames(b, 10);
    await touch.down(25, ...(await center(b, '[data-btn=swap]')));
    // How long the thumb rests, and that no second change follows, are the real-time things under test here.
    await sleep(900);
    await touch.up(25);
    await sleep(2800);
    const guns = await b.eval('window.__guns');
    check(guns.length === 2, 'a resting thumb on Swap changes the gun once', JSON.stringify(guns));

    // Cancel lets go of everything.
    await touch.down(30, 120, H - 120);
    await touch.move(30, 120, H - 120 - 50);
    await frames(b, 10);
    await touch.cancel();
    const zc = await me('m.body.z');
    await frames(b, 90);
    check(Math.abs((await me('m.body.z')) - zc) < 0.5, 'a cancelled touch lets go', `z ${zc} -> ${await me('m.body.z')}`);

    // The mouse takes the pad away again, as on a laptop with a touch screen.
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 300, y: 200 });
    check(await until(async () => !(await cls()), 3000), 'the mouse hides the pad again');
    check(await until(() => b.eval("!document.querySelector('#overlay').classList.contains('hidden')"), 3000), 'and pauses, so the next click can lock the mouse');
    await b.shot(`${SHOTS}/${TAG}-mouse.png`);
    await b.click(...(await center(b, '#play')));
    check(await until(() => b.eval("document.querySelector('#overlay').classList.contains('hidden')"), 5000), 'a click carries on with the mouse');
    for (const p of [a, b]) check(errorsOf(p).length === 0, `console clean on ${p.name}`, JSON.stringify(errorsOf(p)).slice(0, 600));
  }
} finally { await r.close(); }
process.exit(failed);
