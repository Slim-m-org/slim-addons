// Screenshots of every foe in the poses that matter, every room, the loft, the cards, a downed player and the result screen. Looks only: it asserts a clean console.
// GPU=1 draws with the machine's own graphics card instead of the software renderer.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9347), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
// Every kind on every body in a row, fed to the rigs as made-up views so that a body is picked by the id; ORIGIN is the middle of the row, ROOM the map.
async function lineup(page, sv, cam) {
  const [ox, oz] = (process.env.ORIGIN ?? '4.9,8').split(',').map(Number);
  await sv('sv.foes = []; return 0;');
  await page.eval("(() => { const st = document.createElement('style'); st.textContent = '.sv .banner, .sv .wave, .sv .goal, .sv .count, .hud, .sv { display: none !important }'; document.head.append(st); })()");
  await page.eval(`(() => {
    const rigs = __arena.renderer().survival.rigs;
    const orig = rigs.update.bind(rigs);
    window.__views = [];
    rigs.update = (views, dt) => orig(window.__views, dt);
  })()`);
  const half = (body, part) => {
    const views = [];
    for (let i = 0; i < 4; i++) {
      const kind = part * 4 + i;
      views.push({ id: 30 + kind * 3 + body, kind, x: ox + (i - 1.5) * Number(process.env.SPACING ?? 2), y: 0, z: oz, yaw: Math.PI, state: 3, hp: 1, phase: 0, speed: 0, dying: 0, cast: 0, age: 0, rise: 1 });
    }
    return views;
  };
  const tag = process.env.TAG ?? 'lineup';
  for (let body = 0; body < 3; body++) {
    for (let part = 0; part < 2; part++) {
      await page.eval(`window.__views = ${JSON.stringify(half(body, part))}`);
      await cam({ x: ox, y: 1.5, z: oz + 5.2, yaw: 0, pitch: 0.0 }, `${tag}-b${body}-${part ? 'bwcb' : 'hsbc'}`, 1800);
    }
  }
}
const NAMES = ['hoarling', 'skitter', 'cairnback', 'sleetcaster', 'oldwinter', 'wailer', 'blister', 'crawler'];
const STATES = { walk: 0, tear: 1, chase: 3, windup: 4, strike: 5, dying: 6, cast: 7, stagger: 8, charge: 9, stun: 12 };
try {
  const [w, h] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
  const page = await r.open(process.env.ROOM ?? 'survival', 'u1', 'Ada', { width: w, height: h });
  await sleep(2500);
  await page.eval("__arena.session().setOption('mode', 2)");
  await sleep(3500);
  await page.eval('__arena.start()');
  await page.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => page.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  const cam = async (c, name, wait = 700) => {
    await page.eval(`__arena.camera(${JSON.stringify(c)})`);
    await sleep(wait);
    await page.shot(`${SHOTS}/gal-${name}.png`);
  };
  await sv('sv.breakMs = 600000; return 0;');
  await sleep(1500);
  await sv('sv.step = () => {}; return 0;');
  const pose = (kind, state, x = 0, z = -1.8) => sv(`sv.foes = []; const f = sv.spawnFoe(${kind}, 0, [${x}, ${z}], true); f.body.x = ${x}; f.body.z = ${z}; f.body.y = 0; f.yaw = 2.2; f.state = ${state}; f.t = 0; f.cast = 1; return 0;`);
  if (process.env.LINEUP) {
    await lineup(page, sv, cam);
    const lerrs = errorsOf(page);
    check(lerrs.length === 0, `console is clean ${lerrs.length ? JSON.stringify(lerrs).slice(0, 600) : ''}`);
    await r.close();
    process.exit(failed ? 1 : 0);
  }
  const eye = { x: 2.4, y: 1.3, z: 0.9, yaw: 0.78, pitch: -0.03 };
  for (const [k, name] of NAMES.entries()) {
    for (const st of ['walk', 'windup', 'stagger', 'dying']) {
      await pose(k, STATES[st]);
      await cam(k === 4 ? { x: 4.6, y: 1.8, z: 2.6, yaw: 0.78, pitch: -0.08 } : eye, `foe-${name}-${st}`, st === 'dying' ? 600 : 900);
    }
  }
  await pose(5, STATES.cast);
  await cam({ x: 4.6, y: 1.8, z: 2.6, yaw: 0.78, pitch: -0.08 }, 'foe-wailer-cry', 900);
  await pose(4, STATES.cast);
  await cam({ x: 4.6, y: 1.8, z: 2.6, yaw: 0.78, pitch: -0.08 }, 'foe-oldwinter-cast', 1100);
  await sv(`sv.foes = []; for (let i = 0; i < 9; i++) { const f = sv.spawnFoe([0, 0, 1, 6, 5, 3][i % 6], 0, [-3 + (i % 3) * 3, -1 - Math.floor(i / 3) * 2.2], true); f.body.x = -3 + (i % 3) * 3; f.body.z = -1 - Math.floor(i / 3) * 2.2; f.yaw = Math.PI; f.state = 3; } return 0;`);
  await cam({ x: 0, y: 2.3, z: 2.9, yaw: 0, pitch: -0.12 }, 'crowd', 1200);
  await sv('sv.foes = []; return 0;');
  const rooms = { hall: { x: 5.4, y: 1.7, z: 2.6, yaw: 0.85, pitch: -0.08 }, bunkhouse: { x: 15, y: 1.7, z: -4, yaw: 0.9, pitch: -0.08 }, shed: { x: -5.6, y: 1.7, z: 4.6, yaw: -2.3, pitch: -0.1 }, loft: { x: -2.5, y: 3.9, z: 11.2, yaw: -0.15, pitch: -0.1 }, cold: { x: 9.2, y: 1.7, z: 4.6, yaw: -2.5, pitch: -0.08 }, ramp: { x: 5.5, y: 1.7, z: 4.4, yaw: 3.14, pitch: 0.1 }, garage: { x: 12, y: 1.7, z: 1.5, yaw: -1.57, pitch: -0.05 } };
  for (const [name, c] of Object.entries(rooms)) await cam(c, `room-${name}`, 900);
  await cam({ x: 4, y: 14, z: 7, yaw: 0, pitch: -1.15 }, 'room-roof', 900);
  await cam({ x: 24, y: 2.2, z: 1.5, yaw: 1.57, pitch: -0.05 }, 'room-sled', 900);
  await sv('sv.exitOpen = true; sv.doors |= 16; sv.applyWorld(); return 0;');
  await cam({ x: 12, y: 1.9, z: 1.5, yaw: -1.57, pitch: -0.05 }, 'sled-open', 900);
  await sv('const p = [...sv.players.values()][0]; p.offer = [0, 2, 5]; return 0;');
  await cam(eye, 'cards', 900);
  await sv('const p = [...sv.players.values()][0]; p.offer = []; p.lives = 0; const f = sv.spawnFoe(0, 0, [-2, 0], true); sv.hurt(p.slot, 500, f); sv.foes = []; return 0;');
  await sleep(800);
  await cam(eye, 'down', 900);
  await sv('delete sv.step; return 0;');
  await sv('sv.wave = 7; sv.kills = 88; for (const p of sv.players.values()) { p.kills = 40; p.dmg = 5200; p.revives = 2; p.repairs = 9; p.downs = 3; p.lives = 0; } const f = sv.spawnFoe(0, 0, [-2, 0], true); for (const p of sv.players.values()) sv.hurt(p.slot, 500, f); return 0;');
  await sleep(1800);
  await cam(eye, 'result', 600);
  const errs = errorsOf(page);
  check(errs.length === 0, `console is clean ${errs.length ? JSON.stringify(errs).slice(0, 600) : ''}`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
