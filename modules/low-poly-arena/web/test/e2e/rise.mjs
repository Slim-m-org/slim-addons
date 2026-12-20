// Contact sheets of a foe clawing out of the ground: eight frames from buried to out, side and front, in the real town. Looks only; it asserts a clean console.
// SCENES picks scenes by name (comma list), SHOTS is the output folder, PREFIX names the files.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9561) });
const PREFIX = process.env.PREFIX ?? 'gait';
const only = (process.env.SCENES ?? 'rise-0,rise-2').split(',');
let failed = 0;
try {
  const page = await r.open('square', 'u1', 'Ada', { width: 640, height: 480 });
  await sleep(2500);
  await page.eval("__arena.session().setOption('mode', 2)");
  for (let i = 0; i < 120 && !(await page.eval('!!__arena.session().host?.ext?.survival && __arena.session().world.id === 4')); i++) await sleep(250);
  await page.eval('__arena.start()');
  await page.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => page.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  await sv('sv.breakMs = 600000; sv.step = () => {}; sv.doors = 127; sv.applyWorld(); sv.foes = []; return 0;');
  await sleep(1500);
  await page.eval("(() => { const st = document.createElement('style'); st.textContent = '.sv .banner, .sv .wave, .sv .goal, .sv .count, .hud { display: none !important }'; document.head.append(st); })()");
  // The rigs are fed one made-up foe whose clock only moves when told to, so that every frame is an exact point in the cycle.
  await page.eval(`(() => {
    const rigs = __arena.renderer().survival.rigs;
    const orig = rigs.update.bind(rigs);
    window.__foe = { id: 3, kind: 0, x: 4.9, y: 0, z: 8, yaw: 0, state: 3, hp: 1, phase: 0, speed: 0, dying: 0, cast: 0, age: 0 };
    window.__adv = 0;
    window.__rigs = rigs;
    const fx = __arena.renderer().survival.rise;
    const fxOrig = fx.update.bind(fx);
    fx.update = (views, dt) => fxOrig(window.__on ? [window.__foe] : [], dt);
    rigs.update = (views, dt) => { const d = window.__adv; window.__adv = 0; orig(window.__on ? [window.__foe] : [], d); };
  })()`);
  const advance = async (dt, n = 1) => {
    for (let i = 0; i < n; i++) {
      await page.eval(`window.__adv = ${dt}; window.__foe.age += ${dt}; if (window.__foe.state === 6) window.__foe.dying += ${dt}; 0`);
      for (let k = 0; k < 100 && (await page.eval('window.__adv')) !== 0; k++) await sleep(25);
    }
  };
  const view = { side: { x: 7.6, y: 1.0, z: 8, yaw: Math.PI / 2, pitch: 0.02 }, front: { x: 4.9, y: 1.0, z: 13.2, yaw: 0, pitch: 0.02 } };
  for (const name of only) {
    const kind = Number(name.split('-')[1]);
    for (const [vn, cam] of Object.entries(view)) {
      await page.eval(`(() => { const f = window.__foe; f.kind = ${kind}; f.state = 13; f.rise = 0; f.speed = 0; f.age = 0; f.yaw = ${vn === 'side' ? 0 : Math.PI}; f.id = 30 + ${kind}; window.__on = true; __arena.camera(${JSON.stringify(cam)}); })()`);
      await advance(1 / 30, 12);
      for (let i = 0; i < 8; i++) {
        await page.eval(`window.__foe.rise = ${(i / 7).toFixed(3)}; 0`);
        await advance(0.25);
        await sleep(350);
        await page.shot(`${SHOTS}/${PREFIX}-${name}-${vn}-${i}.png`);
      }
      await page.eval('window.__foe.state = 3; window.__foe.rise = 1; 0');
      await advance(1.2);
      await page.eval('window.__on = false; 0');
      await advance(1.2);
    }
  }
  const errs = errorsOf(page);
  if (errs.length) { failed++; console.log('FAIL console', errs.slice(0, 5)); }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
