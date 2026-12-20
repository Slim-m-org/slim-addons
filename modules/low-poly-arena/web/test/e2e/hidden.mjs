// A host page that goes hidden hands the role to the other page and takes nothing back when it returns.
import { rig, sleep } from './lib.mjs';

const r = await rig({ max: 4, port: 9337 });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const setHidden = (p, hidden) => p.eval(`(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${hidden} }); document.dispatchEvent(new Event('visibilitychange')); })()`);
const isHost = (p) => p.eval('__arena.session().isHost');
const until = async (fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return true; await sleep(500); } return false; };
try {
  const a = await r.open('h', 'u1', 'Ada', { width: 640, height: 360 });
  const b = await r.open('h', 'u2', 'Bea', { width: 640, height: 360 });
  check(await until(async () => (await a.eval(`window.__arena ? __arena.net().status === 'online' : false`).catch(() => false)) && (await b.eval(`window.__arena ? __arena.net().status === 'online' : false`).catch(() => false))), 'both joined');
  for (const p of [a, b]) await p.eval('__arena.start()');
  await sleep(3000);
  const [h, g] = (await isHost(a)) ? [a, b] : [b, a];
  check((await isHost(h)) && !(await isHost(g)), 'exactly one page hosts');
  const hadRows = await g.eval('__arena.session().scoreboard().length');
  await setHidden(h, true);
  check(await until(() => isHost(g)), 'hiding the host moves the role to the other page');
  check(await until(async () => !(await isHost(h))), 'the hidden page stops hosting');
  await setHidden(h, false);
  await sleep(2000);
  check((await isHost(g)) && !(await isHost(h)), 'showing it again does not take the role back');
  const rows = await g.eval(`__arena.session().scoreboard().length`);
  check(rows === hadRows, `no doubled bots (${rows} entries, ${await g.eval('__arena.session().bots')} bots wanted, mode ${await g.eval('__arena.session().mode')}, host had ${hadRows})`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
