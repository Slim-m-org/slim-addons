// Two real pages: a quick melee that hurts and is seen, hit markers on the shooter's screen the moment the shot leaves, and the host's word after it.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const PORT = Number(process.env.PORT ?? 9492);
const r = await rig({ port: PORT });
let failed = 0;
const check = (ok, what, extra = '') => {
  console.log(ok ? 'PASS' : 'FAIL', what, extra);
  if (!ok) failed = 1;
};
// A loaded machine draws a few frames a second, so inputs are held for frames, not milliseconds.
const frames = (p, n) => p.eval(`new Promise((d) => { let n = 0; const f = () => (++n >= ${n} ? d() : requestAnimationFrame(f)); requestAnimationFrame(f); })`);
try {
  const a = await r.open('fight', 'ua', 'Ada', { width: 1280, height: 720 });
  const b = await r.open('fight', 'ub', 'Bea', { width: 1280, height: 720 });
  await sleep(3000);
  for (const p of [a, b]) await p.eval('(() => { __arena.setQuality(1); __arena.start(); })()');
  await a.eval("__arena.session().setOption('bots', 0)");
  await sleep(2500);
  const hostIsA = await a.eval('__arena.session().isHost');
  const H = hostIsA ? a : b;
  let slots = { a: -1, b: -1 };
  for (let i = 0; i < 40 && (slots.a < 0 || slots.b < 0 || slots.a === slots.b); i++) {
    await sleep(250);
    slots = { a: await a.eval('__arena.session().mySlot'), b: await b.eval('__arena.session().mySlot') };
  }
  const where = async (name, x, y, z, yaw) => {
    await H.eval(`(() => {
      const h = __arena.session().host;
      const e = [...h.ents.values()].find((x) => x.slot === ${slots[name]});
      e.body.x = ${x}; e.body.y = ${y}; e.body.z = ${z}; e.yaw = ${yaw}; e.hp = 100; e.protectUntil = 0; e.rc = (e.rc + 1) & 255;
    })()`);
    await (name === 'a' ? a : b).eval('(() => { __arena.session().me.alive = true; })()');
  };
  const hpOf = (slot) => H.eval(`[...__arena.session().host.ents.values()].find((x) => x.slot === ${slot}).hp`);
  // A stands 1.6 m from B and looks at them.
  await where('a', 27.5, 0, 9, Math.PI);
  await where('b', 27.5, 0, 7.4, Math.PI);
  await sleep(1800);
  await a.eval('(() => { const m = __arena.session().me; const v = __arena.session().views().find((x) => x.alive); m.yaw = Math.atan2(-(v.x - m.body.x), -(v.z - m.body.z)); m.pitch = Math.atan2(v.y + 1.2 - (m.body.y + 1.62), Math.hypot(v.x - m.body.x, v.z - m.body.z)); })()');
  const hp0 = await hpOf(slots.b);
  await a.eval('__arena.setInput({ melee: true })');
  await frames(a, 4);
  await a.eval('__arena.setInput({ melee: false })');
  await a.shot(`${SHOTS}/fight-bash-a.png`);
  await b.shot(`${SHOTS}/fight-bash-b.png`);
  await sleep(300);
  await a.shot(`${SHOTS}/fight-bash-a2.png`);
  let hp1 = await hpOf(slots.b);
  for (let i = 0; i < 24 && hp1 === hp0; i++) {
    await sleep(500);
    hp1 = await hpOf(slots.b);
  }
  check(hp0 - hp1 === 55, 'a quick strike with a rifle takes 55 off', `${hp0} -> ${hp1}`);
  const seen = await b.eval('(() => { const v = __arena.session().views().find((x) => x.slot !== __arena.session().mySlot); return v && { swings: v.swings, age: __arena.session().time - v.meleeAt }; })()');
  check(seen && seen.swings >= 1, 'the other page saw the swing', JSON.stringify(seen));
  await where('b', 27.5, 0, 7.4, Math.PI);
  await sleep(1200);
  const fps = await a.eval('new Promise((d) => { let n = 0; const t = performance.now(); const f = () => (performance.now() - t < 1000 ? (n++, requestAnimationFrame(f)) : d(n)); requestAnimationFrame(f); })');
  // Mashing is faster than the swing cooldown only when the page draws faster than it, which a loaded machine does not.
  if (fps < 20) console.log(`SKIP mashing the key lands exactly one blow (the rig page draws ${fps} frames a second)`);
  else {
    const hp1b = await hpOf(slots.b);
    await a.eval(`new Promise((done) => { let n = 0; const t = setInterval(() => { __arena.setInput({ melee: n % 2 === 0 }); n++; if (n > 20) { clearInterval(t); __arena.setInput({ melee: false }); setTimeout(done, 300); } }, 16); })`);
    const hp2 = await hpOf(slots.b);
    check(hp2 >= 0 && hp1b - hp2 === 55, 'mashing the key lands exactly one blow', `${hp1b} -> ${hp2}`);
  }

  // Hit markers: the shooter's own ray draws a thin guess at once; the host's word draws the full one.
  await where('a', 27.5, 0, 19, 0);
  await where('b', 27.5, 0, 9, 0);
  await sleep(1500);
  const probe = `window.__marks = []; const el = document.getElementById('hit2'); new MutationObserver((rs) => { for (const r of rs) window.__marks.push({ t: performance.now(), cls: r.oldValue ?? '' }); window.__marks.push({ t: performance.now(), cls: el.className }); }).observe(el, { attributes: true, attributeOldValue: true });`;
  await a.eval(`(() => { ${probe} })()`);
  await a.eval(`(() => { const s = __arena.session(); window.__t0 = 0; const f = s.fx.shot; })()`);
  await a.eval(`(() => { const s = __arena.session(); const m = s.me; const v = s.views().find((x) => x.alive); const e = s.me.sight ?? { x: m.body.x, y: m.body.y + 1.62, z: m.body.z, pitch: 0 };
    const dx = v.x - e.x, dz = v.z - e.z; m.punchP = m.punchY = 0; m.yaw = Math.atan2(-dx, -dz); m.pitch = Math.atan2(v.y + 1.15 - e.y, Math.hypot(dx, dz)) - (e.pitch ?? 0); window.__t0 = performance.now(); __arena.setInput({ fire: true, weapon: 0 }); })()`);
  await frames(a, 3);
  await a.eval('__arena.setInput({ fire: false })');
  await sleep(2500);
  const marks = await a.eval('window.__marks');
  console.log('marker class changes', JSON.stringify(marks.map((m) => [Math.round(m.t - marks[0].t), m.cls])));
  const t0 = await a.eval('window.__t0');
  const guess = marks.find((m) => /guess/.test(m.cls));
  const sure = marks.find((m) => /on (body|head|kill)/.test(m.cls) && !/guess/.test(m.cls));
  check(!!guess, 'a thin guess shows on the shooter\'s screen', guess ? `${Math.round(guess.t - t0)} ms after the trigger` : '');
  check(!!sure && (!guess || sure.t >= guess.t), 'the host\'s hit draws the full marker after it', sure ? `${Math.round(sure.t - t0)} ms` : '');
  await a.shot(`${SHOTS}/fight-hitmark.png`);
  // A miss: the target steps aside before the shot is judged, so a guess may show but no full marker follows.
  await a.eval(`(() => { ${probe} })()`);
  await a.eval(`(() => { const s = __arena.session(); const m = s.me; const v = s.views().find((x) => x.alive); const e = s.me.sight ?? { x: m.body.x, y: m.body.y + 1.62, z: m.body.z, pitch: 0 };
    const dx = v.x + 3 - e.x, dz = v.z - e.z; m.punchP = m.punchY = 0; m.yaw = Math.atan2(-dx, -dz); m.pitch = Math.atan2(v.y + 1.15 - e.y, Math.hypot(dx, dz)) - (e.pitch ?? 0); __arena.setInput({ fire: true, weapon: 0 }); setTimeout(() => __arena.setInput({ fire: false }), 90); })()`);
  await sleep(700);
  const miss = await a.eval('window.__marks');
  check(!miss.some((m) => /on (body|head|kill|armor|foe)/.test(m.cls) && !/guess/.test(m.cls)), 'a shot that misses never shows a confirmed marker', JSON.stringify(miss.map((m) => m.cls)));
  for (const p of [a, b]) {
    const errs = errorsOf(p);
    check(errs.length === 0, `console clean on ${p.name}`, JSON.stringify(errs).slice(0, 800));
  }
} finally { await r.close(); }
process.exit(failed);
