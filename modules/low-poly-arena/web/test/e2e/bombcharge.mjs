// The charge in the world: on a carrier's back, lying where it dropped, and planted with its light. GPU=1 draws with the graphics card.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, frames, rig, seated, waitFor } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const S = '__arena.session()';
const aim = (from, to) => ({ x: from[0], y: from[1], z: from[2], yaw: Math.atan2(-(to[0] - from[0]), -(to[2] - from[2])), pitch: Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2])) });
const HOST = `const h = ${S}.host; const m = h.ext.bomb;`;
try {
  const p = await r.open('charge', 'u1', 'Ada');
  await p.eval('navigator.getGamepads = () => []');
  await seated(p);
  await p.eval(`${S}.setOption('mode', 4); ${S}.setOption('bots', 1)`);
  await waitFor(p, `${S}.mode === 4 && ${S}.world.id === 5`, 15000, 50);
  await p.eval('__arena.start(); __arena.setQuality(2)');
  await waitFor(p, `${S}.rounds && ${S}.rounds.ph === 2 && ${S}.me.alive`, 40000);
  await p.eval(`(() => { ${HOST} for (const e of h.ents.values()) e.protectUntil = 1e15; })()`);
  // A bot attacker carries the charge and is held still in view of the camera.
  await p.eval(`(() => { ${HOST} const c = [...h.ents.values()].find((e) => e.alive && e.kind === 1 && m.sideOfEnt(e) === 0); m.carrier = c.slot; window.__c = c.slot;
    const orig = h.step; window.__orig = orig; h.step = function (dt) { const e = h.ents.get(window.__c); e.body.x = -28; e.body.z = -26; e.body.y = 0; e.yaw = Math.PI / 4; e.body.vx = 0; e.body.vz = 0; return orig.call(this, dt); }; })()`);
  await frames(p, 10);
  await p.eval(`__arena.camera(${JSON.stringify(aim([-30.5, 1.6, -28.5], [-28, 1.1, -26]))})`);
  await frames(p, 12);
  await p.shot(`${SHOTS}/charge-carried-front.png`);
  await p.eval(`__arena.camera(${JSON.stringify(aim([-25.5, 1.6, -23.5], [-28, 1.1, -26]))})`);
  await frames(p, 12);
  await p.shot(`${SHOTS}/charge-carried-back.png`);
  // The carrier falls: the charge lies where it fell.
  await p.eval(`(() => { ${HOST} h.step = window.__orig; const orig = h.step; m.carrier = -1; window.__orig = orig;
    h.step = function (dt) { const r = orig.call(this, dt); m.carrier = -1; m.dropped = { x: -26, y: 0, z: -22 }; for (const e of h.ents.values()) if (e.kind === 1 && Math.hypot(e.body.x + 26, e.body.z + 22) < 3) { e.body.x = -10; e.body.z = -10; } return r; }; })()`);
  await waitFor(p, `${S}.rounds.drop !== null`, 3000);
  check(await p.eval(`${S}.rounds.drop !== null`), 'a dropped charge is in the frame');
  await p.eval(`__arena.camera(${JSON.stringify(aim([-26, 1.8, -17.5], [-26, 0.2, -22]))})`);
  await frames(p, 12);
  await p.shot(`${SHOTS}/charge-dropped.png`);
  await p.eval(`__arena.camera(${JSON.stringify(aim([-31, 7, -14], [-26, 0, -22]))})`);
  await frames(p, 12);
  await p.shot(`${SHOTS}/charge-dropped-far.png`);
  // Planted, lit and unlit.
  await p.eval(`(() => { ${HOST} const c = [...h.ents.values()].find((e) => e.alive && e.kind === 1 && m.sideOfEnt(e) === 0); m.dropped = null; m.carrier = c.slot; window.__c = c.slot;
    const orig = window.__orig; h.step = orig;
    h.step = function (dt) { const e = h.ents.get(window.__c); if (m.phase === 2) { e.body.x = -28; e.body.z = -26; e.body.y = 0; e.body.vx = 0; e.body.vz = 0; e.body.onGround = true; m.using.add(e.slot); } return orig.call(this, dt); }; })()`);
  check(await waitFor(p, `${S}.rounds.ph === 3`, 8000), 'the charge is planted');
  await p.eval(`(() => { ${HOST} h.step = window.__orig; for (const e of h.ents.values()) { if (e.slot !== ${S}.mySlot) e.protectUntil = 1e15; } })()`);
  await p.eval(`__arena.camera(${JSON.stringify(aim([-25.5, 1.4, -23.5], [-28, 0.25, -26]))})`);
  for (const n of ['a', 'b', 'c', 'd']) {
    await frames(p, 7);
    await p.shot(`${SHOTS}/charge-planted-${n}.png`);
  }
  await p.eval(`__arena.camera(${JSON.stringify(aim([-22, 5, -19], [-28, 0, -26]))})`);
  await frames(p, 12);
  await p.shot(`${SHOTS}/charge-planted-far.png`);
  check(errorsOf(p).length === 0, `console is clean ${JSON.stringify(errorsOf(p)).slice(0, 300)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
