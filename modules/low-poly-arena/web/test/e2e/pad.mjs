// A pretend controller in a real page: the menu button starts the match, the sticks move and turn, and the hints name its buttons.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, frames, rig, seated, waitFor } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9461), max: 4 });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const fake = (id) => `(() => {
  const pad = { id: ${JSON.stringify(id)}, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = pad;
  navigator.getGamepads = () => [pad];
  window.__press = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
})()`;
try {
  const p = await r.open('pad', 'u1', 'Ada');
  await seated(p);
  await p.eval(fake('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)'));
  const text = () => p.eval(`document.body.innerText`);
  await waitFor(p, `document.body.innerText.includes('Press Options to play')`, 10000, 50);
  check((await text()).includes('Press Options to play'), 'the start screen names the menu button of a PlayStation pad');
  await p.eval('__press(9, true)');
  await frames(p, 3);
  await p.eval('__press(9, false)');
  const overlayGone = await waitFor(p, `(() => { const s = __arena.session(); return s.playing && !document.body.innerText.includes('Click to play'); })()`, 10000, 50);
  check(overlayGone, 'the menu button starts the match');
  await waitFor(p, '__arena.session().me.alive && __arena.session().me.placed', 10000, 50);
  // A spawn facing a wall would cap the walk, so the walk starts in the open at the east side of the arena.
  await p.eval(`(() => { const h = __arena.session().host; const e = h.ents.get(__arena.session().mySlot); e.body.x = 27.5; e.body.y = 0; e.body.z = 6; e.yaw = Math.PI; e.rc = (e.rc + 1) & 255; })()`);
  await waitFor(p, `Math.hypot(__arena.session().me.body.x - 27.5, __arena.session().me.body.z - 6) < 1 && Math.abs(Math.sin(__arena.session().me.yaw)) < 0.1`, 10000, 50);
  const before = JSON.parse(await p.eval(`JSON.stringify([__arena.session().me.body.x, __arena.session().me.body.z, __arena.session().me.yaw])`));
  const pose = `JSON.stringify([__arena.session().me.body.x, __arena.session().me.body.z, __arena.session().me.yaw])`;
  await p.eval('__pad.axes[1] = -1');
  await waitFor(p, `(() => { const m = __arena.session().me; return Math.hypot(m.body.x - ${before[0]}, m.body.z - ${before[1]}) > 2; })()`, 8000, 50);
  await p.eval('__pad.axes[1] = 0');
  const walked = JSON.parse(await p.eval(`JSON.stringify([__arena.session().me.body.x, __arena.session().me.body.z, __arena.session().me.yaw])`));
  await p.eval('__pad.axes[2] = 1');
  await waitFor(p, `Math.abs(__arena.session().me.yaw - ${walked[2]}) > 0.5`, 8000, 50);
  await p.eval('__pad.axes[2] = 0');
  const after = JSON.parse(await p.eval(pose));
  check(Math.hypot(walked[0] - before[0], walked[1] - before[1]) > 2, 'the left stick walks');
  check(Math.abs(after[2] - walked[2]) > 0.5, `the right stick turns (${(after[2] - walked[2]).toFixed(2)} rad)`);
  const hints = await text();
  check(hints.includes('Fire R2') && hints.includes('Jump Cross'), 'play shows hints with PlayStation names');
  await p.shot(`${SHOTS}/pad-hints-1280x720.png`);
  await p.eval('__press(9, true)');
  await frames(p, 3);
  await p.eval('__press(9, false)');
  await waitFor(p, `document.body.innerText.includes('Paused')`, 5000, 50);
  check((await text()).includes('Paused'), 'the menu button pauses');
  // A page that may not read controllers must not break.
  await p.eval(`navigator.getGamepads = () => { throw new DOMException('not allowed', 'SecurityError'); }`);
  await frames(p, 20);
  check(errorsOf(p).length === 0, `a blocked controller API throws nothing ${JSON.stringify(errorsOf(p)).slice(0, 300)}`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
