// Every button on every screen is on the page, on top and answers a real finger, at phone sizes, framed as the app shows it.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813), extra: ['--disable-site-isolation-trials', '--disable-features=IsolateSandboxedIframes,IsolateOrigins,site-per-process'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
// Buttons that are not reachable by a finger: off the page, or covered by something else.
const BAD = `(() => [...(document.querySelector('.modal.show') ?? document).querySelectorAll('button, input[type=range]')].filter((b) => { const q = b.getBoundingClientRect(); return q.width > 0 && q.height > 0 && getComputedStyle(b).visibility !== 'hidden' && !b.closest('[style*="display: none"]'); }).filter((b) => { b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); const x = q.x + q.width / 2; const y = q.y + q.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true; const t = document.elementFromPoint(x, y); return getComputedStyle(b).pointerEvents === 'none' || !(t && (t === b || b.contains(t))); }).map((b) => (b.textContent || b.getAttribute('aria-label') || b.className).slice(0, 24)))()`;
const CENTRE = (sel) => `(() => { const b = document.querySelector(${JSON.stringify(sel)}); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()`;
try {
  for (const [label, w, h] of [['phone', 390, 844], ['land', 844, 390], ['small', 360, 640]]) {
    const a = await r.open(`touch-${label}`, 'u1', 'Ada', { width: w, height: h, touch: true, frame: true });
    const ev = (x) => a.evalIn('null', x);
    await sleep(3500);
    const bad = async (where) => { const b = await ev(BAD); check(b.length === 0, `${label}: ${where}: every button reachable ${b.join('|')}`); };
    await bad('start');
    for (const [name, id] of [['How to play', 'how'], ['Settings', 'settings'], ['Records', 'records']]) {
      const c = await ev(`(() => { const b = [...document.querySelectorAll('#start button')].find((x) => x.textContent.includes('${name}')); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()`);
      await a.tap(...c);
      await sleep(500);
      check(await ev(`!!document.querySelector('#${id}.show')`), `${label}: tap opens ${name}`);
      await bad(name);
      await a.shot(`${SHOTS}/touch-${label}-${id}.png`);
      const done = await ev(CENTRE(`#${id} [data-back]`));
      await a.tap(...done);
      await sleep(400);
      check(!(await ev(`!!document.querySelector('#${id}.show')`)), `${label}: tap closes ${name}`);
    }
    const race = await ev(`(() => { const b = [...document.querySelectorAll('#start button')].find((x) => x.textContent.includes('Race')); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()`);
    await a.tap(...race);
    await sleep(800);
    check(await ev(`!!document.querySelector('#lobby.show')`), `${label}: tap on Race opens the lobby`);
    await bad('lobby');
    await a.shot(`${SHOTS}/touch-${label}-lobby.png`);
    await ev("__rally.session.sendCmd({ c: 'set', bots: 3, laps: 2 })");
    const go = await ev(`(() => { const b = [...document.querySelectorAll('#lobby button')].find((x) => /Start race|Start/.test(x.textContent)); b.scrollIntoView?.(); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()`);
    await a.tap(...go);
    await sleep(6500);
    check(await ev("__rally.session.phase >= 2 || __rally.session.phase === 1"), `${label}: tap on Start begins the race`);
    await bad('race');
    for (const [cls, key] of [['.tp-b', 'brake'], ['.tp-d', 'drift']]) {
      const c = await ev(CENTRE(cls));
      await a.touchDown(...c);
      await sleep(120);
      check(await ev(`__rally.touchPad.state.${key}`), `${label}: finger holds ${key}`);
      await a.touchUp();
      await sleep(120);
      check(!(await ev(`__rally.touchPad.state.${key}`)), `${label}: lifting releases ${key}`);
    }
    const wheel = await ev("(() => { const q = document.querySelector('.tp-wheel').getBoundingClientRect(); return [q.x, q.y + q.height / 2, q.width]; })()");
    for (const [name, frac, sign] of [['left', 0.1, -1], ['right', 0.9, 1]]) {
      await a.touchDown(wheel[0] + wheel[2] * frac, wheel[1]);
      await sleep(120);
      check(sign * (await ev('__rally.touchPad.state.steer')) > 0.9, `${label}: a finger at the ${name} end of the wheel is full lock`);
      await a.touchUp();
      await sleep(120);
      check((await ev('__rally.touchPad.state.steer')) === 0, `${label}: lifting the finger centres the wheel`);
    }
    await a.touchDown(wheel[0] + wheel[2] * 0.65, wheel[1]);
    await sleep(120);
    const half = await ev('__rally.touchPad.state.steer');
    check(half > 0.2 && half < 0.8, `${label}: a finger part way along steers part way (${half})`);
    await a.touchUp();
    await a.shot(`${SHOTS}/touch-${label}-race.png`);
    check(errorsOf(a).filter((e) => !/nothing|favicon|Permissions policy/.test(e.text)).length === 0, `${label}: console clean ${JSON.stringify(errorsOf(a).filter((e) => !/nothing|favicon|Permissions policy/.test(e.text))).slice(0, 300)}`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
