// A phone, portrait and landscape, driven only by real touch events: menus, the lobby pickers, hop, dash and steering together.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const rectOf = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; })()`);
const touch = (p, type, points) => p.send('Input.dispatchTouchEvent', { type, touchPoints: points });

async function tap(p, sel) {
  const r = await rectOf(p, sel);
  if (!r) return false;
  const hit = await p.eval(`(() => { const t = document.elementFromPoint(${r.x}, ${r.y}); const e = document.querySelector('${sel}'); return t === e || e.contains(t) ? 'ok' : (t && (t.id || t.className || t.tagName)); })()`);
  if (hit !== 'ok') console.log(`covered: ${sel} at ${Math.round(r.x)},${Math.round(r.y)} by ${hit}`);
  await touch(p, 'touchStart', [{ x: r.x, y: r.y, id: 7 }]);
  await sleep(40);
  await touch(p, 'touchEnd', []);
  await sleep(260);
  return true;
}

const mine = (p) => p.eval('(() => { const f = __bay.frame(); const me = __bay.session.me(); const b = f.boats.find((q) => q.slot === me.slot); return { y: b.y, alive: b.alive, z: b.z, hopCd: b.hopCd, dashCd: b.dashCd, vx: b.vx, vy: b.vy }; })()');

async function until(fn, ms = 1500) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(40); }
  return fn();
}
const setting = (p, key, v) => until(async () => (await p.eval(`__bay.state().settings.${key}`)) === v);
const airborne = async (p) => { let best = null; await until(async () => { best = await mine(p); return best.z > 0.2; }, 900); return best; };

const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2);
const boxOf = `(s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); }`;
const hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

// The page's buttons sit where the layout says, no HUD block is under a finger, and the arena fills the screen.
async function touchLayout(p, label) {
  const dom = await p.eval(`(() => { const R = ${boxOf}; return { use: R('#tuse'), hop: R('#thop'), dash: R('#tdash'), top: R('.topbar') }; })()`);
  const lay = await p.eval(`(() => { const l = __bay.renderer.layoutNow; const q = (r) => [r.x, r.y, r.w, r.h].map(Math.round); const a = __bay.renderer.arenaNow; const half = l.rot ? [a.half[1], a.half[0]] : a.half; return { buttons: l.buttons.map(q), top: q(l.topbar), blocks: [l.score, l.info, l.band, l.bars, l.chips].map(q), fill: Math.max(2 * half[0] * l.cam.s / l.w, 2 * half[1] * l.cam.s / l.h) }; })()`);
  check(near(dom.use, lay.buttons[0]) && near(dom.hop, lay.buttons[1]) && near(dom.dash, lay.buttons[2]), `${label}: the touch buttons sit where the layout puts them (${JSON.stringify([dom.use, dom.hop, dom.dash])} vs ${JSON.stringify(lay.buttons)})`);
  check(near(dom.top, lay.top), `${label}: the top bar sits where the layout puts it (${JSON.stringify(dom.top)} vs ${JSON.stringify(lay.top)})`);
  const under = lay.blocks.filter((b) => b[2] > 0 && [dom.use, dom.hop, dom.dash, dom.top].some((d) => hit(b, d)));
  check(under.length === 0, `${label}: no HUD block is under a button ${JSON.stringify(under)}`);
  check(lay.fill >= 0.65, `${label}: the arena fills ${(lay.fill * 100).toFixed(0)}% of the limiting side`);
}

