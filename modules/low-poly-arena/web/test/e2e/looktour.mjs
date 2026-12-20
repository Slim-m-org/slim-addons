// One run, many pictures: the kinds, a horde at 5, 15 and 25 m, a death in four frames, a foe at a window, the wall buys, the props, and the game as played. Looks only.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const SET = process.env.SET ?? 'tour';
const only = (process.env.ONLY ?? 'lineup,horde,death,window,buys,props,real').split(',');
const r = await rig({ port: Number(process.env.PORT ?? 9401) });
try {
  const page = await r.open('square', 'u1', 'Ada', { width: 1280, height: 720 });
  await sleep(2500);
  await page.eval("__arena.session().setOption('mode', 2)");
  await sleep(3500);
  await page.eval('__arena.start()');
  await page.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => page.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  const cam = (c) => page.eval(`__arena.camera(${JSON.stringify(c)})`);
  const shot = async (name, wait = 1300) => { await sleep(wait); await page.shot(`${SHOTS}/${SET}-${name}.png`); };
  if (only.includes('real')) {
    // The game as played: no camera override, no frozen foes, walking forward from the spawn.
    await sleep(2500);
    await shot('real-0', 500);
    await page.eval('__arena.setInput({ fwd: 1, side: 0, fire: false })');
    for (let i = 1; i <= 3; i++) await shot(`real-${i}`, 2500);
    await page.eval('__arena.setInput(null)');
  }
  await sv('sv.breakMs = 600000; sv.step = () => {}; sv.doors = 127; sv.applyWorld(); return 0;');
  await sleep(1000);
  await page.eval("(() => { const st = document.createElement('style'); st.textContent = '.sv .banner, .sv .wave, .sv .goal, .sv .count { display: none !important }'; document.head.append(st); })()");
  const put = (list, state = 3) => sv(`sv.foes = []; for (const [k, x, z, yaw] of ${JSON.stringify(list)}) { const f = sv.spawnFoe(k, 0, [x, z], true); if (!f) continue; f.hp = f.max = 1e9; f.body.x = x; f.body.z = z; f.body.y = 0; f.yaw = yaw; f.state = ${state}; f.speed = 0; } return sv.foes.length;`);
  if (only.includes('lineup')) {
    await put([0, 1, 2, 3, 4, 5, 6, 7].map((k, i) => [k, -6.5 + i * 0.95, 4 - (i % 2) * 1.8, Math.PI]));
    await cam({ x: -4.5, y: 1.7, z: 15, yaw: 0, pitch: -0.02 }); await shot('lineup-front');
    await cam({ x: -4, y: 1.5, z: 9, yaw: 0, pitch: -0.05 }); await shot('lineup-close');
    await cam({ x: -3, y: 4.5, z: 11, yaw: 0, pitch: -0.4 }); await shot('lineup-high');
    await put([[0, -4, 6, Math.PI], [0, -3.2, 6.3, Math.PI], [0, -2.4, 6, Math.PI]]);
    await cam({ x: -3.2, y: 1.6, z: 8.6, yaw: 0, pitch: 0 }); await shot('people-close');
  }
  if (only.includes('horde')) {
    for (const d of [5, 15, 25]) {
      const list = [];
      for (let i = 0; i < 6; i++) list.push([[0, 0, 2, 1, 0, 3][i], 4.9 + (i - 2.5) * 1.3, 17.5 - d - (i % 2) * 1.4, 0]);
      await put(list);
      await cam({ x: 4.9, y: 1.7, z: 17.5, yaw: 0, pitch: -0.02 }); await shot(`horde-${d}`);
    }
  }
  if (only.includes('death')) {
    await put([[0, 4.9, 12, 0]]);
    await cam({ x: 4.9, y: 1.6, z: 15, yaw: 0, pitch: -0.05 });
    await sleep(800);
    await sv('const f = sv.foes[0]; f.state = 6; return 1;');
    for (const [i, t] of [0.12, 0.3, 0.6, 1.3].entries()) { await sleep(i === 0 ? t * 1000 : (t - [0.12, 0.3, 0.6, 1.3][i - 1]) * 1000); await page.shot(`${SHOTS}/${SET}-death-${i}.png`); }
  }
  if (only.includes('window')) {
    await put([[0, -6, 25.7, 0], [0, -1.5, 26.5, 0]], 1);
    await cam({ x: -6, y: 1.6, z: 29, yaw: 0, pitch: -0.03 }); await shot('window-out');
    await cam({ x: -6, y: 1.6, z: 22, yaw: 3.14, pitch: -0.03 }); await shot('window-in');
  }
  if (only.includes('buys')) {
    const st = [[0, 18.45, 0, 4], [-6, -9.35, 3.14, 1], [-10.5, -10.15, 0, 5], [-22.5, 18.45, 0, 11], [30.35, 8.25, 1.57, 6]];
    await put([]);
    for (const [x, z, yaw, item] of st.slice(0, 8)) {
      const out = [-Math.sin(yaw), -Math.cos(yaw)];
      await cam({ x: x + out[0] * 2.8, y: 1.6, z: z + out[1] * 2.8, yaw: yaw + Math.PI, pitch: -0.05 });
      await shot(`buy-${item}`, 1100);
    }
  }
  if (only.includes('props')) {
    await cam({ x: 15, y: 1.7, z: 0, yaw: -1.57, pitch: -0.1 }); await shot('props-wreck');
    await cam({ x: 15, y: 1.7, z: -12, yaw: -2.2, pitch: -0.1 }); await shot('props-pharmacy');
    await cam({ x: -10, y: 1.7, z: -3, yaw: 1.2, pitch: -0.1 }); await shot('props-inn');
    await cam({ x: -0.6, y: 1.6, z: 0, yaw: -1.57, pitch: 0.05 }); await shot('props-rope');
    await cam({ x: 27, y: 1.6, z: -1.5, yaw: -1.57, pitch: 0.05 }); await shot('props-lantern');
    await cam({ x: -1, y: 3.4, z: -14.6, yaw: 0.25, pitch: -0.05 }); await shot('props-generator');
    await cam({ x: 0, y: 1.7, z: -1, yaw: 3.14, pitch: -0.05 }); await shot('props-clock');
  }
  console.log(JSON.stringify(errorsOf(page).slice(0, 5)));
} finally { await r.close(); }
