// Two pages play the survival mode: the station by night, a wave at the boards, the shop prompts, a downed teammate, the end of a run, and a host handover.
// GPU=1 draws with the machine's own graphics card instead of the software renderer.
import { mkdirSync } from 'node:fs';
import { agree, SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9345), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const [w, h] = (process.env.SIZE ?? '1600x900').split('x').map(Number);
  const first = await r.open('survival', 'u1', 'Ada', { width: w, height: h });
  const second = await r.open('survival', 'u2', 'Bea', { width: w, height: h });
  await sleep(3000);
  const firstHosts = await first.eval('!!__arena.session().host');
  const a = firstHosts ? first : second;
  const b = firstHosts ? second : first;
  await agree([a, b], { mode: 2, map: Number(process.env.MAP ?? 3), bots: 0 });
  for (let i = 0; i < 40 && await b.eval('__arena.session().world.id') !== Number(process.env.MAP ?? 3); i++) await sleep(500);
  console.log('worlds', await a.eval('__arena.session().world.id'), await b.eval('__arena.session().world.id'), await a.eval('__arena.session().mode'));
  check(await a.eval('__arena.session().world.id') === Number(process.env.MAP ?? 3) && await b.eval('__arena.session().world.id') === Number(process.env.MAP ?? 3), 'choosing the mode moves both pages to the station');
  for (const p of [a, b]) await p.eval('__arena.start()');
  await a.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => a.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  const cam = async (c, name, wait = 1200) => {
    await a.eval(`__arena.camera(${JSON.stringify(c)})`);
    await sleep(wait);
    await a.shot(`${SHOTS}/sv-${name}.png`);
  };
  await sv('sv.breakMs = 600000;');
  await sleep(1500);
  await cam({ x: -12, y: 2.2, z: -1.5, yaw: -1.57, pitch: -0.1 }, 'boarded');
  await cam({ x: 4, y: 26, z: 20, yaw: 0, pitch: -1.0 }, 'above');
  await cam({ x: -18, y: 1.7, z: -14, yaw: 2.6, pitch: 0.2 }, 'mast');
  await cam({ x: 20, y: 2.2, z: -9, yaw: 2.4, pitch: -0.05 }, 'east');
  await cam({ x: 1, y: 1.6, z: 0, yaw: -1.07, pitch: -0.12 }, 'rack');
  await cam({ x: 1, y: 1.6, z: 0, yaw: -2.1, pitch: -0.12 }, 'bench');
  await cam({ x: -3, y: 1.6, z: 5.5, yaw: 0.2, pitch: -0.1 }, 'shed');
  await cam({ x: 8.5, y: 1.6, z: 0.5, yaw: -1.57, pitch: -0.1 }, 'bunkhouse');
  await sv('sv.breakMs = 100;');
  await sleep(9000);
  await cam({ x: -12.5, y: 2.2, z: -1.6, yaw: -1.57, pitch: -0.1 }, 'at-boards', 500);
  await sleep(6000);
  await cam({ x: -4.5, y: 1.9, z: -0.5, yaw: 1.2, pitch: -0.1 }, 'climb', 300);
  console.log(await sv('return JSON.stringify({ wave: sv.wave, foes: sv.foes.length, boards: sv.boards });'));
  await sv('sv.breakMs = 600000; sv.queue = []; sv.foes = []; const f = sv.foes; return 0;');
  await sv('const e = [...__arena.session().host.ents.values()][1]; e.hp = 0; sv.hurt(e.slot, 5, { body: { x: -3, z: -3 } }); e.body.x = -3; e.body.z = -1.5; return 0;');
  await sleep(1000);
  await b.shot(`${SHOTS}/sv-down-self.png`);
  await cam({ x: -12, y: 2.2, z: -1.5, yaw: -1.57, pitch: -0.1 }, 'down-mate');
  await sv('for (const p of sv.players.values()) { const e = __arena.session().host.ents.get(p.slot); sv.hurt(p.slot, 500, { body: { x: 0, z: 0 } }); } return 0;');
  await sleep(1500);
  await a.shot(`${SHOTS}/sv-over.png`);
  for (const p of [a, b]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `${p.name} console is clean ${errs.length ? JSON.stringify(errs).slice(0, 600) : ''}`);
  }
  await sleep(14000);
  await sv('sv.breakMs = 600000; return 0;');
  await sv('sv.queue = []; sv.foes = []; sv.wave = 4; sv.doors = 1; sv.boards[2] = 1; __arena.session().host.world.live.apply(sv.doors, sv.boards); return 0;');
  await sleep(1500);
  const before = await a.eval('JSON.stringify({ wave: __arena.session().sv.frame.wave, doors: __arena.session().sv.frame.doors })');
  await a.close();
  await sleep(4000);
  const after = await b.eval('JSON.stringify({ host: __arena.session().isHost, wave: __arena.session().sv.frame.wave, doors: __arena.session().sv.frame.doors, boards: __arena.session().sv.frame.boards })');
  console.log(`handover: before ${before}, after ${after}`);
  check(JSON.parse(after).host && JSON.parse(after).wave >= JSON.parse(before).wave && JSON.parse(after).doors === 1 && JSON.parse(after).boards[2] === 1, 'the second page is host and the wave, door and boards continue');
  await b.shot(`${SHOTS}/sv-handover.png`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
