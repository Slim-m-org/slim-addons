// Contact sheets of the skinned foes: eight frames across each gait, side and front, in the real town. Looks only; it asserts a clean console.
// SCENES picks scenes by name (comma list), SHOTS is the output folder, PREFIX names the files.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9561) });
const PREFIX = process.env.PREFIX ?? 'gait';
const ST = { walk: 0, tear: 1, chase: 3, windup: 4, strike: 5, dying: 6, cast: 7, stagger: 8, charge: 9, climb: 2, scale: 10, stun: 12, rise: 13 };
// name, kind, state, speed in metres per second, seconds the frames span
const SCENES = {
  'walk-slow': [0, 'walk', 1.2, 1.4],
  'walk-1': [0, 'walk', 1.8, 1.4],
  'walk-2': [0, 'chase', 2.6, 1.0],
  'run-1': [0, 'chase', 3.2, 0.8],
  'run-2': [0, 'chase', 4.2, 0.7],
  'skitter-run': [1, 'chase', 4.0, 0.9],
  'brute-walk': [2, 'walk', 1.6, 1.6],
  'caster-walk': [3, 'walk', 1.6, 1.4],
  'wailer-walk': [5, 'walk', 1.6, 1.4],
  'blister-walk': [6, 'walk', 1.6, 1.4],
  'crawler-crawl': [7, 'chase', 3.0, 1.2],
  'charge': [2, 'charge', 4.0, 0.8],
  'climb': [0, 'climb', 0, 1.6],
  'tear': [0, 'tear', 0, 1.6],
  'strike': [0, 'strike', 0, 0.9],
  'dying': [0, 'dying', 0, 1.0],
  'rise': [0, 'rise', 0, 3.2],
};
const only = (process.env.SCENES ?? Object.keys(SCENES).join(',')).split(',');
let failed = 0;
try {
  const page = await r.open('square', 'u1', 'Ada', { width: 640, height: 480 });
  await page.eval('navigator.getGamepads = () => []');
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
    const earth = __arena.renderer().survival.rise;
    const heave = earth.update.bind(earth);
    earth.update = () => heave(window.__on ? [window.__foe] : [], window.__adv);
    rigs.update = (views, dt) => { const d = window.__adv; window.__adv = 0; orig(window.__on ? [window.__foe] : [], d); };
  })()`);
  const advance = async (dt, n = 1) => {
    for (let i = 0; i < n; i++) {
      await page.eval(`window.__adv = ${dt}; window.__foe.age += ${dt}; if (window.__foe.state === 6) window.__foe.dying += ${dt}; if (window.__foe.state === 13) window.__foe.rise = Math.min(1, window.__foe.age / 3.4); 0`);
      for (let k = 0; k < 100 && (await page.eval('window.__adv')) !== 0; k++) await sleep(25);
    }
  };
  const view = { side: { x: 7.6, y: 1.0, z: 8, yaw: Math.PI / 2, pitch: 0.02 }, front: { x: 4.9, y: 1.0, z: 13.2, yaw: 0, pitch: 0.02 } };
  for (const name of only) {
    const [kind, state, speed, span] = SCENES[name];
    for (const [vn, cam] of Object.entries(view)) {
      await page.eval(`(() => { const f = window.__foe; f.kind = ${kind}; f.state = ${ST[state]}; f.speed = ${speed}; f.age = 0; f.dying = 0; f.yaw = ${vn === 'side' ? 0 : Math.PI}; f.id = 3 + ${kind}; window.__on = true; __arena.camera(${JSON.stringify(cam)}); })()`);
      await advance(1 / 30, state === 'rise' ? 8 : 36);
      for (let i = 0; i < 8; i++) {
        await advance(span / 8);
        await sleep(350);
        await page.shot(`${SHOTS}/${PREFIX}-${name}-${vn}-${i}.png`);
      }
    }
  }
  const errs = errorsOf(page);
  if (errs.length) { failed++; console.log('FAIL console', errs.slice(0, 5)); }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
