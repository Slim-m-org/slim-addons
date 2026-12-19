// What a tester sees: How to play on desktop and a phone, the greyed guest lobby, light Records with entries, and the mesas in a dunes race.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(300); } return false; };
const click = (p, label) => p.eval(`[...document.querySelectorAll('#start button')].find((b) => b.textContent.includes('${label}')).click()`);
try {
  const how = await r.open('eyes-how', 'u1', 'Ada', { width: 1280, height: 720 });
  await sleep(2500);
  await click(how, 'How to play');
  await sleep(600);
  await how.shot(`${SHOTS}/eyes-how-desk.png`);
  check((await how.eval("document.querySelectorAll('.modal.show .items > div').length")) === 8, 'How to play lists eight items');

  const ph = await r.open('eyes-how-phone', 'u2', 'Bo', { width: 390, height: 844, touch: true });
  await sleep(2500);
  await click(ph, 'How to play');
  await sleep(600);
  await ph.shot(`${SHOTS}/eyes-how-phone.png`);

  const rec = await r.open('eyes-rec', 'u3', 'Cy', { width: 1280, height: 720, theme: 'light' });
  await sleep(2500);
  await rec.eval("__rally.menus.api.records = async () => [{ name: 'Ada', ms: 81234, me: false }, { name: 'Cy', ms: 83456, me: true }, { name: 'Bo', ms: 90012, me: false }]");
  await click(rec, 'Records');
  await sleep(1500);
  await rec.shot(`${SHOTS}/eyes-records-light.png`);
  check((await rec.eval("document.querySelectorAll('.modal.show .rec li').length")) >= 3, 'light Records shows entries');

  const host = await r.open('eyes-lobby', 'u4', 'Ada', { width: 900, height: 560 });
  const guest = await r.open('eyes-lobby', 'u5', 'Bea', { width: 900, height: 560 });
  await until(async () => (await guest.eval('__rally.session.meta?.people.length')) === 2, 90000);
  await guest.eval("__rally.setScreen('lobby')");
  await sleep(1500);
  await guest.shot(`${SHOTS}/eyes-guest-lobby.png`);
  check(await guest.eval("document.querySelector('.cta .hint').textContent.endsWith('is choosing')"), 'the guest sees who is choosing');

  await host.eval("__rally.session.sendCmd({ c: 'set', track: 2, bots: 1, laps: 2 }); __rally.session.sendCmd({ c: 'go' })");
  check(await until(async () => (await host.eval('__rally.session.phase')) === 2, 120000), 'the dunes race starts');
  await host.eval('__rally.scene.chase = () => {}');
  for (let k = 0; k < 3; k++) {
    await host.eval(`(() => { const t = __rally.session.race.track; let cx = 0, cz = 0; for (let i = 0; i < t.n; i++) { cx += t.px[i] / t.n; cz += t.pz[i] / t.n; } const c = __rally.scene.camera; c.position.set(cx, 60, cz); const a = ${k} * 2.1 + 0.6; c.lookAt(cx + Math.cos(a) * 1000, 70, cz + Math.sin(a) * 1000); })()`);
    await sleep(500);
    await host.shot(`${SHOTS}/eyes-mesas-${k}.png`);
  }
  check(errorsOf(host).length === 0 && errorsOf(how).length === 0, 'console clean');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
