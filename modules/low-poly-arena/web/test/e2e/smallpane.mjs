// The game in a small pane next to the chat: every screen at every size, and what must hold on each.
// Every control can be reached and pressed, no text runs out of the pane or shrinks below 10 px, and no two groups of the fight screen lie on each other.
// GPU=1 ~/.slimm-scratch/tools/gpu.sh node test/e2e/smallpane.mjs; SIZES=420x300,360x240 and ONLY=menu,hud limit it, TAG names the folder of the pictures.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, seated, sleep, waitFor } from './lib.mjs';

const SIZES = (process.env.SIZES ?? '1280x720,900x560,560x320,420x300,360x240,300x500').split(',');
const ONLY = (process.env.ONLY ?? 'menu,news,hud,night,bomb,touch').split(',');
const OUT = `${SHOTS}/smallpane/${process.env.TAG ?? 'now'}`;
mkdirSync(OUT, { recursive: true });
const S = '__arena.session()';

// Runs in the page: a list of what is wrong with the screen as it stands.
const AUDIT = `(() => {
  const W = innerWidth, H = innerHeight, bad = [];
  const shown = (e) => { for (let n = e; n && n !== document; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || Number(s.opacity) < 0.05) return false; } return getComputedStyle(e).visibility === 'visible' && e.getBoundingClientRect().width > 0; };
  const name = (e) => (e.id ? '#' + e.id : e.className ? '.' + String(e.className).trim().split(/\\s+/).join('.') : e.tagName) + ' "' + (e.textContent || e.title || '').trim().slice(0, 24) + '"';
  const scroller = (e) => { for (let n = e.parentElement; n; n = n.parentElement) { const s = getComputedStyle(n); if (/auto|scroll/.test(s.overflowY) && s.pointerEvents !== 'none' && n.scrollHeight > n.clientHeight + 1) return n; } return null; };
  const top = document.querySelector('.wn-scrim') ?? (shown(document.querySelector('#overlay')) ? document.querySelector('#overlay') : document.querySelector('.bz-buy:not([hidden])') ?? document);
  const walk = document.createTreeWalker(top === document ? document.body : top, NodeFilter.SHOW_TEXT);
  const small = new Set();
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const e = t.parentElement;
    if (!t.data.trim() || !e || /STYLE|SCRIPT|OPTION/.test(e.tagName) || !shown(e) || e.closest('svg,#perf,.tag.pad,.sv .tag,.bz-marks')) continue;
    const font = parseFloat(getComputedStyle(e).fontSize); if (font === 0) continue;
    if (font < 10) small.add(name(e));
    const r = document.createRange(); r.selectNodeContents(t); const b = r.getBoundingClientRect();
    if (b.width < 1) continue;
    if (b.left < -1 || b.right > W + 1) bad.push('text runs off the side: ' + name(e));
    else if ((b.top < -1 || b.bottom > H + 1) && !scroller(e)) bad.push('text is cut off above or below: ' + name(e));
    for (let n = e; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).textOverflow !== 'ellipsis' && /hidden|clip/.test(getComputedStyle(n).overflowX) && n.scrollWidth > n.clientWidth + 1 && !n.closest('#feed') && n.id !== 'app') { bad.push('text is clipped: ' + name(n)); break; }
  }
  for (const s of small) bad.push('text under 10 px: ' + s);
  const groups = [...document.querySelectorAll('#topcol>*,#leftcol>*,#cornerL>*,#cornerR>*,#feed .fi,#notice.on,#death,#streaks .chip,#armor,#zipHint,#medal.on,.svt-prompt,.svt-story,.bz-buybtn,.bz-prompt,.bz-work,.bz-end,.tmenu,.tbtns button,.tghost')].filter((e) => shown(e) && (e.innerText.trim() || e.matches('#radar,button,.tghost')));
  if (!shown(document.querySelector('#overlay')) && ![...document.querySelectorAll('#score,#end,.sv .over,.bz-buy,.bz-board')].some(shown)) {
    const boxes = groups.map((e) => ({ e, b: e.getBoundingClientRect() }));
    const cross = document.querySelector('#cross');
    if (shown(document.querySelector('#cornerR'))) boxes.push({ e: cross, b: { left: W / 2 - 12, right: W / 2 + 12, top: H / 2 - 12, bottom: H / 2 + 12 } });
    for (let i = 0; i < boxes.length; i++) {
      const p = boxes[i].b;
      if (p.left < -1 || p.top < -1 || p.right > W + 1 || p.bottom > H + 1) bad.push('outside the pane: ' + name(boxes[i].e));
      for (let j = i + 1; j < boxes.length; j++) { const q = boxes[j].b; if (boxes[i].e.matches('.sp-btn') && boxes[j].e.matches('.sp-btn')) { if (Math.hypot((p.left + p.right - q.left - q.right) / 2, (p.top + p.bottom - q.top - q.bottom) / 2) > (p.width + q.width) / 2 - 2) continue; } if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2) bad.push('overlap: ' + name(boxes[i].e) + ' and ' + name(boxes[j].e)); }
    }
  }
  const card = document.querySelector('#card');
  const paused = shown(card);
  if (card.scrollWidth > card.clientWidth + 1) bad.push('the menu scrolls sideways');
  const list = paused ? card : [...document.querySelectorAll('#score,#end')].find(shown);
  if (list) {
    const p = list.getBoundingClientRect();
    for (const e of document.querySelectorAll('#leftcol>*,#zipHint,#notice.on,#medal.on,#streaks .chip,#feed .fi,#armor,.svt-prompt,.bz-prompt')) { const q = e.getBoundingClientRect(); if (shown(e) && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2) bad.push('lies on the list: ' + name(e)); }
    const rows = paused ? [] : list.querySelectorAll('tr'); if (rows.length && rows[rows.length - 1].getBoundingClientRect().bottom > p.bottom + 1) bad.push('list is cut off: ' + name(list));
  }
  const held = [];
  for (const e of top.querySelectorAll('button,select,input,summary,a[href]')) {
    if (!shown(e) || e.closest('#perf')) continue;
    const s = scroller(e);
    if (s) { held.push([s, s.scrollTop]); e.scrollIntoView({ block: 'center' }); }
    const b = e.getBoundingClientRect();
    if (b.left < -1 || b.top < -1 || b.right > W + 1 || b.bottom > H + 1) { bad.push('cannot be reached: ' + name(e)); continue; }
    if (e.disabled) continue;
    const at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (!at || !(e.contains(at) || at.contains(e) && at.tagName === 'LABEL')) bad.push('covered: ' + name(e) + ' by ' + (at ? name(at) : 'nothing'));
  }
  for (const [s, y] of held.reverse()) s.scrollTop = y;
  return [...new Set(bad)];
})()`;

