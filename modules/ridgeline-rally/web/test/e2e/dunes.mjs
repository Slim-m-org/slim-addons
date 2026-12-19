// The third track: its card in the lobby takes a finger, and the race on it draws and runs.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const p = await r.open('dunes-phone', 'u1', 'Ada', { width: 390, height: 844, touch: true });
  await sleep(2500);
  const race = await p.eval("(() => { const q = [...document.querySelectorAll('#start button')].find((b) => b.textContent.includes('Race')).getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()");
  await p.tap(...race);
  await sleep(800);
  const card = await p.eval("(() => { const q = document.querySelectorAll('#lobby .card')[2].getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()");
  await p.tap(...card);
  await sleep(800);
  check(await p.eval('__rally.session.def.id') === 2, 'phone: a tap on the third card picks Sundown Dunes');
  await p.shot(`${SHOTS}/dunes-phone-lobby.png`);

  const a = await r.open('dunes-desk', 'u2', 'Bo', { width: 1280, height: 720 });
  await sleep(2500);
  await a.eval("__rally.session.sendCmd({ c: 'set', track: 2, bots: 3, laps: 3 })");
  await a.eval("__rally.session.sendCmd({ c: 'go' })");
  for (let i = 0; i < 60 && (await a.eval('__rally.session.phase')) !== 2; i++) await sleep(250);
  await a.key('KeyW');
  await sleep(2600);
  await a.shot(`${SHOTS}/dunes-desk-race.png`);
  check(await a.eval('Math.hypot(__rally.session.driver.k.vx, __rally.session.driver.k.vz)') > 20, 'desk: up to speed on the dunes');
  for (const [s, side, h] of [[700, 14, 6], [1500, 10, 5]]) {
    await a.eval(`(() => { const s = __rally.scene; s.chase = () => {}; s.fly(${s}, ${side}, ${h}); })()`);
    await sleep(300);
    await a.shot(`${SHOTS}/dunes-desk-fly-${s}.png`);
  }
  check(errorsOf(a).length === 0 && errorsOf(p).length === 0, 'console clean');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
