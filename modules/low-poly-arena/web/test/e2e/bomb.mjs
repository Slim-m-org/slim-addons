// Bomb 5v5 with bots: the buy phase and menu, a plant or defuse, a round end and the money it pays, the board and the map.
// GPU=1 draws with the machine's graphics card. SHOTS picks the folder for the pictures; PHONE=0 skips the small screen pass; MAP=6 plays Kestrel Junction instead of Quarry Gate.
import { mkdirSync } from 'node:fs';
import { AUTOPLAY, SHOTS, errorsOf, frames, rig, seated, waitFor } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const S = '__arena.session()';
const frame = (p) => p.eval(`JSON.stringify(${S}.rounds)`).then((t) => JSON.parse(t));
const myKit = async (p) => {
  const [f, slot] = [await frame(p), await p.eval(`${S}.mySlot`)];
  return f?.k.find((k) => k.slot === slot)?.kit ?? null;
};
const aim = (from, to) => ({ x: from[0], y: from[1], z: from[2], yaw: Math.atan2(-(to[0] - from[0]), -(to[2] - from[2])), pitch: Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2])) });
// Pins run inside the host step, before and after it, so a tick under load never sees the body away from its spot.
const HOOK = `window.hookStep = (h, pin) => { const orig = h.step; h.step = function (dt) { pin(); const r = orig.call(this, dt); pin(); return r; }; return () => { h.step = orig; }; }`;
const MAP = Number(process.env.MAP ?? 5);
const TAG = MAP === 5 ? '' : `-m${MAP}`;
// Per map: where the charge goes down on site A, where the camera watches it from, and the views of the map.
const PLACES = {
  5: {
    name: 'Quarry Gate', plant: [-28, -26], watch: [-22, 4, -20],
    views: {
      'map-overview': [[0, 62, 46], [0, 0, -8]],
      'map-site-a': [[-21, 9, -13], [-30, 0, -28]],
      'map-site-b': [[21, 9, -13], [30, 0, -28]],
      'map-mid': [[0, 2.2, 22], [0, 1.4, -20]],
      'map-a-long': [[-33, 2.2, 24], [-31, 1.5, -10]],
    },
  },
  6: {
    name: 'Kestrel Junction', plant: [-54, -51], watch: [-44, 5, -42],
    views: {
      'map-overview': [[0, 96, 74], [0, 0, -8]],
      'map-site-a': [[-36, 22, -24], [-56, 0, -52]],
      'map-site-b': [[50, 1.7, -39.5], [60, 0.5, -52]],
      'map-mid': [[0, 1.7, 26], [0, 2.4, 8]],
      'map-a-long': [[-61, 1.7, 24], [-61, 1.5, -20]],
      'map-signal-box': [[-29.6, 4.6, -35], [-42, 4.3, -39]],
    },
  },
};
const PLACE = PLACES[MAP];
const VIEWS = PLACE.views;

async function joinBomb(p, playing = true) {
  await p.eval('navigator.getGamepads = () => []');
  await seated(p);
  await p.eval(`${S}.setOption('mode', 4); ${S}.setOption('bots', 1)`);
  await waitFor(p, `${S}.mode === 4 && ${S}.world.id === 5`, 15000, 50);
  if (MAP !== 5) {
    await p.eval(`${S}.setOption('map', ${MAP})`);
    await waitFor(p, `${S}.mode === 4 && ${S}.world.id === ${MAP}`, 15000, 50);
  }
  if (playing) await p.eval('__arena.start(); __arena.setQuality(2)');
  return waitFor(p, `${S}.rounds && ${S}.rounds.ph === 1 && ${S}.me.alive`, 20000);
}

