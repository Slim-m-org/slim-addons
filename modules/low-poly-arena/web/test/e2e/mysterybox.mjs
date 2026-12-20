// Shoots the mystery crate as it picks and holds a gun out, each of its three guns in hand, and a perk bench. GPU=1 draws with the graphics card.
import { mkdirSync } from 'node:fs';
import { agree, SHOTS, rig, sleep } from './lib.mjs';

const OUT = process.env.SHOTS ?? SHOTS;
mkdirSync(OUT, { recursive: true });
const MAP = Number(process.env.MAP ?? 4);
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9417), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const a = await r.open('mbox', 'u1', 'Ada', { width: 1280, height: 720 });
  // A controller plugged into this computer would steer the test.
  await a.eval('navigator.getGamepads = () => []');
  await sleep(3500);
  await agree([a], { mode: 2, map: MAP, bots: 0 });
  for (let i = 0; i < 40 && await a.eval('__arena.session().world.id') !== MAP; i++) await sleep(300);
  await a.eval('__arena.start()');
  await a.eval('__arena.setQuality(2)');
  const sv = (code) => a.eval(`(() => { const s = __arena.session(); const sv = s.host.ext.survival; const p = sv.players.get(s.mySlot); ${code} })()`);
  for (let i = 0; i < 40 && !(await sv('return !!p;')); i++) await sleep(300);
  await sv('sv.breakMs = 600000; p.points = 20000; sv.grid = 1; return 0;');
  const at = (kind) => sv(`const o = __arena.stations().find((q) => q.kind === '${kind}'); const b = s.me.body; b.x = o.x - Math.sin(o.yaw) * 1.5; b.z = o.z - Math.cos(o.yaw) * 1.5; b.y = o.y + 0.05; Object.assign(s.host.ents.get(s.mySlot).body, { x: b.x, y: b.y, z: b.z, vx: 0, vy: 0, vz: 0 }); sv.doors = 255; s.host.world.live.apply(sv.doors, sv.boards); const turn = Math.atan2(Math.sin(o.yaw + Math.PI - s.me.yaw), Math.cos(o.yaw + Math.PI - s.me.yaw)); __arena.look(turn, -0.2 - s.me.pitch); return 0;`);
  const shot = async (name) => { await a.shot(`${OUT}/box-${name}.png`); console.log(name, await a.eval("document.querySelector('.svt-prompt')?.textContent")); };
  await at('crate');
  await sleep(1200);
  await shot('offer');
  await sv('p.box = 30; p.boxT = 2; return 0;');
  await sleep(700);
  await shot('picking');
  for (const w of [15, 16, 17]) {
    await sv(`p.box = ${w}; p.boxT = 12; return 0;`);
    await sleep(1500);
    await shot(`holds-${w}`);
  }
  for (const w of [15, 16, 17]) {
    await sv(`p.box = -1; p.owned = 1 << ${w}; return 0;`);
    await sleep(1800);
    await shot(`hand-${w}`);
    check(await a.eval('__arena.session().me.weapon') === w, `gun ${w} is in hand`);
  }
  await at('bench');
  await sleep(900);
  await shot('bench');
  const errs = a.logs.filter((l) => /error|exception/.test(l.type) && !/webrtc/.test(l.text));
  check(errs.length === 0, `console is clean ${errs.length ? JSON.stringify(errs).slice(0, 400) : ''}`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
