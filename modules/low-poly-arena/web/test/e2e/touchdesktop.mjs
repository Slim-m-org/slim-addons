// The same build on a desktop page with a mouse and keys: no touch pad, the desktop HUD where it was, and the keys still move the player.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9498), size: '1280,720' });
let failed = 0;
const check = (ok, what, extra = '') => {
  console.log(ok ? 'PASS' : 'FAIL', what, extra);
  if (!ok) failed = 1;
};
const until = async (fn, ms = 20000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const v = await fn();
    if (v) return v;
    await sleep(250);
  }
  return false;
};
try {
  const a = await r.open('tdesk', 'ua', 'Ada', { width: 1280, height: 720 });
  await until(() => a.eval('!!globalThis.__arena && __arena.session().ready()'), 40000);
  await sleep(1500);
  await a.eval('__arena.setQuality(1)');
  await a.shot(`${SHOTS}/desktop-menu.png`);
  const play = await a.eval("(() => { const r = document.querySelector('#play').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
  await a.click(...play);
  check(await until(() => a.eval("document.querySelector('#overlay').classList.contains('hidden')"), 8000), 'a mouse click on Play starts the match');
  check(await a.eval("!document.documentElement.classList.contains('touch')"), 'no touch mode on a desktop page');
  check(await a.eval("document.querySelector('#touch').classList.contains('hidden')"), 'the touch pad is hidden');
  check(await a.eval("getComputedStyle(document.querySelector('#eschint')).display !== 'none'"), 'the Esc hint still shows');
  check(await a.eval("document.querySelector('#play').textContent.includes('Click')"), 'the button still says Click to play');
  await until(() => a.eval("document.querySelector('#vitals').getBoundingClientRect().width > 0"), 15000);
  const box = await a.eval("(() => { const v = document.querySelector('#vitals').getBoundingClientRect(); const m = document.querySelector('#ammo').getBoundingClientRect(); return { vl: v.left, vb: innerHeight - v.bottom, ar: innerWidth - m.right, ab: innerHeight - m.bottom }; })()");
  check(Math.abs(box.vl - 22) < 1 && Math.abs(box.vb - 20) < 1 && Math.abs(box.ar - 22) < 1 && Math.abs(box.ab - 20) < 1, 'health and ammo sit where they always did', JSON.stringify(box));
  await sleep(1500);
  const z0 = await a.eval('__arena.session().me.body.z');
  await a.key('KeyW', 'keyDown');
  const moved = await until(async () => Math.abs((await a.eval('__arena.session().me.body.z')) - z0) > 0.5, 20000);
  await a.key('KeyW', 'keyUp');
  check(moved, 'the W key still moves the player', `z ${z0} -> ${await a.eval('__arena.session().me.body.z')}`);
  await a.shot(`${SHOTS}/desktop-play.png`);
  check(errorsOf(a).length === 0, 'console clean', JSON.stringify(errorsOf(a)).slice(0, 400));
} finally { await r.close(); }
process.exit(failed);
