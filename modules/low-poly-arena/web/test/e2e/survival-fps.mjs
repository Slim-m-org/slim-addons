// The host page's frame rate in the survival mode: an empty station, then twenty-four foes in view, with four players' worth of growth.
// GPU=1 draws with the machine's own graphics card instead of the software renderer.
import { mkdirSync } from 'node:fs';
import { agree, SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9345), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const measureOnly = async () => {
    await sleep(1500);
    await a.eval('__arena.perf()');
    await sleep(6000);
    const s = await a.eval('__arena.perf()');
    console.log(`baseline free-for-all map: ${s.fps.toFixed(1)} fps, 1% low ${s.low1.toFixed(1)}, frame ${s.frameMs.toFixed(1)} ms`);
    await r.close();
    return s;
  };
  const [w, h] = (process.env.SIZE ?? '1600x900').split('x').map(Number);
  const first = await r.open('svfps', 'u1', 'Ada', { width: w, height: h });
  const second = await r.open('svfps', 'u2', 'Bea', { width: w, height: h });
  await sleep(3000);
  const firstHosts = await first.eval('!!__arena.session().host');
  const a = firstHosts ? first : second;
  const b = firstHosts ? second : first;
  await agree([a, b], { mode: 2, map: Number(process.env.MAP ?? 3), bots: 0 });
  await sleep(3500);
  for (const p of [a, b]) await p.eval('__arena.start()');
  await a.eval(`__arena.setQuality(${process.env.QUALITY ?? 2})`);
  await b.eval('__arena.setQuality(0)');
  if (process.env.BASELINE) {
    const s = await measureOnly();
    process.exit(s ? 0 : 0);
  }
  await a.eval('__arena.session().host.ext.survival.breakMs = 600000');
  await sleep(2500);
  const measure = async (label) => {
    await sleep(1500);
    await a.eval('__arena.perf()');
    await sleep(6000);
    const s = await a.eval('__arena.perf()');
    console.log(`${label}: ${s.fps.toFixed(1)} fps, 1% low ${s.low1.toFixed(1)}, frame ${s.frameMs.toFixed(1)} ms, worst ${s.worstMs.toFixed(1)} ms`);
    const st = await a.eval('__arena.renderer().stats()');
    console.log(`  draw calls ${st.calls}, triangles ${(st.triangles / 1000).toFixed(0)}k`);
    return s;
  };
  await a.eval(`__arena.camera(${JSON.stringify({ x: -4.5, y: 1.9, z: 1, yaw: -1.4, pitch: -0.05 })})`);
  const empty = await measure('no foes');
  await a.eval(`(() => {
    const sv = __arena.session().host.ext.survival;
    sv.wave = 9;
    sv.phase = 1;
    sv.queue = [];
    for (let i = 0; i < 24; i++) {
      const f = sv.spawnFoe(i % 3, i % 8);
      f.hp = f.max = 1e9;
      f.state = 3;
      f.speed = 0;
      f.body.x = 1.5 + (i % 6) * 1.1;
      f.body.z = -4 + Math.floor(i / 6) * 1.2;
      f.body.y = 0;
    }
  })()`);
  await sleep(1000);
  console.log(await a.eval('JSON.stringify({ phase: __arena.session().host.phase, wave: __arena.session().host.ext.survival.wave, br: __arena.session().host.ext.survival.breakMs, players: [...__arena.session().host.ext.survival.players.keys()], me: __arena.session().mySlot, mode: __arena.session().host.mode, world: __arena.session().host.world.id, started: __arena.session().playing, mirror: !!__arena.session().sv.frame })'));
  await a.shot(`${SHOTS}/svfps-24.png`);
  const full = await measure('24 foes in view');
  console.log(`foes alive: ${await a.eval('__arena.session().host.ext.survival.foes.length')}, largest frame out ${await a.eval('__arena.net() ? __arena.net().maxFrameOut : -1')} B`);
  check(full.frameMs - empty.frameMs < 3, `24 foes in view cost ${(full.frameMs - empty.frameMs).toFixed(1)} ms a frame (${full.fps.toFixed(1)} fps against ${empty.fps.toFixed(1)} empty)`);
  for (const p of [a, b]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `${p.name} console is clean ${errs.length ? errs.length + " errors: " + [...new Set(errs.map((e) => e.text.split("\n").slice(0, 4).join(" ")))].join(" || ").slice(0, 1500) : ''}`);
  }
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
