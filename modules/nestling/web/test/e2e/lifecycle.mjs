// Drop and return, a late spectator, and the host leaving: the table goes on from where the store has it.
import { errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });
const enter = async (room, user, name, opts) => {
  const p = await r.open(room, user, name, opts);
  await sleep(1000);
  await p.eval('window.__nestling.enter()');
  return p;
};
const ver = (p) => p.eval('window.__nestling.session.view?.v ?? -1');
const turnsTaken = (p) => p.eval('window.__nestling.session.view ? window.__nestling.session.view.seats.reduce((n, s) => n + s.turns, 0) : -1');
try {
  const a = await enter('life', 'u1', 'Ada');
  const b = await enter('life', 'u2', 'Ben', { width: 390, height: 844, mobile: true });
  await until(async () => (await screen(b)) === 'lobby');
  await a.clickSel('[data-go=start]');
  await until(async () => (await a.center('[data-keep="0"]')) && (await b.center('[data-keep="0"]')));
  await until(async () => a.eval("!!document.querySelector('[data-keep=\"0\"]')"), 10000);
  await a.clickSel('[data-keep="0"]');
  await b.tapSel('[data-keep="0"]');
  await until(async () => (await view(a))?.phase === 'turn' && (await view(b))?.phase === 'turn');
  for (let i = 0; i < 2; i++) {
    await until(async () => (await view(a))?.pend?.kind === 'act' && (await ver(a)) === (await ver(b)), 15000);
    const seat = (await view(a)).pend.seat;
    const p = seat === 0 ? a : b;
    const click = seat === 0 ? 'clickSel' : 'tapSel';
    if (!(await p.centerSoon('[data-act=forage]'))) console.log('DEBUG', i, seat, JSON.stringify(await view(p)), await p.eval('document.querySelector(".dock")?.innerText'));
    await p[click]('[data-act=forage]');
    await p[click]('.tok.pick', 0);
    await p[click]('.tok.pick', 1);
    await p[click]('[data-go=confirm]');
    await sleep(600);
  }
  const before = await turnsTaken(a);
  check(before >= 2, `two turns were played (${before})`);
  await sleep(1800);

  await b.eval('window.__nestling.dropSocket()');
  await until(async () => (await b.eval('window.__nestling.net().status')) === 'online' && (await view(b))?.phase === 'turn', 20000);
  const seatAgain = (await view(b)).me;
  check(seatAgain === 1, 'drop and return: Ben is back in his own seat');
  check((await turnsTaken(b)) === before, 'drop and return: the game is as he left it');

  const c = await enter('life', 'u3', 'Cy');
  await until(async () => (await screen(c)) === 'play' && (await view(c))?.phase === 'turn', 15000);
  check((await view(c)).me === -1, 'late join: Cy watches');
  await c.shot(`${process.env.SHOTS ?? new URL('../../dist/shots', import.meta.url).pathname}/spectator.png`);

  await a.close();
  await until(async () => (await view(b))?.host === true, 20000);
  await until(async () => (await view(b))?.phase === 'turn' && (await turnsTaken(b)) >= before - 1, 20000);
  check(true, `host leaving: Ben took over the table (turns ${await turnsTaken(b)})`);
  check((await b.eval('window.__nestling.session.ended')) === '', 'host leaving: the game did not end');
  check((await view(c)).phase === 'turn', 'host leaving: the spectator still sees the game');
  check(errorsOf(b).length === 0, `guest console is clean ${JSON.stringify(errorsOf(b)).slice(0, 300)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
