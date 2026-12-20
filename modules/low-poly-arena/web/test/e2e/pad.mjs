// A pretend controller in a real page: the menu button starts the match, the sticks move and turn, and the hints name its buttons.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9461), max: 4 });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const until = async (fn) => { for (let i = 0; i < 40; i++) { if (await fn()) return; await sleep(250); } };
const fake = (id) => `(() => {
  const pad = { id: ${JSON.stringify(id)}, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = pad;
  navigator.getGamepads = () => [pad];
  window.__press = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
})()`;
try {
  const p = await r.open('pad', 'u1', 'Ada');
  await sleep(4500);
  await p.eval(fake('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)'));
  await sleep(600);
  const text = () => p.eval(`document.body.innerText`);
  check((await text()).includes('Press Options to play'), 'the start screen names the menu button of a PlayStation pad');
  await p.eval('__press(9, true)');
  await sleep(300);
  await p.eval('__press(9, false)');
  await sleep(3500);
  const overlayGone = await p.eval(`(() => { const s = __arena.session(); return s.playing && !document.body.innerText.includes('Click to play'); })()`);
  check(overlayGone, 'the menu button starts the match');
  await until(() => p.eval('__arena.session().me.alive && __arena.session().me.placed'));
  const before = JSON.parse(await p.eval(`JSON.stringify([__arena.session().me.body.x, __arena.session().me.body.z, __arena.session().me.yaw])`));
  await p.eval('__pad.axes[1] = -1');
  await sleep(1500);
  await p.eval('__pad.axes[1] = 0');
  const walked = JSON.parse(await p.eval(`JSON.stringify([__arena.session().me.body.x, __arena.session().me.body.z, __arena.session().me.yaw])`));
  await p.eval('__pad.axes[2] = 1');
  await sleep(1500);
  await p.eval('__pad.axes[2] = 0');
  const after = JSON.parse(await p.eval(`JSON.stringify([__arena.session().me.body.x, __arena.session().me.body.z, __arena.session().me.yaw])`));
  check(Math.hypot(walked[0] - before[0], walked[1] - before[1]) > 2, 'the left stick walks');
  check(Math.abs(after[2] - walked[2]) > 0.5, `the right stick turns (${(after[2] - walked[2]).toFixed(2)} rad)`);
  const hints = await text();
  check(hints.includes('Fire R2') && hints.includes('Jump Cross'), 'play shows hints with PlayStation names');
  await p.shot(`${SHOTS}/pad-hints-1280x720.png`);
  await p.eval('__press(9, true)');
  await sleep(300);
  await p.eval('__press(9, false)');
  await sleep(800);
  check((await text()).includes('Paused'), 'the menu button pauses');
  // A page that may not read controllers must not break.
  await p.eval(`navigator.getGamepads = () => { throw new DOMException('not allowed', 'SecurityError'); }`);
  await sleep(800);
  check(errorsOf(p).length === 0, `a blocked controller API throws nothing ${JSON.stringify(errorsOf(p)).slice(0, 300)}`);
} finally { await r.close(); }
process.exitCode = failed ? 1 : 0;