const r = await rig({ port: Number(process.env.PORT ?? 9493) });
let failed = 0;
const pictures = new Map();
async function look(p, screen, setup, sizes = SIZES) {
  if (setup) await p.eval(`(() => { const { ui, streakHud, bomb, survival, gear } = __arena.parts(); ${setup} })()`);
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number);
    // Upright has no touch layout: a phone gets the game turned sideways.
    if (screen.startsWith('touch-') && height > width) continue;
    await p.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await sleep(350);
    const file = `${OUT}/${screen}-${size}.png`;
    await p.shot(file);
    pictures.set(`${screen}|${size}`, file);
    const bad = await p.eval(AUDIT);
    console.log(`${bad.length ? 'FAIL' : 'PASS'} ${screen} ${size}${bad.map((b) => `\n     ${b}`).join('')}`);
    failed += bad.length ? 1 : 0;
  }
}
const mode = async (p, m) => { await p.eval(`${S}.setOption('mode', ${m}); ${S}.setOption('bots', 1)`); await waitFor(p, `${S}.mode === ${m}`, 15000, 50); await sleep(1500); };
const play = async (p) => { await p.eval('__arena.setQuality(0); __arena.start()'); await waitFor(p, `${S}.me.alive && ${S}.me.placed`, 20000, 50); await sleep(600); };
const click = (p, text) => p.eval(`[...document.querySelectorAll('#card button')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)}) && b.getClientRects().length).click()`);
// Bots are held still, so a screen stays as it was set.
const calm = (p) => p.eval(`(() => { const h = ${S}.host; for (const e of h.ents.values()) if (e.brain) e.brain.think = () => ({ input: { fwd: 0, side: 0, yaw: 0, jump: false, sprint: false, crouch: false }, pitch: 0, fire: false, weapon: 0, reload: false, target: -1, lob: null, zip: false }); })()`);
const FEED = "for (let i = 0; i < 5; i++) ui.addFeed({ killer: 'Ada', victim: ['Marlow', 'Juniper', 'Bramble'][i % 3], head: i % 2 === 0, weapon: 0, metres: 30, mine: i === 0, killerSlot: 0, victimSlot: i + 1 });";
const notice = (text) => `ui.showNotice('${text}'); ui.showNotice = () => {};  const n = document.querySelector('#notice'); ui.praise('Headshot', '+100'); setInterval(() => ui.praise('Headshot', '+100'), 1200); setInterval(() => { n.textContent = '${text}'; n.classList.add('on'); }, 50);`;
// The offer to ride a rope depends on where the player spawned, so each screen says whether it is there.
const rope = (on, text = 'Space jumps off, X lets go') => `gear.hintAs ??= gear.setHint.bind(gear); gear.setHint = () => gear.hintAs('X', ${on ? `'${text}'` : 'null'});`;
const VOTE = `const b = { id: 9, by: 1, plan: { mode: 4, map: 5, bots: 1, level: 1 }, left: 20000, yes: [1], no: [], need: 2 }; const up = ui.vote.update.bind(ui.vote); ui.vote.update = (v) => up({ ...v, ballot: b, leftMs: 20000, name: 'Bramble' });`;

