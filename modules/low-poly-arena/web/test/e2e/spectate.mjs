// Three pages play Long Night: a player who is out watches a living teammate, switches with E and Q, and with nobody left looks at where they fell.
// GPU=1 draws with the graphics card.
import { mkdirSync } from 'node:fs';
import { agree, SHOTS, rig, sleep } from './lib.mjs';

const OUT = process.env.SHOTS ?? SHOTS;
mkdirSync(OUT, { recursive: true });
const TAG = process.env.TAG ?? 'after';
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9403), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const pages = [];
  for (const [u, n] of [['u1', 'Ada'], ['u2', 'Bea'], ['u3', 'Cy']]) pages.push(await r.open('spec10', u, n));
  await sleep(4000);
  const hostAt = (await Promise.all(pages.map((p) => p.eval('!!__arena.session().host')))).indexOf(true);
  const host = pages[hostAt];
  const guests = pages.filter((p) => p !== host);
  await agree(pages, { mode: 2, map: 4, bots: 0 });
  for (let i = 0; i < 40 && await guests[1].eval('__arena.session().world.id') !== 4; i++) await sleep(500);
  for (const p of pages) await p.eval('__arena.start()');
  const sv = (code) => host.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  const slots = await Promise.all(pages.map((p) => p.eval('__arena.session().mySlot')));
  await sv('sv.breakMs = 600000; sv.queue = []; sv.foes = []; return 0;');
  await sleep(1500);
  const watcher = guests[0];
  const mate = guests[1];
  const wSlot = slots[pages.indexOf(watcher)];
  const hSlot = slots[hostAt];
  const mSlot = slots[pages.indexOf(mate)];
  // The teammates stand far from where the watcher will fall.
  await sv(`const put = (slot, x, z) => { const e = __arena.session().host.ents.get(slot); e.body.x = x; e.body.z = z; e.protectUntil = slot === ${wSlot} ? 0 : 1e12; }; put(${hSlot}, 14, 9); put(${mSlot}, -14, -9); put(${wSlot}, 0, 0); return 0;`);
  await sleep(1500);
  const cam = (p) => p.eval('(() => { const c = __arena.renderer().camera.position; return { x: c.x, y: c.y, z: c.z }; })()');
  const bodyOf = (p, slot) => p.eval(`(() => { const s = __arena.session(); const v = s.views().find((q) => q.slot === ${slot}); return v ? { x: v.x, z: v.z } : null; })()`);
  await sv(`const e = __arena.session().host.ents.get(${wSlot}); e.hp = 0; sv.players.get(${wSlot}).lives = 0; sv.hurt(${wSlot}, 5, { body: { x: 0, z: 0 } }); sv.players.get(${wSlot}).down = 0.01; return 0;`);
  await sleep(3000);
  const st = await sv(`return sv.players.get(${wSlot}).st;`);
  check(st === 2, `the watcher is out (state ${st})`);
  const c1 = await cam(watcher);
  const near = async (slot) => { const b = await bodyOf(watcher, slot); const c = await cam(watcher); return b ? Math.hypot(b.x - c.x, b.z - c.z) : 1e9; };
  const dHost = await near(hSlot);
  const dMate = await near(mSlot);
  const dFall = Math.hypot(c1.x, c1.z);
  console.log(`camera ${JSON.stringify(c1)} to host ${dHost.toFixed(1)} to mate ${dMate.toFixed(1)} to fall ${dFall.toFixed(1)}`);
  check(Math.min(dHost, dMate) < 6, 'the out player watches a living teammate');
  await watcher.shot(`${OUT}/${TAG}-spectate-1.png`);
  const line = await watcher.eval(`document.body.innerText.match(/Watching[^\\n]*/)?.[0] ?? ''`);
  check(/^Watching (Ada|Bea|Cy) - back next wave/.test(line), `the line says who is watched: "${line}"`);
  const first = dHost < dMate ? 'host' : 'mate';
  await watcher.key('KeyE');
  await watcher.key('KeyE', 'keyUp');
  await sleep(1500);
  const after = (await near(hSlot)) < (await near(mSlot)) ? 'host' : 'mate';
  check(after !== first, `E switches the player watched (${first} to ${after})`);
  await watcher.shot(`${OUT}/${TAG}-spectate-2.png`);
  await watcher.key('KeyQ');
  await watcher.key('KeyQ', 'keyUp');
  await sleep(1500);
  const back = (await near(hSlot)) < (await near(mSlot)) ? 'host' : 'mate';
  check(back === first, `Q switches back (${back})`);
  // Everybody else goes out.
  await sv(`for (const slot of [${hSlot}, ${mSlot}]) { const p = sv.players.get(slot); const e = __arena.session().host.ents.get(slot); e.protectUntil = 0; p.lives = 0; e.hp = 0; sv.hurt(slot, 5, { body: { x: 0, z: 0 } }); } return 0;`);
  await sleep(500);
  await sv(`sv.phase = 1; for (const p of sv.players.values()) if (p.st === 0) { p.st = 0; } return 0;`);
  await sleep(2500);
  const c2 = await cam(watcher);
  await sleep(1500);
  const c3 = await cam(watcher);
  const drift = Math.hypot(c3.x - c2.x, c3.z - c2.z);
  console.log(`last look ${JSON.stringify(c2)} drift ${drift.toFixed(2)}`);
  check(Math.hypot(c2.x, c2.z) < 14, 'with nobody left the camera stays near where the player fell');
  await watcher.shot(`${OUT}/${TAG}-spectate-3.png`);
  const errs = pages.flatMap((p) => p.logs.filter((l) => /error|exception/.test(l.type) && !/webrtc/.test(l.text)));
  check(errs.length === 0, `console is clean ${errs.length ? JSON.stringify(errs).slice(0, 400) : ''}`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
