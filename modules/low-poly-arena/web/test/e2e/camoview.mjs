// A camo on the gun in hand and on the gun another player holds, seen in the running game.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const until = async (page, expr, ms = 60000) => { for (let t = 0; t < ms; t += 250) { if (await page.eval(`!!(${expr})`)) return true; await sleep(250); } return false; };
const openMenu = (page) => page.eval(`document.querySelector('.camos').open = true`);
const card = (name) => `[...document.querySelectorAll('.camocard')].find((b) => b.querySelector('b').textContent === '${name}')`;
try {
  const ada = await r.open('view', 'u1', 'Ada', { width: 800, height: 450 });
  const bea = await r.open('view', 'u2', 'Bea', { width: 800, height: 450 });
  await until(ada, 'document.querySelectorAll(".camocard").length === 21', 60000);
  await openMenu(ada);
  await ada.eval('(() => { const c = __arena.career(); for (let i = 0; i < 700; i++) c.stats.kill(false, false, 0); c.save(performance.now(), true); })()');
  check(await until(ada, `!(${card('Ember')}).classList.contains('locked')`), 'kills unlock a camo');
  await ada.eval(`(${card('Ember')}).click()`);
  check(await until(ada, '__arena.session().camo === 6'), 'Ember is picked');
  await ada.eval('__arena.start()');
  await bea.eval('__arena.start()');
  const slot = `__arena.session().scoreboard().find((r) => r.name === 'Ada')?.slot`;
  check(await until(bea, `${slot} !== undefined && __arena.session().views().some((v) => v.slot === ${slot} && !v.watching && v.alive)`), 'Bea sees Ada in the game');
  await until(ada, '__arena.session().me.alive && __arena.session().me.placed');
  await sleep(1500);
  await ada.shot(`${SHOTS}/camoview-hand.png`);
  const at = await bea.eval(`(() => { const v = __arena.session().views().find((x) => x.slot === ${slot}); return { x: v.x, y: v.y, z: v.z, yaw: v.yaw }; })()`);
  const cx = at.x - Math.sin(at.yaw) * 1.7 + Math.cos(at.yaw) * 0.6;
  const cz = at.z - Math.cos(at.yaw) * 1.7 - Math.sin(at.yaw) * 0.6;
  const yaw = Math.atan2(-(at.x - cx), -(at.z - cz));
  await bea.eval(`__arena.camera({ x: ${cx}, y: ${at.y + 1.4}, z: ${cz}, yaw: ${yaw}, pitch: -0.12 })`);
  await sleep(2500);
  await bea.shot(`${SHOTS}/camoview-third.png`);
  check(await bea.eval('__arena.renderer().chars.painted.size') > 0, 'Bea draws a painted gun for Ada');
  await ada.eval(`(${card('None')}).click()`);
  check(await until(ada, '__arena.session().camo === 0'), 'None takes it off');
  check(await until(bea, `__arena.session().camoOf(${slot}) === 0`), 'and the room sees that');
  for (const p of [ada, bea]) check(errorsOf(p).length === 0, `${p.name} console is clean`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
