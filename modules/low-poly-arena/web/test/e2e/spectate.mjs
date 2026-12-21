// Three pages play Long Night: a player who is out watches a living teammate, switches with E and Q, and with nobody left looks at where they fell.
// GPU=1 draws with the graphics card.
import { mkdirSync } from 'node:fs';
import { agree, frames, SHOTS, rig, seated, waitFor } from './lib.mjs';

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
  await Promise.all(pages.map((p) => seated(p)));
  const hostAt = (await Promise.all(pages.map((p) => p.eval('!!__arena.session().host')))).indexOf(true);
  const host = pages[hostAt];
  const guests = pages.filter((p) => p !== host);
  await agree(pages, { mode: 2, map: 4, bots: 0 });
  await waitFor(guests[1], '__arena.session().world.id === 4', 20000, 50);
  for (const p of pages) await p.eval('__arena.start()');
  const sv = (code) => host.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  const slots = await Promise.all(pages.map((p) => p.eval('__arena.session().mySlot')));
  await waitFor(host, `[${slots.join(',')}].every((s) => __arena.session().host.ext.survival.players.has(s))`, 15000, 50);
  await sv('sv.breakMs = 600000; sv.queue = []; sv.foes = []; return 0;');
  const watcher = guests[0];
  const mate = guests[1];
  const wSlot = slots[pages.indexOf(watcher)];
  const hSlot = slots[hostAt];
  const mSlot = slots[pages.indexOf(mate)];
  // The teammates stand far from where the watcher will fall.
  await sv(`const put = (slot, x, z) => { const e = __arena.session().host.ents.get(slot); e.body.x = x; e.body.z = z; e.protectUntil = slot === ${wSlot} ? 0 : 1e12; }; put(${hSlot}, 14, 9); put(${mSlot}, -14, -9); put(${wSlot}, 0, 0); return 0;`);
  const cam = (p) => p.eval('(() => { const c = __arena.renderer().camera.position; return { x: c.x, y: c.y, z: c.z }; })()');
  const bodyOf = (p, slot) => p.eval(`(() => { const s = __arena.session(); const v = s.views().find((q) => q.slot === ${slot}); return v ? { x: v.x, z: v.z } : null; })()`);
  const bodyAt = (p, slot, x, z) => waitFor(p, `(() => { const v = __arena.session().views().find((q) => q.slot === ${slot}); return v && Math.hypot(v.x - ${x}, v.z - ${z}) < 1; })()`, 10000, 50);
  await bodyAt(watcher, hSlot, 14, 9);
  await bodyAt(watcher, mSlot, -14, -9);
  await sv(`const e = __arena.session().host.ents.get(${wSlot}); e.hp = 0; sv.players.get(${wSlot}).lives = 0; sv.hurt(${wSlot}, 5, { body: { x: 0, z: 0 } }); sv.players.get(${wSlot}).down = 0.01; return 0;`);
  await waitFor(host, `__arena.session().host.ext.survival.players.get(${wSlot}).st === 2`, 15000, 50);
  await waitFor(watcher, `/^Watching/.test(document.body.innerText.match(/Watching[^\\n]*/)?.[0] ?? '')`, 10000, 50);
  await frames(watcher, 20);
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
  const watched = async () => ((await near(hSlot)) < (await near(mSlot)) ? 'host' : 'mate');
  // The camera glides to the next player, so poll until it has left the first one.
  const switched = async (from) => {
    for (let i = 0; i < 60 && (await watched()) === from; i++) await frames(watcher, 5);
    await frames(watcher, 20);
    return watched();
  };
  await watcher.key('KeyE');
  await frames(watcher, 3);
  await watcher.key('KeyE', 'keyUp');
  const after = await switched(first);
  check(after !== first, `E switches the player watched (${first} to ${after})`);
  await watcher.shot(`${OUT}/${TAG}-spectate-2.png`);
  await watcher.key('KeyQ');
  await frames(watcher, 3);
  await watcher.key('KeyQ', 'keyUp');
  const back = await switched(after);
  check(back === first, `Q switches back (${back})`);
  // Leaving and coming back in the same wave is still out, and still watching.
  await watcher.close();
  await waitFor(host, `(() => { const e = __arena.session().host.ents.get(${wSlot}); return !e || e.away === true; })()`, 20000, 50);
  const again = await r.open('spec10', ['u1', 'u2', 'u3'][pages.indexOf(watcher)], ['Ada', 'Bea', 'Cy'][pages.indexOf(watcher)]);
  await seated(again);
  await again.eval('__arena.start()');
  const seat = await again.eval('__arena.session().mySlot');
  await waitFor(host, `__arena.session().host.ext.survival.players.get(${seat})?.st === 2`, 15000, 50);
  await bodyAt(again, hSlot, 14, 9);
  await frames(again, 40);
  check(await sv(`return sv.players.get(${seat})?.st;`) === 2, 'a player who left while out comes back out');
  const c4 = await cam(again);
  const gap = async (slot) => { const b = await again.eval(`(() => { const v = __arena.session().views().find((q) => q.slot === ${slot}); return v ? { x: v.x, z: v.z } : null; })()`); return b ? Math.hypot(b.x - c4.x, b.z - c4.z) : 1e9; };
  check(Math.min(await gap(hSlot), await gap(mSlot)) < 6, 'and goes on watching a living teammate');
  await again.shot(`${OUT}/${TAG}-spectate-return.png`);
  pages[pages.indexOf(watcher)] = again;
  // Everybody else goes out.
  await sv(`for (const slot of [${hSlot}, ${mSlot}]) { const p = sv.players.get(slot); const e = __arena.session().host.ents.get(slot); e.protectUntil = 0; p.lives = 0; e.hp = 0; sv.hurt(slot, 5, { body: { x: 0, z: 0 } }); p.down = 0.01; } return 0;`);
  await waitFor(host, `[${hSlot}, ${mSlot}].every((s) => __arena.session().host.ext.survival.players.get(s).st === 2)`, 15000, 50);
  await sv(`sv.phase = 1; for (const p of sv.players.values()) if (p.st === 0) { p.st = 0; } return 0;`);
  await frames(again, 60);
  console.log('states', await sv(`return JSON.stringify([...sv.players.values()].map((p) => [p.slot, p.st, p.down]));`));
  const c2 = await cam(again);
  // How far the camera drifts over about a second and a half is the thing under test, so it needs real frames.
  await frames(again, 90);
  const c3 = await cam(again);
  const drift = Math.hypot(c3.x - c2.x, c3.z - c2.z);
  console.log(`last look ${JSON.stringify(c2)} drift ${drift.toFixed(2)}`);
  const fell = await again.eval('(() => { const b = __arena.session().me.body; return { x: b.x, z: b.z }; })()');
  check(Math.hypot(c2.x - fell.x, c2.z - fell.z) < 6 && drift < 3, `with nobody left the camera stays by the player's own spot (${JSON.stringify(fell)})`);
  await again.shot(`${OUT}/${TAG}-spectate-3.png`);
  const errs = pages.flatMap((p) => p.logs.filter((l) => /error|exception/.test(l.type) && !/webrtc/.test(l.text)));
  check(errs.length === 0, `console is clean ${errs.length ? JSON.stringify(errs).slice(0, 400) : ''}`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
