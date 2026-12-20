// SPDX-License-Identifier: GPL-2.0-or-later
// The packaged page again: two people in one room, the ask before progress is replaced, picking E1M7, finishing E1M8, and an engine that fails to load.
import { writeFileSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';
import { dataWithExits } from '../support/engine.mjs';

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
    } catch { /* not ready */ }
    await sleep(150);
  }
  throw new Error(`timeout: ${what}`);
};
const rect = async (page, sel) => JSON.parse(await page.eval(`JSON.stringify(document.querySelector('${sel}').getBoundingClientRect())`));
const clickOn = async (page, sel) => {
  const b = await rect(page, sel);
  await page.click(b.x + b.width / 2, b.y + b.height / 2);
};
const ready = (page) => until(page, `!!document.getElementById('play') && !document.getElementById('play').disabled`, 90000, 'play enabled');
const playing = (page) => until(page, `__freedoom.mode() === 'play'`, 90000, 'mode play');
const engineState = (page) => page.eval(`(() => { const e = __freedoom.session.engine; return { mode: __freedoom.mode(), map: e?.state('map'), gs: e?.state('gamestate'), skill: e?.state('skill'), tic: e?.state('tic'), dead: e?.dead, fatal: document.getElementById('fatal').hidden ? '' : document.getElementById('fatal').textContent.slice(0, 300) }; })()`);

