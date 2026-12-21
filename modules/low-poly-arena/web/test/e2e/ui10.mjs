// Opens each screen state of Long Night on two pages, shoots it, counts the words on it and, with CHECK=1, fails when two HUD slots overlap.
// SIZE=1280x720 TAG=after TOUCH=1 for phones. GPU=1 draws with the graphics card.
import { mkdirSync } from 'node:fs';
import { agree, frames, SHOTS, rig, seated, waitFor } from './lib.mjs';

const OUT = process.env.SHOTS ?? SHOTS;
mkdirSync(OUT, { recursive: true });
const [W, H] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
const TAG = process.env.TAG ?? 'after';
const CHECK = process.env.CHECK === '1';
const MAP = Number(process.env.MAP ?? 4);
const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9403), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };

const WORDS = `(() => {
  const skip = new Set(['SCRIPT', 'STYLE', 'CANVAS']);
  let n = 0; const seen = [];
  const walk = (e) => {
    if (skip.has(e.tagName)) return;
    for (const c of e.childNodes) {
      if (c.nodeType === 3) {
        const t = c.textContent.trim();
        if (!t || !/[A-Za-z0-9]/.test(t)) continue;
        const p = c.parentElement;
        if (!p.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const b = p.getBoundingClientRect();
        if (b.width < 1 || b.height < 1 || b.right < 0 || b.bottom < 0 || b.left > innerWidth || b.top > innerHeight) continue;
        const k = t.split(/\\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length; n += k; seen.push(t);
      } else if (c.nodeType === 1) walk(c);
    }
  };
  walk(document.body);
  return { n, text: seen.join(' | ') };
})()`;

const SLOTS = `(() => {
  const vis = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0;
  const slots = [...document.querySelectorAll('[data-slot]')].filter(vis).filter((e) => (e.textContent.trim() || e.querySelector('i,b,div,span,button,kbd')) && e.dataset.slot !== 'world');
  const top = slots.filter((e) => !slots.some((o) => o !== e && o.contains(e)));
  const box = (e) => { const b = e.getBoundingClientRect(); return { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }; };
  const clash = [];
  for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) {
    const a = box(top[i]), b = box(top[j]);
    if (a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5) clash.push(top[i].dataset.slot + '/' + top[j].dataset.slot);
  }
  const out = top.filter((e) => { const b = box(e); return b.x0 < -0.5 || b.y0 < -0.5 || b.x1 > innerWidth + 0.5 || b.y1 > innerHeight + 0.5; }).map((e) => e.dataset.slot + ' leaves the screen');
  const loose = [...document.querySelectorAll('.sv *, .hud *, #touch *')].filter((e) => vis(e) && [...e.childNodes].some((c) => c.nodeType === 3 && /[A-Za-z0-9]/.test(c.textContent)) && !e.closest('[data-slot]') && !e.closest('#overlay') && !e.closest('#fatal') && !e.closest('.pops') && !e.closest('[data-layer]')).map((e) => e.className || e.id || e.tagName);
  return { slots: top.map((e) => e.dataset.slot), clash, out, loose };
})()`;

async function state(page, name, { checkIt = true } = {}) {
  await frames(page, 8);
  await page.shot(`${OUT}/${TAG}-${W}x${H}-${name}.png`);
  const w = await page.eval(WORDS);
  const s = await page.eval(SLOTS);
  console.log(`STATE ${name}: ${w.n} words; slots ${s.slots.join(',')}`);
  if (process.env.TEXT) console.log('   ', w.text);
  if (CHECK && checkIt) {
    check(s.clash.length === 0, `${name}: no overlap ${s.clash.join(' ')}`);
    check(s.out.length === 0, `${name}: inside the screen ${s.out.join(' ')}`);
    check(s.loose.length === 0, `${name}: every text sits in a slot ${s.loose.slice(0, 5).join(' ')}`);
  }
  return w.n;
}

const clickText = (page, text) => page.eval(`(() => { const b = [...document.querySelectorAll('#overlay button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)} && x.offsetParent); if (b) b.click(); return !!b; })()`);

