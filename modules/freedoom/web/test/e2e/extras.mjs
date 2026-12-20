// SPDX-License-Identifier: GPL-2.0-or-later
// More of the packaged page: your own WAD, continue from the level-start save, load from the menu, the mouse, and a soak.
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

const WAD = process.env.CUSTOM_WAD;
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
  while (Date.now() < end) {
    try {
      if (await page.eval(expr)) return true;
    } catch { /* page not ready */ }
    await sleep(150);
  }
  throw new Error(`timeout: ${what}`);
};
const state = (page) => page.eval(`(() => { const e = __freedoom.session.engine; return { mode: __freedoom.mode(), tic: e?.state('tic'), map: e?.state('map'), health: e?.state('health'), dead: e?.dead }; })()`);
const play = async (page) => {
  await until(page, `!!document.getElementById('play') && !document.getElementById('play').disabled`, 60000, 'play enabled');
  const b = JSON.parse(await page.eval(`JSON.stringify(document.getElementById('play').getBoundingClientRect())`));
  await page.click(b.x + b.width / 2, b.y + b.height / 2);
  await until(page, `__freedoom.mode() === 'play'`, 60000, 'mode play');
};
const canvasHash = (page) => page.eval(`(() => { const c = document.getElementById('view'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; })()`);

const r = await rig();
try {
  const first = await r.open('x', 'u9', 'Cy', { width: 1280, height: 720 });
  await step('first visit with the bundled game makes the level-start save', async () => {
    await play(first);
    await sleep(3000);
    await first.close();
  });
  const a = await r.open('y', 'u8', 'Di', { width: 1280, height: 720 });
  await step('your own WAD: pick, list levels, play', async () => {
    await until(a, `!!document.getElementById('play') && !document.getElementById('play').disabled`, 60000, 'ready');
    const doc = await a.send('DOM.getDocument', {});
    const n = await a.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#file' });
    await a.send('DOM.setFileInputFiles', { nodeId: n.nodeId, files: [WAD] });
    await until(a, `document.getElementById('unpick') && !document.getElementById('unpick').hidden`, 20000, 'custom accepted');
    const info = await a.eval(`({ title: document.getElementById('levels-title').textContent, levels: document.getElementById('levels').children.length, note: document.getElementById('wad-note').textContent.slice(0, 160) })`);
    await a.shot(`${SHOTS}/20-custom-start.png`);
    await play(a);
    await sleep(1500);
    await a.shot(`${SHOTS}/21-custom-play.png`);
    return { ...info, state: await state(a) };
  });
  await step('mouse turn changes the view', async () => {
    await a.click(640, 360);
    await sleep(300);
    const before = await canvasHash(a);
    await a.mouse('mouseMoved', 700, 360, { button: 'none', movementX: 120 });
    await sleep(400);
    return { changed: before !== (await canvasHash(a)), locked: await a.eval(`document.pointerLockElement === document.getElementById('view')`) };
  });
  await step('soak: walk and turn for 60 s', async () => {
    const m0 = await a.eval(`__freedoom.session.engine.heap.buffer.byteLength`);
    const t0 = (await state(a)).tic;
    const t = Date.now();
    for (let i = 0; i < 12; i++) {
      await a.key('KeyW');
      await a.hold('ArrowRight', 700);
      await a.hold('ArrowLeft', 300);
      await sleep(4000);
      await a.key('KeyW', 'keyUp');
    }
    const s = await state(a);
    return { seconds: Math.round((Date.now() - t) / 1000), tics: s.tic - t0, wasmGrewBytes: (await a.eval(`__freedoom.session.engine.heap.buffer.byteLength`)) - m0, dead: s.dead, health: s.health };
  });
  await a.close();

  const b = await r.open('x', 'u9', 'Cy', { width: 1280, height: 720 });
  await step('continue from the level-start save in a new visit', async () => {
    await until(b, `!!document.getElementById('continue') && !document.getElementById('continue').hidden`, 60000, 'continue shown');
    const text = await b.eval(`document.getElementById('continue').textContent`);
    await b.shot(`${SHOTS}/22-continue.png`);
    const rect = JSON.parse(await b.eval(`JSON.stringify(document.getElementById('continue').getBoundingClientRect())`));
    await b.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await until(b, `__freedoom.mode() === 'play'`, 60000, 'mode play');
    await sleep(2000);
    await b.shot(`${SHOTS}/23-continued.png`);
    return { text, state: await state(b) };
  });
  await step('manual save then load from the pause menu', async () => {
    await b.eval(`document.getElementById('view').focus()`);
    await b.hold('KeyW', 1200);
    await b.tap('Escape');
    await sleep(500);
    const clickText = async (label) => b.eval(`(() => { const x = [...document.querySelectorAll('#slots button')].find((e) => e.textContent.trim() === '${label}' && !e.disabled); if (!x) return false; x.click(); return true; })()`);
    const saved = await clickText('Save');
    await sleep(1500);
    const text = await b.eval(`document.getElementById('slots').textContent.replace(/\\s+/g, ' ')`);
    await b.shot(`${SHOTS}/24-saved.png`);
    const loaded = await b.eval(`(() => { const x = [...document.querySelectorAll('#slots button')].filter((e) => e.textContent.trim() === 'Load' && !e.disabled).at(-1); if (!x) return false; x.click(); return true; })()`);
    await sleep(1500);
    return { saved, loaded, text, mode: (await state(b)).mode, dead: (await state(b)).dead };
  });
  await step('page errors', () => errorsOf(b));
} finally {
  await r.close();
  say('done');
}
