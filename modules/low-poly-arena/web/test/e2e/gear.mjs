// Two real pages: one cooks and throws a grenade at the other, then rides a zipline while the other watches.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, frames, rig, seated, spawned, together, waitFor } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const PORT = Number(process.env.PORT ?? 9341);
const r = await rig({ port: PORT });
let failed = 0;
const check = (ok, what, extra = '') => {
  console.log(ok ? 'PASS' : 'FAIL', what, extra);
  if (!ok) failed = 1;
};
try {
  const a = await r.open('gear', 'ua', 'Ada', { width: 1280, height: 720 });
  const b = await r.open('gear', 'ub', 'Bea', { width: 960, height: 540 });
  await Promise.all([seated(a), seated(b)]);
  for (const p of [a, b]) await p.eval('(() => { __arena.setQuality(1); __arena.start(); })()');
  await a.eval("__arena.session().setOption('bots', 0)");
  await together(a);
  await together(b);
  await Promise.all([spawned(a), spawned(b)]);
  const hostIsA = await a.eval('__arena.session().isHost');
  const H = hostIsA ? a : b;
  console.log('the host is', hostIsA ? 'Ada' : 'Bea');
  const slots = { a: await a.eval('__arena.session().mySlot'), b: await b.eval('__arena.session().mySlot') };
  console.log('slots', JSON.stringify(slots));

  // Each page has been told where the other stands, and so has the host.
  const placed = async (name, x, z, yaw = null) => {
    const own = name === 'a' ? a : b;
    const other = name === 'a' ? b : a;
    const facing = yaw === null ? 'true' : `Math.abs(Math.atan2(Math.sin(__arena.session().me.yaw - ${yaw}), Math.cos(__arena.session().me.yaw - ${yaw}))) < 0.1`;
    await waitFor(own, `Math.hypot(__arena.session().me.body.x - ${x}, __arena.session().me.body.z - ${z}) < 1 && ${facing}`, 10000, 50);
    await waitFor(H, `(() => { const e = [...__arena.session().host.ents.values()].find((q) => q.slot === ${slots[name]}); return Math.hypot(e.body.x - ${x}, e.body.z - ${z}) < 1; })()`, 10000, 50);
    return waitFor(other, `(() => { const v = __arena.session().views().find((q) => q.slot === ${slots[name]}); return v && Math.hypot(v.x - ${x}, v.z - ${z}) < 1; })()`, 10000, 50);
  };
  // The host moves anybody by changing its own record of them and bumping the teleport count.
  const where = async (name, x, y, z, yaw) => {
    await H.eval(`(() => {
      const h = __arena.session().host;
      const e = [...h.ents.values()].find((x) => x.slot === ${slots[name]});
      e.body.x = ${x}; e.body.y = ${y}; e.body.z = ${z}; e.yaw = ${yaw}; e.hp = 100; e.protectUntil = 0; e.nades = 2; e.rc = (e.rc + 1) & 255;
    })()`);
    await (name === 'a' ? a : b).eval(`(() => { const s = __arena.session(); s.me.alive = true; })()`);
  };
  await where('a', 27.5, 0, 6, Math.PI);
  await where('b', 27.5, 0, 12, 0);
  await placed('a', 27.5, 6, Math.PI);
  await placed('b', 27.5, 12);
  await a.eval('(() => { window.__booms = []; const f = __arena.session().fx; const o = f.boomed; f.boomed = (...m) => { window.__booms.push({ at: m[0], t: performance.now() }); o?.(...m); }; })()');
  await b.eval('(() => { window.__booms = []; const f = __arena.session().fx; const o = f.boomed; f.boomed = (...m) => { window.__booms.push({ at: m[0], t: performance.now() }); o?.(...m); }; })()');

  // Cook for a second, then throw it at the other player's feet.
  await a.eval('__arena.look(0, 0.12)');
  await a.eval('__arena.setInput({ grenade: false })');
  await frames(a, 4);
  await a.eval('__arena.setInput({ grenade: true })');
  await waitFor(a, '__arena.session().me.hand.cookMs > 600', 8000, 50);
  await a.shot(`${SHOTS}/gear-cook.png`);
  const cooking = await a.eval('({ phase: __arena.session().me.hand.phase, cook: __arena.session().me.hand.cookMs, hud: !!document.querySelector("#gear .fuse") && getComputedStyle(document.querySelector("#gear .fuse")).visibility })');
  check(cooking.phase === 'cook' && cooking.cook > 500, 'the pin is out and it cooks while G is held', JSON.stringify(cooking));
  await a.eval('__arena.setInput({ grenade: false })');
  await frames(a, 6);
  await a.shot(`${SHOTS}/gear-throw.png`);
  await Promise.all([a, b].map((p) => waitFor(p, '__arena.session().nades.live.length > 0', 8000, 50)));
  const flights = await Promise.all([a, b].map((p) => p.eval('(() => { const l = __arena.session().nades.live; return l.length ? { n: l.length, fuse: l[0].flight.steps, sum: Array.from(l[0].flight.pts).reduce((s, v, i) => s + v * (i % 7 + 1), 0) } : null; })()')));
  check(flights[0] && flights[1] && flights[0].sum === flights[1].sum, 'both pages draw the same arc', JSON.stringify(flights));
  check(flights[0] && flights[0].fuse < 150, 'the cooked fuse is shorter than 3 s', `${flights[0]?.fuse} steps`);
  // Where it will go off: the other player walks over to stand beside that spot.
  const end = await a.eval('(() => { const f = __arena.session().nades.live[0].flight; const i = f.steps * 3; return [f.pts[i], f.pts[i + 1], f.pts[i + 2]]; })()');
  console.log('it will land at', end.map((v) => v.toFixed(1)).join(', '));
  await where('b', end[0], Math.max(0, end[1] - 0.11), end[2] + 1.0, 0);
  await b.eval('__arena.camera(null)');
  await b.shot(`${SHOTS}/gear-marker.png`);
  const marks = await b.eval('[...document.querySelectorAll(".nm")].filter((m) => m.style.display === "block").length');
  console.log('markers on the other page', marks);
  const hp0 = await b.eval('__arena.session().hp');
  // Wait for the bang on the other page and look at it.
  await waitFor(a, 'window.__booms.length > 0', 8000, 20);
  await frames(a, 3);
  await a.shot(`${SHOTS}/gear-boom-a.png`);
  await b.shot(`${SHOTS}/gear-boom-b.png`);
  await Promise.all([a, b].map((p) => waitFor(p, 'window.__booms.length > 0', 8000, 50)));
  await waitFor(H, `[...__arena.session().host.ents.values()].some((e) => e.kills > 0)`, 8000, 50);
  const booms = await Promise.all([a, b].map((p) => p.eval('window.__booms.length')));
  check(booms[0] === 1 && booms[1] === 1, 'one blast on each page', JSON.stringify(booms));
  const info = await H.eval(`(() => { const h = __arena.session().host; return [...h.ents.values()].filter((e) => e.kind === 0).map((e) => ({ hp: e.hp, alive: e.alive, kills: e.kills, deaths: e.deaths, nades: e.nades })); })()`);
  console.log('after the blast', JSON.stringify(info), 'hp before', hp0);
  check(info.some((e) => e.kills > 0) && info.some((e) => e.deaths > 0), 'it killed, and the kill is the thrower\'s', JSON.stringify(info));
  const feed = await a.eval('document.querySelector("#feed")?.textContent');
  check(/GRENADE/.test(feed ?? ''), 'the kill feed names it', feed);

  // Now the zipline: the thrower grabs the north cable and rides it east while the other page watches.
  await where('a', -27.3, 0, 16, -Math.PI / 2);
  await where('b', -10, 0, 12, Math.PI / 2);
  await placed('a', -27.3, 16, -Math.PI / 2);
  await placed('b', -10, 12);
  await H.eval('window.__st0 = __arena.session().host.stats.stateRejected');
  await a.eval('__arena.setInput({ zip: false, grenade: false })');
  await frames(a, 3);
  await a.eval('__arena.setInput({ zip: true })');
  await waitFor(a, '__arena.session().me.rope.active', 8000, 50);
  await a.eval('__arena.setInput({ zip: false })');
  await frames(a, 8);
  const riding = await a.eval('__arena.session().me.rope.active');
  check(riding, 'X at the cable grabs it');
  const t1 = await a.eval('({ x: __arena.session().me.body.x, t: __arena.session().time })');
  // The speed is metres over game seconds, so the wait is for a second of game time and not of the wall clock.
  await waitFor(a, `__arena.session().time - ${t1.t} >= 1000`, 8000, 50);
  const t2 = await a.eval('({ x: __arena.session().me.body.x, t: __arena.session().time })');
  const mps = ((t2.x - t1.x) / (t2.t - t1.t)) * 1000;
  check(Math.abs(mps - 13) < 1.2, 'about 13 m/s along the cable', `${mps.toFixed(2)} m/s over ${((t2.t - t1.t) / 1000).toFixed(2)} s of game time`);
  await a.shot(`${SHOTS}/gear-ride-a.png`);
  const seen = await b.eval('(() => { const s = __arena.session(); const v = s.views().find((x) => x.slot !== s.mySlot); return v && { zip: v.zip, x: v.x, y: v.y, z: v.z }; })()');
  check(seen && seen.zip === true, 'the other page draws the rider hanging', JSON.stringify(seen));
  if (seen) {
    await b.eval(`__arena.camera({ x: ${seen.x + 2.2}, y: ${seen.y + 1.4}, z: ${seen.z + 3.2}, yaw: 0.6, pitch: -0.12 })`);
    await frames(b, 4);
    await b.shot(`${SHOTS}/gear-ride-b.png`);
    await b.eval(`__arena.camera({ x: ${seen.x + 1.6}, y: ${seen.y + 1.0}, z: ${seen.z + 0.4 + 1.8}, yaw: 0.0, pitch: 0.12 })`);
    await frames(b, 4);
    await b.shot(`${SHOTS}/gear-ride-close.png`);
  }
  await b.eval('__arena.camera(null)');
  // Jump off with the speed and see what the host thinks.
  await a.eval('__arena.setInput({ jump: true })');
  await waitFor(a, '!__arena.session().me.rope.active', 8000, 50);
  await a.eval('__arena.setInput({ jump: false })');
  await frames(a, 6);
  const off = await a.eval('(() => { const m = __arena.session().me; return { riding: m.rope.active, speed: Math.hypot(m.body.vx, m.body.vz) }; })()');
  check(!off.riding && off.speed > 10, 'space jumps off with the speed kept', JSON.stringify(off));
  // Refusals would come as the host judges the dismount, so it needs frames to have passed with none arriving.
  await frames(H, 90);
  const rej = await H.eval('__arena.session().host.stats.stateRejected - window.__st0');
  check(rej === 0, 'the host refused none of the ride', `${rej} refused`);
  for (const p of [a, b]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `console clean on ${p.name}`, JSON.stringify(errs).slice(0, 800));
  }
} finally { await r.close(); }
process.exit(failed);
