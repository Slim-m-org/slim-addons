// The host leaves in the middle of a boss wave with gifts on the floor and a buff running: the next page takes over with all of it.
import { mkdirSync } from 'node:fs';
import { agree, SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9442), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const first = await r.open('nighthand', 'u1', 'Ada', { width: 1280, height: 720 });
  const second = await r.open('nighthand', 'u2', 'Bea', { width: 1280, height: 720 });
  await sleep(3000);
  const a = (await first.eval('!!__arena.session().host')) ? first : second;
  const b = a === first ? second : first;
  await agree([a, b], { mode: 2, map: 3, bots: 0 });
  await sleep(3500);
  for (const p of [a, b]) await p.eval('__arena.start()');
  const sv = (code) => a.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  await sv('sv.wave = 4; sv.breakMs = 50; return 0;');
  await sleep(2500);
  // The boss comes somewhere in the wave, not at its start.
  for (let i = 0; i < 60 && !(await b.eval('__arena.session().sv.frame.foes.some((f) => f.kind === 4)')); i++) await sleep(500);
  await sv('sv.gifts.grant(1); sv.gifts.leave(0, 3, -1); sv.gifts.leave(2, -3, -1); return 0;');
  await sleep(1500);
  const seen = await b.eval('JSON.stringify({ w: __arena.session().sv.frame.wave, sp: __arena.session().sv.frame.special, boss: __arena.session().sv.frame.foes.some((f) => f.kind === 4), buffs: __arena.session().sv.frame.buffs, drops: __arena.session().sv.frame.drops.length, views: __arena.session().foes().length })');
  console.log('peer sees', seen);
  const s = JSON.parse(seen);
  check(s.w === 5 && s.boss && s.buffs.some((x) => x.type === 1) && s.drops === 2 && s.views > 0, 'the other page sees the boss wave, the buff and both gifts');
  await a.close();
  await sleep(4500);
  const after = JSON.parse(await b.eval('JSON.stringify({ host: __arena.session().isHost, w: __arena.session().sv.frame.wave, boss: __arena.session().sv.frame.foes.some((f) => f.kind === 4), buffs: __arena.session().sv.frame.buffs, drops: __arena.session().sv.frame.drops.length, moving: __arena.session().foes().length })'));
  console.log('after', JSON.stringify(after));
  check(after.host && after.w === 5, 'the second page is host and the wave continues');
  check(after.buffs.some((x) => x.type === 1), 'the buff is still running');
  check(after.drops >= 1, 'the gifts are still on the floor');
  check(after.boss, 'the boss is still in the frames');
  const t1 = await b.eval('JSON.stringify(__arena.session().foes().filter((f) => f.kind === 4).map((f) => [f.x, f.z]))');
  await sleep(1500);
  const t2 = await b.eval('JSON.stringify(__arena.session().foes().filter((f) => f.kind === 4).map((f) => [f.x, f.z]))');
  console.log('boss positions', t1, t2);
  check(t1 !== t2 || t1 === '[]', 'the new host keeps the foes moving (the clock rebase holds)');
  const errs = errorsOf(b);
  check(errs.length === 0, `console is clean ${errs.length ? JSON.stringify(errs).slice(0, 600) : ''}`);
  await b.shot(`${SHOTS}/night-handover.png`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