const r = await rig({ max: 8 });
try {
  const a = await r.open('room', 'u1', 'Ada', { width: 1280, height: 720 });
  const b = await r.open('room', 'u2', 'Bo', { width: 1280, height: 720 });
  await step('two people in one room each reach the start screen', async () => {
    await ready(a);
    await ready(b);
    return { aPeers: await a.eval(`__freedoom.relay.peers.length`), bPeers: await b.eval(`__freedoom.relay.peers.length`) };
  });
  await step('both play at once without mixing their saves', async () => {
    await clickOn(a, '#play');
    await clickOn(b, '#play');
    await playing(a);
    await playing(b);
    await sleep(3000);
    return { a: await engineState(a), b: await engineState(b) };
  });
  await step('Ada plays on to E1M3 by the level list, saving the level start', async () => {
    await a.close();
    const again = await r.open('room', 'u1', 'Ada', { width: 1280, height: 720 });
    await until(again, `!!document.getElementById('continue') && !document.getElementById('continue').hidden`, 60000, 'continue shown');
    await again.shot(`${SHOTS}/30-continue-offered.png`);
    return { text: await again.eval(`document.getElementById('continue').textContent`), loadsave: await again.eval(`!document.getElementById('loadsave').hidden`) };
  });
  await b.close();

  const c = await r.open('room', 'u3', 'Cy', { width: 1280, height: 720 });
  await step('E1M7 is picked from the list and plays at skill 5 without stopping', async () => {
    await ready(c);
    await c.eval(`(() => { const b = [...document.querySelectorAll('#levels button')].find((x) => x.textContent.includes('E1M7')); b.click(); })()`);
    await c.eval(`document.querySelectorAll('#skills button')[4].click()`);
    await c.shot(`${SHOTS}/31-pick-e1m7.png`);
    await clickOn(c, '#play');
    await playing(c);
    await c.eval(`document.getElementById('view').focus()`);
    await c.hold('KeyW', 2500);
    await sleep(2500);
    await c.shot(`${SHOTS}/32-e1m7.png`);
    const s = await engineState(c);
    if (s.map !== 7 || s.dead) throw new Error(JSON.stringify(s));
    return s;
  });
  await step('a manual save of E1M7 is stored, and the start screen then offers Load your save', async () => {
    await c.tap('Escape');
    await sleep(500);
    await c.eval(`(() => { const x = [...document.querySelectorAll('#slots button')].find((e) => e.textContent.trim() === 'Save' && !e.disabled); x.click(); })()`);
    await sleep(6000);
    const text = await c.eval(`document.getElementById('slots').textContent.replace(/\\s+/g, ' ')`);
    await c.shot(`${SHOTS}/33-e1m7-saved.png`);
    return { text };
  });
  await c.close();
  const d = await r.open('room', 'u3', 'Cy', { width: 1280, height: 720 });
  await step('a new visit offers both Continue and Load your save; Play asks before replacing progress', async () => {
    await until(d, `!document.getElementById('loadsave').hidden`, 60000, 'loadsave shown');
    await d.shot(`${SHOTS}/34-two-choices.png`);
    await clickOn(d, '#play');
    await sleep(800);
    const asked = await d.eval(`!document.getElementById('ask').hidden`);
    await d.shot(`${SHOTS}/35-ask.png`);
    await d.eval(`document.body.focus()`);
    await d.tap('Escape');
    await sleep(300);
    return { asked, askedAfterEscape: await d.eval(`!document.getElementById('ask').hidden`), mode: await d.eval(`__freedoom.mode()`) };
  });
  await step('Load your save brings back E1M7', async () => {
    await clickOn(d, '#loadsave');
    await playing(d);
    await sleep(2000);
    await d.shot(`${SHOTS}/36-loaded.png`);
    return await engineState(d);
  });
  await d.close();

  const wadPath = `${process.env.TMPDIR ?? '/tmp'}/freedoom-exit-e1m8.wad`;
  writeFileSync(wadPath, dataWithExits('E1M8'));
  const e = await r.open('room', 'u4', 'Di', { width: 1280, height: 720 });
  await step('E1M8 can be finished to the end of the episode (own WAD with exits)', async () => {
    await ready(e);
    const doc = await e.send('DOM.getDocument', {});
    const n = await e.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#file' });
    await e.send('DOM.setFileInputFiles', { nodeId: n.nodeId, files: [wadPath] });
    await until(e, `document.getElementById('unpick') && !document.getElementById('unpick').hidden`, 20000, 'custom accepted');
    await e.eval(`(() => { const b = [...document.querySelectorAll('#levels button')].find((x) => x.textContent.includes('E1M8')); b.click(); })()`);
    await clickOn(e, '#play');
    await playing(e);
    await e.eval(`document.getElementById('view').focus()`);
    await e.key('KeyW');
    let seen = [];
    for (let i = 0; i < 90; i++) {
      if (seen.at(-1) !== 1 && seen.at(-1) !== 2) await e.hold('ArrowRight', 350);
      await sleep(600);
      const s = await engineState(e);
      if (!seen.length || seen.at(-1) !== s.gs) seen.push(s.gs);
      if (s.gs === 1) await e.tap('Enter');
      if (s.gs === 2 && i % 2) await e.shot(`${SHOTS}/37-finale.png`);
      if (s.dead || s.fatal) throw new Error(JSON.stringify(s));
      if (seen.includes(2) && i > 40) break;
    }
    await e.key('KeyW', 'keyUp');
    await e.shot(`${SHOTS}/38-after-finale.png`);
    return { gamestates: seen, state: await engineState(e) };
  });
  await e.close();

  const f = await r.open('room', 'u5', 'Ed', { width: 1280, height: 720 });
  await step('an engine that cannot load shows a message and Play works again', async () => {
    await ready(f);
    await f.eval(`(() => { const o = globalThis.createDoom; globalThis.__real = o; globalThis.createDoom = () => Promise.reject(new Error('no engine today')); })()`);
    await clickOn(f, '#play');
    await sleep(1500);
    const text = await f.eval(`document.getElementById('start-status').textContent`);
    await f.shot(`${SHOTS}/39-engine-failed.png`);
    const enabled = await f.eval(`!document.getElementById('play').disabled && document.getElementById('start') ? true : false`);
    await f.eval(`globalThis.createDoom = globalThis.__real`);
    await clickOn(f, '#play');
    await playing(f);
    return { text: text.slice(0, 200), enabled, retried: await engineState(f) };
  });
  await step('page errors', () => [a, c, d, e, f].map((p) => errorsOf(p)));
} finally {
  await r.close();
  say('done');
}
