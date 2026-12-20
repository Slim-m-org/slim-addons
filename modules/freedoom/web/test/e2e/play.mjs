// SPDX-License-Identifier: GPL-2.0-or-later
// Drives the packaged page in headless Chrome under the relay's real page policy: desktop, then phone landscape and portrait.
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

const say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const step = async (name, fn) => {
  try {
    const r = await fn();
    say('ok  ', name, r === undefined ? '' : JSON.stringify(r));
    return r;
  } catch (e) {
    say('FAIL', name, String(e.message).slice(0, 300));
    return undefined;
  }
};
const until = async (page, expr, ms, what) => {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try {
      last = await page.eval(expr);
      if (last) return last;
    } catch { /* page not ready */ }
    await sleep(150);
  }
  throw new Error(`timeout: ${what}`);
};
const state = (page) => page.eval(`(() => { const e = __freedoom.session.engine; const f = document.getElementById('fatal'); return { mode: __freedoom.mode(), tic: e?.state('tic'), gs: e?.state('gamestate'), map: e?.state('map'), health: e?.state('health'), menu: e?.state('menu'), dead: e?.dead, fatal: f.hidden ? '' : f.textContent.slice(0, 600) }; })()`);

const r = await rig();
const t00 = Date.now();
try {
  const page = await r.open('a', 'u1', 'Ada', { width: 1280, height: 720 });
  await step('start screen ready', async () => {
    await until(page, `!!document.getElementById('play') && !document.getElementById('play').disabled`, 60000, 'play enabled');
    await page.shot(`${SHOTS}/01-start.png`);
    return { ms: Date.now() - t00 };
  });
  const t1 = Date.now();
  await step('press Play', async () => {
    await page.eval(`(() => { const b = document.getElementById('play').getBoundingClientRect(); return [b.x, b.y]; })()`);
    const b = JSON.parse(await page.eval(`JSON.stringify(document.getElementById('play').getBoundingClientRect())`));
    await page.click(b.x + b.width / 2, b.y + b.height / 2);
    await until(page, `__freedoom.mode() === 'play'`, 90000, 'mode play');
    return { startMs: Date.now() - t1 };
  });
  await sleep(1500);
  say('state', JSON.stringify(await state(page)));
  await step('first frame', () => page.shot(`${SHOTS}/02-first-frame.png`));
  say('console', JSON.stringify(page.logs.slice(-12)));

  await step('tic rate and frame pacing', async () => {
    const out = await page.eval(`new Promise((done) => {
      const e = __freedoom.session.engine; const t0 = e.state('tic'); const p0 = performance.now(); const d = []; let last = p0;
      const f = (now) => { d.push(now - last); last = now; if (now - p0 < 4000) requestAnimationFrame(f); else done({ tics: e.state('tic') - t0, ms: now - p0, frames: d.length, maxGap: Math.max(...d), meanGap: d.reduce((a, b) => a + b, 0) / d.length }); };
      requestAnimationFrame(f);
    })`);
    out.ticsPerSecond = +(out.tics / (out.ms / 1000)).toFixed(2);
    return out;
  });
  await step('engine tick and paint cost in the real loop', () => page.eval(`new Promise((done) => {
    const e = __freedoom.session.engine; const orig = e.tick; let n = 0; let total = 0; let worst = 0;
    e.tick = (ms) => { const t = performance.now(); orig(ms); const d = performance.now() - t; total += d; n++; worst = Math.max(worst, d); };
    setTimeout(() => { e.tick = orig; done({ ticks: n, msPerTick: +(total / n).toFixed(3), worstMs: +worst.toFixed(2) }); }, 3000);
  })`));

  await step('walk and look', async () => {
    const a = await state(page);
    await page.eval(`document.getElementById('view').focus()`);
    await page.hold('KeyW', 1800);
    await page.hold('ArrowRight', 500);
    await page.hold('KeyW', 900);
    await page.shot(`${SHOTS}/03-moving.png`);
    return { before: a.tic, after: (await state(page)).tic };
  });
  await step('shoot', async () => {
    await page.eval(`(() => { const a = __freedoom.audio; globalThis.__sfx = 0; const o = a.sfxStart; a.sfxStart = (...x) => { globalThis.__sfx++; return o.apply(a, x); }; })()`);
    await page.key('ControlLeft');
    await sleep(250);
    await page.shot(`${SHOTS}/04-shooting.png`);
    await sleep(500);
    await page.key('ControlLeft', 'keyUp');
  });
  await step('mouse turn', async () => {
    await page.click(640, 360);
    await sleep(200);
    await page.mouse('mouseMoved', 700, 360, { button: 'none', movementX: 60 });
    await sleep(300);
    return { locked: await page.eval(`document.pointerLockElement === document.getElementById('view')`) };
  });
  await step('pause with Escape', async () => {
    await page.tap('Escape');
    await sleep(500);
    const a = await state(page);
    await page.shot(`${SHOTS}/05-pause.png`);
    await sleep(800);
    const b = await state(page);
    return { mode: a.mode, ticFrozen: a.tic === b.tic };
  });
  await step('autosave kept in the relay store', () => page.eval(`(async () => { const r = __freedoom.relay; const meta = await r.storeGet('sa'); const info = typeof meta === 'string' ? JSON.parse(meta) : meta; let chars = 0; for (let i = 0; info && i < (info.n); i++) chars += ((await r.storeGet('sa.' + i)) ?? '').length; return { meta, chars }; })()`));
  await step('memory', () => page.eval(`({ jsHeapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), wasmMB: +(__freedoom.session.engine.heap.buffer.byteLength / 1048576).toFixed(1) })`));
  await step('close pause', async () => {
    await page.tap('Escape');
    await sleep(500);
    return { mode: (await state(page)).mode };
  });
  await step('hidden tab pauses and resumes without a burst', async () => {
    await page.eval(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))`);
    const a = await state(page);
    await sleep(4000);
    const b = await state(page);
    await page.eval(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))`);
    await sleep(1000);
    const c = await state(page);
    return { whileHidden: b.tic - a.tic, firstSecondAfter: c.tic - b.tic };
  });
  await step('music and effects reach the audio side', () => page.eval(`(() => { let peak = 0; let sum = 0; let n = 0; for (let c = 0; c < 40; c++) { const m = __freedoom.session.engine.music(4096); for (const v of m) { peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; } } return { effectsStarted: globalThis.__sfx, musicPeak: peak, musicRms: Math.round(Math.sqrt(sum / n)), seconds: +(40 * 4096 / 44100).toFixed(1) }; })()`));
  await step('sound running', () => page.eval(`({ running: __freedoom.audio.running, enabled: __freedoom.audio.enabled })`));
  await step('page errors', () => errorsOf(page));
  await page.close();

  for (const [name, w, h] of [['land', 844, 390], ['port', 390, 844]]) {
    const p = await r.open(`t${name}`, `u${name}`, 'Bea', { width: w, height: h, mobile: true, dpr: 2 });
    await step(`${name} ready`, async () => {
      await until(p, `!!document.getElementById('play') && !document.getElementById('play').disabled`, 60000, 'play');
      await p.shot(`${SHOTS}/10-${name}-start.png`);
    });
    await step(`${name} tap Play`, async () => {
      const b = JSON.parse(await p.eval(`JSON.stringify(document.getElementById('play').getBoundingClientRect())`));
      const x = b.x + b.width / 2;
      const y = b.y + b.height / 2;
      await p.touch('touchStart', [[x, y]]);
      await p.touch('touchEnd', []);
      await until(p, `__freedoom.mode() === 'play'`, 90000, 'mode play');
      await sleep(1500);
      await p.shot(`${SHOTS}/11-${name}-play.png`);
      return { touch: await p.eval(`!document.getElementById('touch').hidden`) };
    });
    await step(`${name} stick, fire, use`, async () => {
      const rect = JSON.parse(await p.eval(`JSON.stringify(document.getElementById('stick').getBoundingClientRect())`));
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      const before = await state(p);
      await p.touch('touchStart', [[cx, cy, 1]]);
      await p.touch('touchMove', [[cx, cy - rect.height * 0.4, 1]]);
      await sleep(1500);
      await p.shot(`${SHOTS}/12-${name}-stick.png`);
      const fire = JSON.parse(await p.eval(`JSON.stringify(document.querySelector('[data-hold=fire]').getBoundingClientRect())`));
      await p.touch('touchStart', [[cx, cy - rect.height * 0.4, 1], [fire.x + fire.width / 2, fire.y + fire.height / 2, 2]]);
      await sleep(400);
      await p.shot(`${SHOTS}/13-${name}-fire.png`);
      await p.touch('touchEnd', []);
      return { before: before.tic, after: (await state(p)).tic };
    });
    await step(`${name} menu button`, async () => {
      const m = JSON.parse(await p.eval(`JSON.stringify(document.getElementById('menubtn').getBoundingClientRect())`));
      await p.touch('touchStart', [[m.x + m.width / 2, m.y + m.height / 2]]);
      await p.touch('touchEnd', []);
      await sleep(600);
      await p.shot(`${SHOTS}/14-${name}-pause.png`);
      return { mode: (await state(p)).mode };
    });
    await step(`${name} errors`, () => errorsOf(p));
    await p.close();
  }
} finally {
  await r.close();
  say('done');
}
