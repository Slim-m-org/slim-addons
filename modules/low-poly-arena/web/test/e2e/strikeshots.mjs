// Screenshots of the clock strike, a gallery under attack and the buy prompt at the far end of a gate, on Tramway Square: looks only, it asserts a clean console.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9410) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const [w, h] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
  const SET = process.env.SET ?? 'v4';
  const page = await r.open('strike', 'u1', 'Ada', { width: w, height: h });
  await sleep(2500);
  await page.eval("__arena.session().setOption('mode', 2)");
  await sleep(3500);
  await page.eval('__arena.start()');
  await page.eval(`__arena.setQuality(${process.env.QUALITY ?? 3})`);
  const sv = (code) => page.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  check(await page.eval('__arena.session().world.id') === 4, 'Long Night opens on Tramway Square');
  const stand = (x, y, z, yaw) => sv(`const e = [...__arena.session().host.ents.values()][0]; e.body.x = ${x}; e.body.y = ${y}; e.body.z = ${z}; e.hp = 100; e.protectUntil = 1e9; const me = __arena.session().me; me.body.x = ${x}; me.body.y = ${y}; me.body.z = ${z}; me.yaw = ${yaw}; me.pitch = -0.05; return 0;`);
  await sv('sv.doors = 127; sv.applyWorld(); sv.breakMs = 600000; return 0;');
  await sleep(1200);
  if (process.env.WHAT === 'strike') {
    await sv('sv.wave = 2; sv.breakMs = 0; sv.startWave(); sv.queue = []; sv.strikeAt = sv.ventClock() + 3300; return 0;');
    await stand(0, 0, 12, 0);
    await sleep(900);
    await page.shot(`${SHOTS}/${SET}-strike-warn.png`);
    console.log('BOXES', await page.eval("JSON.stringify([...document.querySelectorAll('.sv > *, .sv .banner, .sv .vitals, .sv .hp')].map((e) => [e.className, Math.round(e.getBoundingClientRect().left), Math.round(e.getBoundingClientRect().top), Math.round(e.getBoundingClientRect().right), Math.round(e.getBoundingClientRect().bottom)]))"));
    await sleep(2800);
    await page.shot(`${SHOTS}/${SET}-strike-on.png`);
  } else if (process.env.WHAT === 'gallery') {
    await sv('sv.wave = 3; sv.breakMs = 0; sv.startWave(); sv.queue = []; return 0;');
    await stand(-26.4, 2.4, -10, -1.57);
    await sv('sv.foes = []; for (const [k, x, z] of [[0, -22, -6], [0, -19, -8], [1, -23, -3], [2, -20, -2.5]]) { const f = sv.spawnFoe(k, 0, [x, z], true); f.body.x = x; f.body.z = z; f.body.y = 0; } return 0;');
    await sleep(4500);
    await page.shot(`${SHOTS}/${SET}-gallery.png`);
  } else {
    await sv('sv.breakMs = 600000; sv.doors = 0; sv.applyWorld(); return 0;');
    await stand(-13.1, 0, 10.2, 1.57);
    await sleep(1200);
    await page.shot(`${SHOTS}/${SET}-gate-far.png`);
    await stand(-15.6, 0, 3.0, -1.57);
    await sleep(1200);
    await page.shot(`${SHOTS}/${SET}-gate-far-west.png`);
    await stand(-4, 0, 9, 1.35);
    await sleep(1200);
    await page.shot(`${SHOTS}/${SET}-gate-street.png`);
  }
  const errs = errorsOf(page);
  check(errs.length === 0, `clean console ${errs.slice(0, 3).join(' | ')}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
