// A phone page plays Long Night with emulated touch: buy from a wall, open a door, hold to mend a board, start the wave, pick a reward card, revive and be revived, and a streak chip in free for all.
// Run: node --experimental-transform-types --disable-warning=ExperimentalWarning test/e2e/touchnight.mjs   (SIZE=844x390 or 390x844, THEME=dark|light)
import { mkdirSync } from 'node:fs';
import { OPENINGS, STATIONS } from '../../src/survival/layout.ts';
import { SHOTS, agree, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const [W, H] = (process.env.SIZE ?? '844x390').split('x').map(Number);
const THEME = process.env.THEME ?? 'dark';
const PART = process.env.PART ?? 'night';
const TAG = `night-${W}x${H}-${THEME}`;
const r = await rig({ port: Number(process.env.PORT ?? 9496), size: `${W},${H}` });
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
const fingers = (p) => {
  const pts = new Map();
  const send = (type) => p.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, [x, y]]) => ({ x, y, id })) });
  return { down: (id, x, y) => (pts.set(id, [x, y]), send('touchStart')), up: (id) => (pts.delete(id), send('touchEnd')) };
};
try {
  const a = await r.open('tnight', 'ua', 'Ada', { width: 1280, height: 720 });
  const b = await r.open('tnight', 'ub', 'Bea', { width: W, height: H, theme: THEME });
  await sleep(3000);
  const aHosts = await a.eval('!!__arena.session().host');
  const [H1, H2] = aHosts ? [a, b] : [b, a];
  if (PART === 'night') await agree([H1, H2], { mode: 2, map: 3, bots: 0 });
  for (let i = 0; PART === 'night' && i < 6 && (await H1.eval('__arena.session().mode')) !== 2; i++) {
    await H2.eval('(() => { const s = __arena.session(); if (s.ballot) s.vote(s.ballot.id, true); })()');
    await sleep(2000);
  }
  await sleep(4000);
  await a.eval('(() => { __arena.setQuality(1); __arena.start(); })()');
  await b.eval('__arena.setQuality(1)');
  await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }, ...(process.env.MOTION === 'reduce' ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [])] });
  const touch = fingers(b);
  const center = (sel) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; })()`);
  const visible = (sel) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; })()`);
  const shot = (name) => b.shot(`${SHOTS}/${TAG}-${name}.png`);
  const tap = async (sel, hold = 0) => {
    const c = await center(sel);
    if (!c) return false;
    await touch.down(1, ...c);
    if (hold) await sleep(hold);
    await touch.up(1);
    return true;
  };
  await until(() => b.eval('__arena.session().ready()'), 40000);
  await sleep(1500);
  const playBtn = await center('#play');
  await b.eval("document.querySelector('#play').scrollIntoView({ block: 'center' })");
  const pc = await center('#play') ?? playBtn;
  await touch.down(2, ...pc);
  await touch.up(2);
  check(await until(() => b.eval("document.querySelector('#overlay').classList.contains('hidden')"), 8000), 'Play with a finger');
  const hostIsA = await a.eval('__arena.session().isHost');
  const HOST = hostIsA ? a : b;
  const ready = PART !== 'night' || await until(() => HOST.eval('!!__arena.session().host.ext.survival'), 15000);
  if (!ready) console.log('NO SURVIVAL', await HOST.eval('JSON.stringify({ mode: __arena.session().mode, world: __arena.session().world.id, ballot: !!__arena.session().ballot, host: !!__arena.session().host, playing: __arena.session().playing })'), await a.eval('__arena.session().isHost'), await b.eval('__arena.session().isHost'));
  const sv = (code) => HOST.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  if (PART === 'night') await sv('sv.breakMs = 600000; sv.foes = []; sv.queue = []; return 0;');
  let slots = { a: -1, b: -1 };
  for (let i = 0; i < 40 && (slots.a < 0 || slots.b < 0 || slots.a === slots.b); i++) {
    await sleep(250);
    slots = { a: await a.eval('__arena.session().mySlot'), b: await b.eval('__arena.session().mySlot') };
  }
  const where = async (n, x, z, yaw = 0) => {
    await HOST.eval(`(() => { const e = [...__arena.session().host.ents.values()].find((q) => q.slot === ${slots[n]}); e.body.x = ${x}; e.body.y = 0; e.body.z = ${z}; e.yaw = ${yaw}; e.rc = (e.rc + 1) & 255; })()`);
    await (n === 'a' ? a : b).eval('(() => { __arena.session().me.alive = true; })()');
  };
  const ONLY = process.env.ONLY ?? '';
  const step = async (name, fn) => {
    if (PART === 'night' && (!ONLY || ONLY.split(',').includes(name))) await fn();
  };
  const pl = (n, expr) => sv(`const p = sv.players.get(${slots[n]}); return ${expr};`);
  if (PART === 'night') await sv(`for (const p of sv.players.values()) { p.points = 9000; p.lives = 0; } return 0;`);
  // The overlap report: every survival panel against the pad's buttons and menu.
  const overlaps = () => b.eval(`(() => {
    const hit = (x, y) => x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom;
    const pad = [...document.querySelectorAll('#touch .tbtn, #touchmenu')].map((e) => [e.textContent, e.getBoundingClientRect()]);
    const out = [];
    for (const e of document.querySelectorAll('.sv > :not(.col):not(.tag), .sv .col > *, #vitals, #ammo, #match, #gear, #streaks, #feed, #notice, #death')) {
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
      for (const [n, q] of pad) if (hit(r, q)) out.push(e.className + e.id + ' x ' + n);
    }
    return out;
  })()`);
  const report = async (step) => {
    const o = await overlaps();
    check(o.length === 0, `${step}: no panel sits on the pad`, JSON.stringify(o));
  };
  await sleep(1500);
  await shot('start');
  await report('start');

  await step('wall', async () => {
  // Buy from a wall.
  await sv('for (const p of sv.players.values()) p.points = 9000; return 0;');
  const wall = STATIONS[0];
  await where('b', wall.x, wall.z - 1.0);
  await until(() => visible('.sv .prompt'), 8000);
  await shot('wall');
  await report('wall');
  const owned0 = await pl('b', 'p.owned');
  await tap('.sv .prompt');
  check(await until(async () => (await pl('b', 'p.owned')) !== owned0, 8000), 'tapping the prompt buys from the wall', `owned ${owned0} -> ${await pl('b', 'p.owned')}`);

  });
  await step('door', async () => {
  // Open a door.
  await sv('for (const p of sv.players.values()) p.points = 9000; return 0;');
  await where('b', -6, 7.2);
  await until(() => b.eval("/door/i.test(document.querySelector('.sv .prompt')?.textContent ?? '')"), 10000);
  await tap('.sv .prompt');
  const doorOk = await until(async () => (await sv('return sv.doors')) & 1, 40000);
  check(doorOk, 'tapping the prompt opens the door', doorOk ? '' : await b.eval("JSON.stringify({ prompt: document.querySelector('.sv .prompt')?.textContent, pos: [__arena.session().me.body.x, __arena.session().me.body.z] })") + ' ' + await pl('b', 'JSON.stringify({ pts: p.points, use: p.use, up: p.usePrev })'));

  });
  await step('board', async () => {
  // Mend a board by holding.
  const op = OPENINGS[9];
  await sv(`sv.boards[${op.id}] = 0; return 0;`);
  await where('b', op.x + op.dx * 0.0, op.z + 1.2);
  await until(() => visible('.sv .prompt'), 8000);
  await shot('board');
  const c0 = await center('.sv .prompt');
  await touch.down(3, ...c0);
  const mended = await until(async () => (await sv(`return sv.boards[${op.id}]`)) > 0, 40000);
  await touch.up(3);
  check(mended, 'holding the prompt mends the board', `boards ${await sv(`return sv.boards[${op.id}]`)}`);

  });
  await step('ready', async () => {
  // Start the wave.
  await where('b', 0, 4);
  await until(() => visible('.sv .prompt'), 8000);
  await shot('ready');
  await tap('.sv .prompt');
  check(await until(() => pl('b', 'p.ready'), 8000), 'tapping the prompt asks for the next wave');
  await sv('for (const p of sv.players.values()) p.ready = false; sv.breakMs = 600000; return 0;');

  });
  await step('cards', async () => {
  // Pick a reward card.
  await pl('b', 'p.offer = [0, 2, 5]');
  await until(() => visible('.sv .cards div'), 8000);
  await shot('cards');
  await report('cards');
  const hidden = await b.eval(`(() => {
    const box = (q) => [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    const cut = (x, y) => x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom;
    const cards = box('.sv .cards > div');
    const under = ['.sv .goal', '.sv .wave', '.sv .count', '.sv .team', '.sv .pts', '#ammo', '#vitals', '#gear'].filter((q) => box(q).some((r) => cards.some((c) => cut(r, c))));
    if (!box('.sv .goal').length) under.push('no heading');
    if (box('#vitals').some((r) => box('#gear').some((g) => cut(r, g)))) under.push('gear on vitals');
    return under;
  })()`);
  check(hidden.length === 0, 'the reward cards cover nothing and keep their heading', hidden.join(' '));
  await tap('.sv .cards > div:nth-child(2)');
  check(await until(async () => (await pl('b', 'p.offer.length')) === 0 && (await pl('b', 'p.cards')) !== 0, 8000), 'tapping a reward card takes it', `cards ${await pl('b', 'p.cards')}`);

  });
  if (process.env.MOTION === 'reduce') {
    // With motion turned off a banner still reads, and the goal comes back after it.
    await b.eval("(() => { window.__note = { read: false }; setInterval(() => { const n = document.querySelector('.sv .banner'); if (n.textContent && +getComputedStyle(n).opacity === 1) window.__note.read = true; }, 50); return 0; })()");
    await sv('sv.breakMs = 1500; return 0;');
    check(await until(() => sv('return sv.foes.length > 0;'), 60000), 'a wave begins');
    await sv('sv.foes = []; sv.queue = []; return 0;');
    check(await until(() => b.eval('window.__note.read'), 60000), 'a banner reads with motion turned off');
    check(await until(() => b.eval("getComputedStyle(document.querySelector('.sv .goal')).visibility === 'visible' && !document.querySelector('.sv .slot').classList.contains('noting')"), 30000), 'and the goal comes back');
    check(await until(() => b.eval("document.querySelectorAll('.sv .pop').length === 0"), 15000), 'and no points are left on the screen');
  }
  await step('revive', async () => {
  // Revive a teammate: Ada is down, Bea holds the prompt.
  await where('a', 3, 3);
  await where('b', 3, 4.2);
  await sv(`const e = [...__arena.session().host.ents.values()].find((q) => q.slot === ${slots.a}); e.protectUntil = 0; e.hp = 0; sv.hurt(${slots.a}, 500, { body: { x: 3, z: 3 } }); return 0;`);
  check(await until(async () => (await pl('a', 'p.st')) === 1, 15000), 'the teammate is down');
  await until(() => b.eval("/revive/i.test(document.querySelector('.sv .prompt')?.textContent ?? '')"), 10000);
  await shot('revive');
  const rc = await center('.sv .prompt');
  await touch.down(4, ...rc);
  const up = await until(async () => { return (await pl('a', 'p.st')) === 0; }, 90000);
  await touch.up(4);
  check(up, 'holding the prompt revives a teammate', `st ${await pl('a', 'p.st')} prog ${await pl('a', 'p.prog')} use ${await pl('b', 'p.use')}`);

  });
  await step('revived', async () => {
  // Be revived: Bea is down and Ada, on a keyboard, holds use beside her.
  await where('b', 3, 4.2);
  await sleep(2500);
  await where('a', 3, 3);
  await sv(`sv.players.get(${slots.b}).lives = 0; sv.players.get(${slots.a}).lives = 0; const e = [...__arena.session().host.ents.values()].find((q) => q.slot === ${slots.b}); e.protectUntil = 0; e.hp = 0; sv.hurt(${slots.b}, 5, { body: { x: 3, z: 4.2 } }); return 0;`);
  check(await until(async () => (await pl('b', 'p.st')) === 1, 15000), 'the phone player is down');
  await until(() => b.eval("/down/i.test(document.querySelector('.sv .dnote')?.textContent ?? '')"), 60000);
  console.log('dnote', await b.eval("document.querySelector('.sv .dnote')?.textContent + ' alive=' + __arena.session().me.alive"));
  await sleep(500);
  await shot('down');
  await report('down');
  await a.eval('__arena.setInput({ use: true, fwd: 0, side: 0 })');
  check(await until(async () => (await pl('b', 'p.st')) === 0, 90000), 'a teammate revives the phone player', `st ${await pl('b', 'p.st')}`);
  await a.eval('__arena.setInput(null)');
  await sleep(1500);
  await shot('revived');
  await report('revived');

  });
  if (PART === 'chip') {
  // A streak chip in free for all.
  await HOST.eval(`(() => { const e = [...__arena.session().host.ents.values()].find((q) => q.slot === ${slots.b}); e.ks = { count: 3, ready: 1, radarUntil: 0, armor: 0, autoAt: 0 }; })()`);
  check(await until(() => b.eval("document.querySelector('#streaks .chip.ready') !== null"), 10000), 'a streak chip is ready');
  await shot('chip');
  await report('chip');
  await tap('#streaks .chip');
  check(await until(() => HOST.eval(`(() => { const e = [...__arena.session().host.ents.values()].find((q) => q.slot === ${slots.b}); return !e.ks || e.ks.ready === 0; })()`), 8000), 'tapping a chip calls the reward');
  }
  for (const p of [a, b]) check(errorsOf(p).length === 0, `console clean on ${p.name}`, JSON.stringify(errorsOf(p)).slice(0, 600));
} finally { await r.close(); }
process.exit(failed);
