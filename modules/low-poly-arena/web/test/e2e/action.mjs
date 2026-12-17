// The gun and the body in motion: aiming, firing, running, sliding, reloading, and how another player looks doing it.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

const dir = `${SHOTS}/${process.env.OUT ?? 'action'}`;
mkdirSync(dir, { recursive: true });
const extra = ['--autoplay-policy=no-user-gesture-required', ...(process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [])];
const r = await rig({ extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const a = await r.open('act', 'u1', 'Ada', { width: 1600, height: 900 });
  const b = await r.open('act', 'u2', 'Bea', { width: 480, height: 270 });
  await sleep(2500);
  await b.eval('__arena.setQuality(0)');
  await a.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  for (const p of [a, b]) await p.eval("__arena.audio().start(); __arena.start()");
  for (const map of [0, 1]) {
    await a.eval(`__arena.session().setOption('map', ${map}); __arena.session().setOption('bots', 0)`);
    await sleep(4000);
    const at = (p, x, z, yaw) => p.eval(`(() => { const s = __arena.session(); const t = s.world.terrain; Object.assign(s.me.body, { x: ${x}, z: ${z}, y: t ? t.height(${x}, ${z}) : 0, vx: 0, vz: 0 }); s.me.yaw = ${yaw}; s.me.pitch = 0; })()`);
    const pose = async (name, input, wait = 500) => {
      await a.eval(`__arena.setInput(${JSON.stringify(input)})`);
      await sleep(wait);
      await a.shot(`${dir}/${map}-${name}.png`);
      await a.eval('__arena.setInput(null)');
    };
    await pose('hip', {}, 300);
    await pose('aim', { aim: true }, 600);
    await sleep(500);
    await pose('fire', { fire: true }, 330);
    await sleep(1500);
    await pose('run', { fwd: 1, sprint: true }, 500);
    await pose('reload', { reload: true }, 700);
    await sleep(2500);
    await pose('second', { weapon: 1 }, 900);
    // The other player runs, slides and crouches past the camera.
    const spot = map ? [20, 60] : [12, 4];
    await b.eval("window.__go = (i) => __arena.setInput(i)");
    for (const [name, input, wait, lead] of [['seen-run', { fwd: 1, sprint: true }, 450, null], ['seen-slide', { fwd: 1, sprint: true, crouch: true }, 260, { fwd: 1, sprint: true }], ['seen-crouch', { crouch: true }, 500, null], ['seen-jump', { fwd: 1, jump: true }, 260, null]]) {
      await at(b, spot[0], spot[1], 0);
      await sleep(250);
      if (lead) { await b.eval(`__go(${JSON.stringify(lead)})`); await sleep(500); }
      await b.eval(`__go(${JSON.stringify(input)})`);
      await sleep(wait);
      await a.eval(`(() => { const v = __arena.session().views()[0]; const k = v.yaw + 2.1; __arena.camera({ x: v.x - Math.sin(k) * 2.6, y: v.y + 1.2, z: v.z - Math.cos(k) * 2.6, yaw: k + Math.PI, pitch: -0.12 }); })()`);
      await sleep(60);
      await a.shot(`${dir}/${map}-${name}.png`);
      await b.eval('__go(null)');
      await a.eval('__arena.camera(null)');
    }
  }
  check(await a.eval("__arena.audio().ctx?.state") === 'running', 'sound runs');
  console.log('waves ready', await a.eval('__arena.audio().waves.size'), 'voices', await a.eval('__arena.audio().voices'));
  for (const p of [a, b]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `${p.name} console is clean ${errs.length ? JSON.stringify(errs).slice(0, 1200) : ''}`);
  }
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