try {
  const a = await r.open('ui10', 'u1', 'Ada', { width: W, height: H, touch: !!process.env.TOUCH });
  const b = await r.open('ui10', 'u2', 'Bea', { width: W, height: H, touch: !!process.env.TOUCH });
  await Promise.all([seated(a), seated(b)]);
  const mainWords = await state(b, 'menu-main');
  await clickText(b, 'Settings');
  await state(b, 'menu-main-settings');
  await clickText(b, 'Back');
  await clickText(b, 'Leaderboard');
  await state(b, 'menu-main-board', { checkIt: false });
  await clickText(b, 'Back');
  const hostsA = await a.eval('!!__arena.session().host');
  const host = hostsA ? a : b;
  const guest = hostsA ? b : a;
  await agree([host, guest], { mode: 2, map: MAP, bots: 0 });
  await waitFor(guest, `__arena.session().world.id === ${MAP}`, 20000, 50);
  for (const p of [host, guest]) await p.eval('__arena.start()');
  await host.eval('__arena.setQuality(2)');
  const sv = (code) => host.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  const mine = await guest.eval('__arena.session().mySlot');
  await sv('sv.breakMs = 600000; return 0;');
  await waitFor(host, `__arena.session().host.ext.survival.players.has(${mine})`, 20000, 50);
  await sv(`sv.players.get(${mine}).upg = 7; return 0;`);
  await frames(guest, 20);
  await state(guest, 'prep');
  await sv('sv.breakMs = 18000; sv.wave = 3; return 0;');
  await state(guest, 'countdown');
  await sv(`const p = sv.players.get(${mine}); p.offer = [7, 2, 5]; return 0;`);
  await state(guest, 'cards');
  await host.eval(`(() => { const s = __arena.session(); s.suggest({ mode: s.mode, map: ${MAP === 4 ? 3 : 4}, bots: s.bots, level: s.level }); })()`);
  await waitFor(guest, "!document.querySelector('#vote').classList.contains('hidden')", 8000, 50);
  await state(guest, 'cards-and-vote');
  await sv(`sv.players.get(${mine}).offer = []; sv.breakMs = 100; return 0;`);
  await waitFor(host, '__arena.session().host.ext.survival.phase === 1', 20000, 50);
  await sv('sv.queue = [4]; sv.spawnFoe(4); return 0;');
  await waitFor(host, '__arena.session().host.ext.survival.foes.some((f) => f.kind === 4)', 8000, 50);
  await frames(guest, 30);
  await state(guest, 'boss-and-vote');
  await guest.eval(`(() => { const s = __arena.session(); if (s.ballot) s.vote(s.ballot.id, false); })()`);
  await host.eval(`(() => { const s = __arena.session(); if (s.ballot) s.vote(s.ballot.id, false); })()`);
  await waitFor(host, '!__arena.session().ballot', 8000, 50);
  await sv('sv.queue = []; sv.foes = sv.foes.filter((f) => f.kind !== 4); sv.boards.fill(0); __arena.session().host.world.live.apply(sv.doors, sv.boards); return 0;');
  await sv('sv.phase = 1; sv.breakMs = 600000; sv.queue = [0, 0, 0]; return 0;');
  await frames(guest, 30);
  await state(guest, 'fight');
  await sv(`sv.queue = []; sv.foes = []; for (const e of __arena.session().host.ents.values()) if (e.slot !== ${mine}) e.protectUntil = 1e12; sv.players.get(${mine}).lives = 0; return 0;`);
  await guest.key('Tab');
  await state(guest, 'fight-tab', { checkIt: false });
  await guest.key('Tab', 'keyUp');
  await sv(`const e = __arena.session().host.ents.get(${mine}); e.hp = 0; sv.hurt(${mine}, 5, { body: { x: 0, z: 0 } }); return 0;`);
  await waitFor(host, `__arena.session().host.ext.survival.players.get(${mine}).st !== 0`, 8000, 50);
  await frames(guest, 30);
  await state(guest, 'down');
  await sv(`const p = sv.players.get(${mine}); p.down = 0.01; return 0;`);
  await waitFor(host, `__arena.session().host.ext.survival.players.get(${mine}).st === 2`, 15000, 50);
  await frames(guest, 30);
  await state(guest, 'out');
  await guest.eval('__arena.overlay(true)');
  await frames(guest, 10);
  const pauseWords = await state(guest, 'menu-pause');
  await clickText(guest, 'Return to main menu');
  await state(guest, 'menu-pause-main');
  await guest.eval('__arena.overlay(false)');
  await guest.eval('__arena.overlay(true)');
  await frames(guest, 8);
  await clickText(guest, 'Settings');
  await state(guest, 'menu-pause-settings');
  await clickText(guest, 'Back');
  console.log(`WORDS main menu ${mainWords}, pause menu ${pauseWords}`);
  const errs = [host, guest].flatMap((p) => p.logs.filter((l) => /error|exception/.test(l.type) && !/webrtc/.test(l.text)));
  check(errs.length === 0, `console is clean ${errs.length ? JSON.stringify(errs).slice(0, 500) : ''}`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
