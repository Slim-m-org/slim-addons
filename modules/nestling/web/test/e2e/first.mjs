// A host, a guest and a bot sit down, start, and the first turns are on screen at desktop and phone size.
import { SHOTS, errorsOf, press, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });
try {
  const a = await r.open('first', 'u1', 'Ada');
  await sleep(1200);
  await a.eval('window.__nestling.enter()');
  const b = await r.open('first', 'u2', 'Ben', { width: 390, height: 844, mobile: true });
  await sleep(1200);
  await b.eval('window.__nestling.enter()');
  await until(async () => (await screen(a)) === 'lobby' && (await screen(b)) === 'lobby');
  await a.shot(`${SHOTS}/lobby-desk.png`);
  await b.shot(`${SHOTS}/lobby-phone.png`);
  await press(a, '[data-go=start]');
  await until(async () => (await view(a))?.phase === 'setup');
  check(true, 'the host started the game');
  await until(async () => (await screen(b)) === 'play');
  await sleep(500);
  await a.shot(`${SHOTS}/setup-desk.png`);
  await b.shot(`${SHOTS}/setup-phone.png`);
  await press(a, '[data-keep="0"]');
  await b.tapSel('[data-keep="1"]');
  await until(async () => (await view(a))?.phase === 'turn');
  check(true, 'both players kept a private goal and round one began');
  await sleep(1500);
  await a.shot(`${SHOTS}/turn-desk.png`);
  await b.shot(`${SHOTS}/turn-phone.png`);
  check(errorsOf(a).length === 0, `host console is clean ${JSON.stringify(errorsOf(a)).slice(0, 300)}`);
  check(errorsOf(b).length === 0, `guest console is clean ${JSON.stringify(errorsOf(b)).slice(0, 300)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