const sizes = { phone: [390, 844], land: [844, 390] };
const r = await rig({ port: Number(process.env.PORT ?? 8815) });
try {
  for (const [label, [w, h]] of Object.entries(sizes)) {
    const a = await r.open(`mobile-${label}`, 'u1', 'Ada', { width: w, height: h });
    await a.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const friend = await r.open(`mobile-${label}`, 'u2', 'Bea', { width: 390, height: 844 });
    await sleep(2400);
    check(await tap(a, '[data-act=play]'), `${label}: Play is tappable`);
    await tap(friend, '[data-act=play]');
    await until(() => a.eval('__bay.state() && __bay.state().members.length >= 2'), 8000);
    await a.eval(`__bay.session.command({ c: 'set', bots: 0 })`);
    await sleep(700);
    check(await a.eval(`document.getElementById('lobby') && !document.getElementById('lobby').classList.contains('hidden')`), `${label}: a tap on Play opens the lobby`);
    await tap(a, '#lobby [data-act=mode][data-v="1"]');
    check(await setting(a, 'mode', 1), `${label}: tapping Teams picks teams`);
    await tap(a, '#lobby [data-act=arena][data-v="7"]');
    check(await setting(a, 'arena', 7), `${label}: tapping Rapids picks the rapids`);
    await tap(a, '#lobby [data-act=mod][data-v="2"]');
    check(await setting(a, 'mod', 2), `${label}: tapping Gale picks the gale`);
    await tap(a, '#lobby [data-act=mode][data-v="0"]');
    await tap(a, '#lobby [data-act=arena][data-v="0"]');
    await tap(a, '#lobby [data-act=mod][data-v="0"]');
    await a.shot(`${SHOTS}/mobile-${label}-lobby.png`);
    await tap(a, '#lobby [data-act=start]');
    await sleep(4300);
    check(await a.eval('__bay.state().ph') === 2, `${label}: a tap on Start begins the round`);
    await a.shot(`${SHOTS}/mobile-${label}-play.png`);

    await touchLayout(a, label);
    const before = await mine(a);
    check(await tap(a, '#thop'), `${label}: the Hop button exists`);
    const up = await airborne(a);
    check(up.z > 0.2 && up.hopCd > 0.5, `${label}: a tap on Hop lifts the boat (z ${up.z.toFixed(2)}, cooldown ${up.hopCd.toFixed(2)})`);
    await a.shot(`${SHOTS}/mobile-${label}-hop.png`);
    await sleep(1500);
    await tap(a, '#tdash');
    await until(async () => (await mine(a)).dashCd > 1, 600);
    check((await mine(a)).dashCd > 1 && before.dashCd === 0, `${label}: a tap on Dash dashes`);

    const s = await rectOf(a, '#thop');
    const toward = (await mine(a)).y > 0 ? -50 : 50;
    await touch(a, 'touchStart', [{ x: 80, y: h * 0.5, id: 1 }]);
    await touch(a, 'touchMove', [{ x: 80, y: h * 0.5 + toward, id: 1 }]);
    let steered = await mine(a);
    await until(async () => { steered = await mine(a); return Math.hypot(steered.vx, steered.vy) > 3; }, 1200);
    check(Math.hypot(steered.vx, steered.vy) > 3, `${label}: dragging on the left steers (${Math.hypot(steered.vx, steered.vy).toFixed(1)})`);
    await touch(a, 'touchEnd', []);
    await sleep(1500);
    const there = { x: 80, y: h * 0.5 };
    await touch(a, 'touchStart', [{ ...there, id: 1 }]);
    await touch(a, 'touchMove', [{ x: 80, y: h * 0.5 + 12, id: 1 }]);
    await sleep(100);
    await touch(a, 'touchStart', [{ x: 80, y: h * 0.5 + 12, id: 1 }, { x: s.x, y: s.y, id: 2 }]);
    await sleep(40);
    await touch(a, 'touchEnd', [{ x: 80, y: h * 0.5 + 12, id: 1 }]);
    const both = await airborne(a);
    check(both.z > 0.1, `${label}: hop works while a finger holds the stick (z ${both.z.toFixed(2)}, cooldown ${both.hopCd.toFixed(2)}, alive ${both.alive})`);
    await touch(a, 'touchEnd', []);
    check(errorsOf(a).length === 0, `${label}: console is clean ${JSON.stringify(errorsOf(a)).slice(0, 300)}`);
    await friend.close();
    await a.close();
  }
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