try {
  if (ONLY.includes('menu')) {
    const p = await r.open('pane-menu', 'u1', 'Ada');
    await seated(p);
    await sleep(1500);
    await look(p, 'menu');
    for (const [text, screen] of [['Match setup', 'setup'], ['Settings', 'settings'], ['Leaderboard', 'board'], ['Camo', 'camo'], ['Controls', 'controls']]) {
      await click(p, text);
      await sleep(300);
      if (screen === 'board') await p.eval("(() => { const { ui } = __arena.parts(); const show = ui.board.show.bind(ui.board); ui.board.show = () => {}; show(['Ada', 'Bramble the Unlikely', 'Juniper', 'Marlow'].map((name, i) => ({ id: 'm' + i, name, me: i === 0, kills: 1204, bots: 5310, deaths: 402, wins: 88, streak: 24, longest: 143 }))); })()");
      await look(p, screen);
      await click(p, 'Back');
    }
    await play(p);
    await p.eval('__arena.overlay(true)');
    await look(p, 'pause', rope(true));
    failed += errorsOf(p).length;
    await p.close();
  }
  if (ONLY.includes('news')) {
    r.srv.store.seed('old', 'whats_new_seen', '0.0.1');
    const p = await r.open('pane-news', 'old', 'Ada');
    await waitFor(p, '!!document.querySelector(".wn-scrim")', 20000);
    await look(p, 'news');
    await p.close();
  }
  if (ONLY.includes('hud')) {
    const p = await r.open('pane-hud', 'u1', 'Ada');
    await seated(p);
    await play(p);
    await calm(p);
    await look(p, 'hud-plain', rope(false));
    await look(p, 'hud-full', `setInterval(() => { document.querySelector('#feed').textContent = ''; ${FEED} }, 3000); ${FEED} const st = streakHud.setStreaks.bind(streakHud); streakHud.setStreaks = () => st(true, 3, 3, 50); ${rope(true)} const dr = streakHud.drawRadar.bind(streakHud); streakHud.drawRadar = (on, l, ...a) => dr(true, 20, ...a); ${notice('Radar ready: press 3')}`);
    await look(p, 'hud-vote', VOTE);
    await look(p, 'death', "const f = ui.setDeath.bind(ui); window.undeath = () => { ui.setDeath = f; }; ui.setDeath = () => f('Bramble the Unlikely', 3);");
    await p.eval('window.undeath(); __arena.showScore(true)');
    await look(p, 'score');
    await p.eval('__arena.showScore(false)');
    await look(p, 'round-end', "const f = ui.setEnd.bind(ui); ui.setEnd = (s, w, rows, secs, ...a) => f(true, 'Bramble', rows, 9, ...a);");
    failed += errorsOf(p).length;
    await p.close();
    for (const [m, screen] of [[1, 'hud-race'], [3, 'hud-teams']]) {
      const q = await r.open(`pane-${screen}`, 'u1', 'Ada');
      await seated(q);
      await mode(q, m);
      await play(q);
      await calm(q);
      await look(q, screen, `${rope(true)} ${FEED}`);
      await q.eval('__arena.showScore(true)');
      await look(q, `${screen}-score`);
      await q.close();
    }
  }
  for (const touch of [false, true]) {
    const t = touch ? 'touch-' : '';
    if (!ONLY.includes(touch ? 'touch' : 'night')) continue;
    if (touch) {
      const p = await r.open('pane-touch', 'u1', 'Ada', { touch: true });
      await seated(p);
      await sleep(1000);
      await look(p, 'touch-menu');
      await play(p);
      await calm(p);
      await look(p, 'touch-hud', `${rope(false)} ${FEED} const st = streakHud.setStreaks.bind(streakHud); streakHud.setStreaks = () => st(true, 3, 3, 50); ${notice('Radar sweep ready: tap it')}`);
      await look(p, 'touch-rope', rope(true, 'Jump leaps off, tap lets go'));
      await look(p, 'touch-vote', VOTE);
      await p.eval('__arena.overlay(true)');
      await sleep(300);
      await look(p, 'touch-pause-vote');
      await p.close();
    }
    const p = await r.open(`pane-${t}night`, 'u1', 'Ada', { touch });
    await seated(p);
    await mode(p, 2);
    await play(p);
    await p.eval(`(() => { const sv = ${S}.host.ext.survival; sv.breakMs = 600000; })()`);
    const PERKS = "const hud = survival.hud; const up = hud.update.bind(hud); window.night = {}; hud.update = (f, ...a) => { const me = f.mirror.players.get(f.slot); if (me) { me.upg = 255; me.lives = 3; me.points = 12450; } return up({ ...f, prompt: { key: 'Hold V', hold: true, action: 'Second Wind', price: 2500, why: null, ok: true, progress: 0.4, at: null, idle: false, full: false, perk: 0, about: 'Get up on your own once a night', text: '' }, ...window.night }, ...a); };";
    await look(p, `${t}night`, PERKS);
    await look(p, `${t}night-down`, "window.night = { prompt: null, watch: 'Watching Bramble. Back at the next wave' };");
    if (!touch) {
      await p.eval('__arena.overlay(true)');
      await sleep(300);
      await look(p, 'night-pause');
      await p.eval('__arena.overlay(false)');
      await look(p, 'night-over', "const o = document.querySelector('.sv .over'); survival.hud.update = () => {}; o.style.display = ''; o.innerHTML = '<h1>THE NIGHT WON</h1><p>You reached wave 12 in 23:10</p><table><tr><th>PLAYER</th><th>KILLS</th><th>DAMAGE</th><th>REVIVES</th><th>REPAIRS</th><th>DOWNED</th><th>POINTS</th></tr>' + ['Ada', 'Bramble', 'Juniper', 'Marlow'].map((n) => '<tr><td>' + n + '</td><td>120</td><td>45210</td><td>3</td><td>24</td><td>2</td><td>12450</td></tr>').join('') + '</table><p class=\"next\">New run in 12 s</p>';");
    }
    failed += errorsOf(p).length;
    await p.close();
  }
  for (const touch of [false, true]) {
    const t = touch ? 'touch-' : '';
    if (!ONLY.includes(touch ? 'touch' : 'bomb')) continue;
    const p = await r.open(`pane-${t}bomb`, 'u1', 'Ada', { touch });
    await seated(p);
    await mode(p, 4);
    await play(p);
    await waitFor(p, `${S}.rounds && ${S}.rounds.ph === 1`, 20000);
    await calm(p);
    const HOLD = "const hud = bomb.hud; const up = hud.update.bind(hud); window.bz = { buyLeft: 12 }; hud.update = (s) => up({ ...s, ...window.bz, frame: { ...s.frame, ...(window.bzf ?? { ph: 1 }) } }); const n = ui.showNotice.bind(ui); ui.showNotice = () => {};";
    await look(p, `${t}bomb-buy`, `${HOLD} ${touch ? '' : FEED}`);
    await look(p, `${t}bomb-plant`, "window.bzf = { ph: 2 }; window.bz = { buyLeft: 0, carrying: true, action: 'plant' };");
    if (!touch) await look(p, 'bomb-end', "window.bzf = { ph: 4, end: [0, 0] }; window.bz = { buyLeft: 0 };");
    await p.eval("window.bzf = { ph: 1 }; window.bz = { buyLeft: 12 }; const m = __arena.parts().bomb.menu; const c = __arena.parts().bomb; c.closeMenu = () => {}; c.openMenu(); void m;");
    await look(p, `${t}bomb-menu`);
    if (!touch) {
      await p.eval("document.querySelector('.bz-buy').hidden = true; __arena.parts().bomb.menu.root?.remove?.(); __arena.showScore(true)");
      await look(p, 'bomb-board');
    }
    failed += errorsOf(p).length;
    await p.close();
  }
} finally { await r.close(); }
const cells = [...pictures.values()];
const label = (key) => { const [screen, size] = key.split('|'); return `${screen} ${size}`; };
for (const size of SIZES) {
  const mine = [...pictures].filter(([k]) => k.endsWith(`|${size}`));
  if (mine.length) execFileSync('magick', ['montage', ...mine.flatMap(([k, f]) => ['-label', label(k), f]), '-tile', Number(size.split('x')[0]) > 600 ? '4x' : '6x', '-geometry', Number(size.split('x')[0]) > 600 ? '640x+4+4' : '+4+4', '-background', '#222', '-fill', '#fff', `${OUT}/sheet-${size}.png`]);
}
console.log(`${failed === 0 ? 'PASS' : 'FAIL'} ${cells.length} pictures in ${OUT}, ${failed} with something wrong`);
process.exit(failed ? 1 : 0);