try {
  const p = await r.open('bomb', 'u1', 'Ada');
  check(await joinBomb(p), 'a 5v5 round starts in the buy phase with this player alive');
  check(await p.eval(`${S}.world.id`) === MAP, `the mode plays on ${PLACE.name}`);
  const sides = `JSON.stringify(${S}.scoreboard())`;
  await waitFor(p, `[0, 1].every((t) => JSON.parse(${sides}).filter((x) => x.team === t && !x.watching).length === 5)`, 15000, 50);
  const rows = JSON.parse(await p.eval(sides));
  check([0, 1].every((t) => rows.filter((x) => x.team === t && !x.watching).length === 5), `five a side: ${rows.map((x) => x.team).join('')}`);
  await frames(p, 10);
  await p.shot(`${SHOTS}/bomb${TAG}-hud-buy-1280.png`);

  const before = (await myKit(p)).money;
  await p.eval("document.querySelector('.bz-buybtn').click()");
  await waitFor(p, "!document.querySelector('.bz-buy').hidden", 5000, 50);
  check(await p.eval("!document.querySelector('.bz-buy').hidden"), 'the buy button opens the menu');
  await p.shot(`${SHOTS}/bomb${TAG}-buymenu-1280.png`);
  await p.eval("document.querySelector('.bz-item[data-item=\"0\"]').click()");
  await waitFor(p, `${S}.rounds.k.find((k) => k.slot === ${S}.mySlot)?.kit.sec === 12`, 5000, 50);
  const after = await myKit(p);
  check(after.money === before - 600 && after.sec === 12, `buying the sidearm takes $600: ${before} -> ${after.money}`);
  await p.shot(`${SHOTS}/bomb${TAG}-buymenu-bought-1280.png`);
  await p.eval("document.querySelector('.bz-buy .ui-btn').click()");
  await waitFor(p, "document.querySelector('.bz-buy').hidden", 5000, 50);
  check(await p.eval("document.querySelector('.bz-buy').hidden"), 'close shuts the menu');

  await p.eval('__arena.showScore(true)');
  await frames(p, 10);
  await p.shot(`${SHOTS}/bomb-board-1280.png`);
  await p.eval('__arena.showScore(false)');

  check(await waitFor(p, `${S}.rounds.ph === 2`, 15000), 'the round goes live after the buy phase');
  await p.eval(AUTOPLAY);
  const money0 = (await myKit(p)).money;
  let sawWork = false;
  let sawPlant = false;
  let ended = null;
  const deadline = Date.now() + 200000;
  while (Date.now() < deadline && !ended) {
    const f = await frame(p);
    if (f.wk && !sawWork) {
      sawWork = true;
      await p.shot(`${SHOTS}/bomb-work-1280.png`);
    }
    if (f.ph === 3 && !sawPlant) {
      sawPlant = true;
      await frames(p, 10);
      await p.shot(`${SHOTS}/bomb-planted-1280.png`);
    }
    if (f.ph === 4) ended = f.end;
    if (!(await p.eval(`${S}.me.alive`)) && !(await p.eval('window.__shotDead'))) {
      await p.eval('window.__shotDead = 1');
      await frames(p, 20);
      await p.shot(`${SHOTS}/bomb-spectate-1280.png`);
    }
    await frames(p, 8);
  }
  check(ended !== null, `a round ends: ${JSON.stringify(ended)}`);
  console.log('plant seen', sawPlant, 'work seen', sawWork);
  await frames(p, 10);
  await p.shot(`${SHOTS}/bomb-roundend-1280.png`);
  const money1 = (await myKit(p)).money;
  check(money1 > money0, `the round pays: ${money0} -> ${money1}`);
  check(await waitFor(p, `${S}.rounds.ph === 1 && ${S}.rounds.r === 2`, 9000), 'the next round starts with a buy phase');
  await p.eval('__arena.showScore(true)');
  await frames(p, 10);
  await p.shot(`${SHOTS}/bomb${TAG}-board-round2-1280.png`);
  await p.eval('__arena.showScore(false)');

  // Plant and defuse by hand on the host with bots, whose use key the host never hears go up, so both are seen whatever the round did.
  const hostSide = await p.eval(`(() => { const m = ${S}.host.ext.bomb; const me = ${S}.host.ents.get(${S}.mySlot); return m.sideOfEnt(me); })()`);
  console.log('this player is on side', hostSide);
  await p.eval(`(() => { const m = ${S}.host.ext.bomb; for (const e of ${S}.host.ents.values()) e.protectUntil = 1e15; m.leftMs = 50; })()`);
  await waitFor(p, `${S}.rounds.ph === 2`, 3000);
  await p.eval(HOOK);
  await p.eval(`(() => {
    const h = ${S}.host; const m = h.ext.bomb; const c = [...h.ents.values()].find((e) => e.alive && e.kind === 1 && m.sideOfEnt(e) === 0);
    m.carrier = c.slot; window.__planter = c.slot;
    const pin = () => { const e = h.ents.get(window.__planter); e.body.x = ${PLACE.plant[0]}; e.body.z = ${PLACE.plant[1]}; e.body.y = 0; e.body.vx = 0; e.body.vz = 0; e.body.onGround = true; m.using.add(e.slot); };
    window.__unhook = hookStep(h, pin);
  })()`);
  const planted = await waitFor(p, `${S}.rounds.ph === 3`, 6000);
  await p.eval('window.__unhook()');
  check(planted && (await p.eval(`${S}.host.ext.bomb.planted?.site`)) === 0, 'a charge goes down on site A');
  if (!planted) throw new Error('no charge planted on site A');
  await p.eval(`__arena.camera(${JSON.stringify(aim(PLACE.watch, [PLACE.plant[0], 0.5, PLACE.plant[1]]))})`);
  await frames(p, 12);
  await p.shot(`${SHOTS}/bomb${TAG}-charge-1280.png`);
  await p.eval('__arena.camera(null)');
  await p.eval(`(() => {
    const h = ${S}.host; const m = h.ext.bomb; const d = [...h.ents.values()].find((e) => e.alive && e.kind === 1 && m.sideOfEnt(e) === 1);
    const pin = () => { d.body.x = m.planted.x + 0.5; d.body.z = m.planted.z; d.body.y = 0; d.body.vx = 0; d.body.vz = 0; d.body.onGround = true; m.using.add(d.slot); };
    window.__unhook = hookStep(h, pin);
  })()`);
  const defused = await waitFor(p, `${S}.rounds.ph === 4 && JSON.stringify(${S}.rounds.end)`, 13000);
  await p.eval('window.__unhook()');
  check(defused && JSON.parse(defused)[1] === 2, `the charge is defused: ${defused}`);
  await p.shot(`${SHOTS}/bomb${TAG}-defused-1280.png`);

  await p.eval('clearInterval(window.__ap); __arena.setInput(null)');
  for (const [name, [from, to]] of Object.entries(VIEWS)) {
    await p.eval(`__arena.camera(${JSON.stringify(aim(from, to))})`);
    await frames(p, 12);
    await p.shot(`${SHOTS}/bomb${TAG}-${name}.png`);
  }
  await p.eval('__arena.camera(null)');
  check(errorsOf(p).length === 0, `console is clean ${JSON.stringify(errorsOf(p)).slice(0, 300)}`);

  if (process.env.PHONE !== '0') {
    for (const [w, h] of [[740, 340], [664, 390]]) {
      const q = await r.open(`bombphone${w}`, `u${w}`, 'Bea', { width: w, height: h, touch: true });
      check(await joinBomb(q), `${w}x${h}: a round starts`);
      await frames(q, 10);
      await q.shot(`${SHOTS}/bomb${TAG}-hud-buy-${w}.png`);
      await q.eval("document.querySelector('.bz-buybtn').click()");
      await waitFor(q, "!document.querySelector('.bz-buy').hidden", 5000, 50);
      await q.shot(`${SHOTS}/bomb${TAG}-buymenu-${w}.png`);
      const fits = await q.eval("(() => { const b = document.querySelector('.bz-buy').getBoundingClientRect(); return b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth; })()");
      check(fits, `${w}x${h}: the buy menu fits on screen`);
      const tap = await q.eval("(() => { const items = [...document.querySelectorAll('.bz-item:not([hidden])')]; return items.every((b) => b.getBoundingClientRect().height >= 40); })()");
      check(tap, `${w}x${h}: every item is big enough to tap`);
      await q.eval("document.querySelector('.bz-buy .ui-btn').click()");
      await q.eval('__arena.showScore(true)');
      await frames(q, 8);
      await q.shot(`${SHOTS}/bomb${TAG}-board-${w}.png`);
      await q.eval('__arena.showScore(false)');
      check(errorsOf(q).length === 0, `${w}x${h}: console is clean ${JSON.stringify(errorsOf(q)).slice(0, 300)}`);
      await q.close();
    }
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
