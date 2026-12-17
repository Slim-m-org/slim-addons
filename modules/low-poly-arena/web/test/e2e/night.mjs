// One page plays Long Night and shows what the night adds: the new foes, their warnings on the floor, gifts, the two special waves and the boss bar.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9440), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const [w, h] = (process.env.SIZE ?? '1600x900').split('x').map(Number);
  const a = await r.open('night', 'u1', 'Ada', { width: w, height: h });
  await sleep(3000);
  await a.eval("__arena.session().setOption('mode', 2)");
  await sleep(3500);
  await a.eval('__arena.start()');
  await a.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => a.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  const cam = async (c, name, wait = 900) => {
    await a.eval(`__arena.camera(${JSON.stringify(c)})`);
    await sleep(wait);
    await a.shot(`${SHOTS}/night-${name}.png`);
  };
  await sv('sv.breakMs = 600000;');
  await sleep(1000);
  // Freeze a foe in a state at a given age, so the picture shows its warning.
  const hold = (id, state, cast, age) => sv(`window.__hold = setInterval(() => { const f = sv.foes.find((q) => q.id === ${id}); if (f) { f.state = ${state}; f.cast = ${cast}; f.t = ${age}; f.cd = 9; } }, 10); return 0;`);
  const release = () => sv('clearInterval(window.__hold); sv.foes = []; return 0;');
  const spawn = (kind, x, z, yaw) => sv(`const f = sv.spawnFoe(${kind}, 0, [${x}, ${z}]); f.body.x = ${x}; f.body.z = ${z}; f.yaw = ${yaw}; f.speed = 0; f.state = 3; return f.id;`);

  await spawn(0, -1.5, -2, 0.6);
  await spawn(1, 0.2, -2.5, 0);
  await spawn(2, 2.6, -2, -0.4);
  await spawn(3, 5, -1.5, 0.3);
  await spawn(4, -4.5, 1.8, 0.5);
  await sleep(400);
  await sv('for (const f of sv.foes) { f.state = 3; f.cd = 99; } return 0;');
  await cam({ x: 0.5, y: 1.7, z: 3.0, yaw: 0, pitch: -0.05 }, 'foes');
  await release();

  const caster = await spawn(3, 0, 2.5, 0);
  await hold(caster, 7, 0, 0.95);
  await sv('const e = [...__arena.session().host.ents.values()][0]; e.body.x = -2; e.body.z = -3.5; return 0;');
  await cam({ x: -2.2, y: 1.7, z: -3.5, yaw: 3.14, pitch: -0.1 }, 'lane-front');
  await cam({ x: 3.5, y: 2.2, z: 3.0, yaw: 0.7, pitch: -0.25 }, 'lane-side');
  await release();

  const boss = await spawn(4, 0, -1, 0);
  await hold(boss, 7, 1, 1.15);
  await cam({ x: 0, y: 2.0, z: 3.3, yaw: 0, pitch: -0.2 }, 'slam');
  await release();
  const boss2 = await spawn(4, 0, -1, 0);
  await hold(boss2, 7, 2, 1.1);
  await cam({ x: 0, y: 2.0, z: 3.3, yaw: 0, pitch: -0.2 }, 'call');
  await release();

  await sv('sv.gifts.leave(0, -2, -1); sv.gifts.leave(1, 0, -0.5); sv.gifts.leave(2, 2, -1); sv.gifts.leave(3, 4, -2); return 0;');
  await cam({ x: 0, y: 1.7, z: 3.2, yaw: 0, pitch: -0.12 }, 'gifts', 1200);
  await sv('sv.gifts.reset(); sv.gifts.grant(0); sv.gifts.grant(2); return 0;');
  await sleep(300);
  await a.shot(`${SHOTS}/night-hud.png`);
  await sv('sv.gifts.reset(); return 0;');

  for (const [name, wave] of [['white', 2], ['black', 8], ['boss', 5]]) {
    await sv(`sv.foes = []; sv.queue = [1]; sv.wave = ${wave}; sv.phase = 0; sv.breakMs = 50; return 0;`);
    await sleep(1800);
    await sv('for (const f of sv.foes) { f.speed = 0; } return 0;');
    await cam({ x: 0.5, y: 1.7, z: 3.0, yaw: 0, pitch: -0.05 }, name, 700);
    await a.eval(`__arena.camera(${JSON.stringify({ x: 4, y: 24, z: 20, yaw: 0, pitch: -1.0 })})`);
    await sleep(700);
    await a.shot(`${SHOTS}/night-${name}-above.png`);
  }
  await cam({ x: 1, y: 1.6, z: 0, yaw: -1.07, pitch: -0.12 }, 'rack');
  await cam({ x: 8.0, y: 1.7, z: -1.6, yaw: -2.5, pitch: -0.2 }, 'forge');
  const errs = errorsOf(a);
  check(errs.length === 0, `console is clean ${errs.length ? JSON.stringify(errs).slice(0, 600) : ''}`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
