import '../../../../web-shared/src/hostvisible.js';
import { frameLoop } from './util.ts';
import { Audio } from './audio.ts';
import { bestCell } from './bots.ts';
import { DIFFICULTIES, TOWERS, canUpgrade, priceOf } from './content.ts';
import { Demo } from './demo.ts';
import { Fx } from './fx.ts';
import { firstSpot, needsFirstTower } from './hint.ts';
import { Input } from './input.ts';
import { LEVELS, cellFree } from './levels.ts';
import { Net } from '../../../../web-shared/src/net.ts';
import { createStore } from '../../../../web-shared/src/store.js';
import { startWhatsNew, type SeenStore } from '../../../../web-shared/src/whatsnew.ts';
import { NET_CONFIG } from './netconfig.ts';
import { parseParams } from './params.ts';
import type { Params } from './params.ts';
import { DEFAULT_PREFS, PrefsStore } from './prefs.ts';
import { Renderer } from './render.ts';
import type { Scene } from './render.ts';
import { ARROW_KEYS, CONFIRM_KEYS, stepCursor } from './cursor.ts';
import type { Cell } from './cursor.ts';
import { Session } from './session.ts';
import { joinNotice, pageAway, tookSeat } from './seating.ts';
import type { CrewSeen } from './seating.ts';
import { nextSpeedVote } from './speed.ts';
import { COLORS } from './consts.ts';
import { Ui } from './ui.ts';
import type { UiModel } from './ui.ts';
import type { Frame } from './view.ts';
import { PH_PLAY, PH_RESULTS } from './wire.ts';

function readParams(): Params {
  let raw = '';
  try { raw = location.hash; } catch { raw = ''; }
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the page may not rewrite its address */ }
  return parseParams(raw);
}

const params = readParams();
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
if (params.theme === 'light') document.documentElement.classList.add('light');

let screen: 'start' | 'play' = 'start';
let muted = false;
let net: Net | null = null;
let netStatus = 'connecting';
let netDetail = '';
let quiet = true;
let t = 0;
let uiDirty = true;
let shop = -1;
let cell: [number, number] | null = null;
let selected = 0;
let hover: [number, number] | null = null;
let cursor: Cell | null = null;
let towerAt = new Map<number, { x: number; y: number }>();
let prevPh = -1;
let bestBefore = 0;
let played = false;
let crewSeen: CrewSeen | null = null;

const canvas = document.createElement('canvas');
canvas.setAttribute('role', 'img');
canvas.setAttribute('aria-label', 'The road to the server');
document.body.appendChild(canvas);
if (!canvas.getContext('2d')) {
  document.body.textContent = 'This browser cannot draw the game. Try another browser.';
  throw new Error('no 2d canvas');
}
const audio = new Audio();
const demo = new Demo();
const session = new Session({ send: (to, json) => (net ? net.send(to, json) : false), fx: (e) => { if (!document.hidden) fx.events(e); }, now: () => performance.now() });
const fx = new Fx({ sound: (n, x) => { if (!quiet) audio.play(n, x); }, slot: () => session.slot(), tower: (id) => towerAt.get(id) });
// The settings travel in the save frame; the store carries only the "What's new" marker.
const store = createStore((frame: unknown) => {
  if (!net) throw new Error('offline');
  net.store(frame);
});
startWhatsNew({ store: () => (store.limits ? (store as unknown as SeenStore) : null), atMenu: () => screen === 'start' });

const prefs = new PrefsStore(() => { applyPrefs(); uiDirty = true; });
if (reduced) prefs.prefs = { ...DEFAULT_PREFS, shake: 0 };

function applyPrefs(): void {
  audio.setVolumes(prefs.prefs.sfx, prefs.prefs.music);
  fx.shakeScale = prefs.prefs.shake;
}

const renderer = new Renderer(canvas);
const slotMoney = (f: Frame | null): number => (f ? f.money[session.slot()] ?? 0 : 0);

function reset(): void {
  cursor = null;
  shop = -1;
  cell = null;
  selected = 0;
}

function placeNow(cx: number, cy: number): void {
  session.command({ c: 'place', kind: shop, cx, cy });
  cell = null;
}

function freeCell(f: Frame | null, cx: number, cy: number): boolean {
  const lv = LEVELS[session.state()?.settings.level ?? 0];
  return cellFree(lv, cx, cy) && !f?.towers.some((x) => x[3] === cx && x[4] === cy);
}

function onTap(sx: number, sy: number, kind: string): void {
  const c = renderer.cellAt(sx, sy);
  if (c) activate(c, kind === 'mouse');
}

// A tap or a confirm key on one map cell: select the tower there, or place the chosen one.
function activate(c: Cell, immediate: boolean): void {
  if (screen !== 'play' || session.phase() !== PH_PLAY || session.slot() < 0) return;
  const f = session.frame(performance.now());
  const tw = f?.towers.find((x) => x[3] === c[0] && x[4] === c[1]);
  if (tw) { selected = tw[0]; shop = -1; cell = null; uiDirty = true; return; }
  if (shop < 0) { selected = 0; uiDirty = true; return; }
  if (!freeCell(f, c[0], c[1])) { fx.events([[99, 2]]); return; }
  if (immediate || (cell?.[0] === c[0] && cell[1] === c[1])) placeNow(c[0], c[1]);
  else cell = c;
  uiDirty = true;
}

const input = new Input({
  tap: onTap,
  hover: (x, y) => { hover = renderer.cellAt(x, y); cursor = null; },
  leave: () => { hover = null; },
  gesture: () => audio.unlock(),
  blocked: () => ui.modalOpen(),
  key: (code) => onKey(code),
}, canvas);

function onKey(code: string): void {
  if (screen !== 'play' || session.phase() !== PH_PLAY) return;
  const dir = ARROW_KEYS[code];
  if (dir) { cursor = stepCursor(cursor, dir, renderer.rotated); return; }
  if (cursor && CONFIRM_KEYS.includes(code)) { activate(cursor, true); return; }
  const digit = /^Digit([1-8])$/.exec(code);
  if (digit) { ui.handlers.shop(Number(digit[1]) - 1); return; }
  const f = session.frame(performance.now());
  const tw = f?.towers.find((x) => x[0] === selected);
  if (code === 'Escape') { reset(); uiDirty = true; }
  else if (code === 'Space') session.command({ c: 'ready', on: !(((f?.ready ?? 0) >> session.slot()) & 1) });
  else if (code === 'KeyF') session.command({ c: 'speed', v: nextSpeedVote(((f?.ready ?? 0) >> (4 + session.slot() * 2)) & 3, f?.speed ?? 1) });
  else if (tw && (code === 'KeyQ' || code === 'KeyW')) { const p = code === 'KeyQ' ? 0 : 1; if (canUpgrade(tw[5], tw[6], p)) session.command({ c: 'up', id: tw[0], path: p, lvl: p === 1 ? tw[6] : tw[5] }); }
  else if (tw && code === 'KeyT' && TOWERS[tw[2]].aimed) session.command({ c: 'tgt', id: tw[0], mode: (tw[7] + 1) % 4 });
}

function reportSeen(): void {
  session.command({ c: 'vis', hidden: pageAway({ hidden: document.hidden, onMenu: screen !== 'play', played, seated: session.slot() >= 0 }) });
}

const ui = new Ui({
  play: () => { screen = 'play'; played = true; audio.unlock(); audio.startMusic(); fx.clear(); reset(); reportSeen(); uiDirty = true; },
  menu: () => { screen = 'start'; reset(); reportSeen(); uiDirty = true; },
  command: (c) => session.command(c),
  pref: (p) => prefs.set(p),
  mute: () => { muted = !muted; audio.setMuted(muted); uiDirty = true; },
  click: () => { audio.unlock(); audio.play('click'); },
  shop: (kind) => { shop = shop === kind ? -1 : kind; cell = null; selected = 0; uiDirty = true; },
  cancel: () => { reset(); uiDirty = true; },
  place: () => { if (cell && shop >= 0) placeNow(cell[0], cell[1]); uiDirty = true; },
  deselect: () => { selected = 0; uiDirty = true; },
});

renderer.resize();
globalThis.addEventListener('resize', () => { renderer.resize(); uiDirty = true; });
applyPrefs();

function startNet(): void {
  if (params.solo) {
    session.onWelcome({ you: 'solo', host: 'solo', peers: [{ id: 'solo', name: 'You' }] });
    netStatus = 'online';
    return;
  }
  if (!params.ticket || !params.socket) {
    netStatus = 'closed';
    netDetail = 'This page needs to be opened from the app. Close it and press Play again.';
    return;
  }
  net = new Net(params.socket, params.ticket, {
    onWelcome: (w) => { session.onWelcome(w); if (net) prefs.attach(net); },
    onJoin: (p) => { session.onJoin(p); audio.play('join'); uiDirty = true; },
    onLeave: (id) => { session.onLeave(id); uiDirty = true; },
    onHost: (id) => { session.onHost(id); uiDirty = true; },
    onMsg: (from, d) => session.onMsg(from, d),
    onSaved: (d) => prefs.onSaved(d),
    onFrame: (o) => { store.receive(o); },
    onDown: () => store.closed(),
    onStatus: (s, d) => { netStatus = s; netDetail = d; uiDirty = true; },
  }, (url) => new WebSocket(url) as never, () => performance.now(), NET_CONFIG);
  net.connect();
  reportSeen();
  document.addEventListener('visibilitychange', () => {
    net?.setYield(document.hidden);
    reportSeen();
    if (document.hidden) prefs.flush();
  });
  globalThis.addEventListener('pagehide', () => prefs.flush());
}

function reactToPhase(f: Frame | null): void {
  const ph = session.phase();
  if (ph === PH_RESULTS && prevPh === PH_PLAY && f) {
    const me = session.me();
    bestBefore = 0;
    if (tookSeat(me)) { bestBefore = prefs.stats.best; prefs.addGame(f.phase === 'won', f.wave, me.kills); }
  }
  const st = session.state();
  const joined = st && joinNotice(crewSeen, st, session.you);
  if (joined) { fx.notice = { text: joined, t: 0, good: true }; uiDirty = true; }
  crewSeen = st && ph === PH_PLAY ? { seed: st.seed, crew: st.crew } : null;
  if (ph !== prevPh) { bestBefore = ph === PH_RESULTS ? bestBefore : 0; reset(); uiDirty = true; }
  prevPh = ph;
}

function model(frame: Frame | null): UiModel {
  return {
    screen,
    net: { status: netStatus, detail: netDetail },
    st: screen === 'play' ? session.state() : null,
    frame: screen === 'play' ? frame : null,
    you: session.you,
    slot: session.slot(),
    hostId: session.hostId,
    prefs: prefs.prefs,
    stats: prefs.stats,
    bestBefore,
    muted,
    shop,
    cell,
    selected,
    notice: fx.notice?.text ?? '',
    noticeGood: fx.notice?.good ?? false,
    rtt: net ? Math.round(net.rttMs) : 0,
  };
}

let last = performance.now();
let hold = false;
let uiAt = 0;

function tick(now: number): void {
  const dt = hold ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  t += dt;
  const playing = screen === 'play';
  quiet = !playing;
  session.update(dt);
  if (!playing) demo.update(dt, (e) => fx.events(e));
  fx.update(dt);
  const frame = playing ? session.frame(now) : demo.frame();
  const st = session.state();
  towerAt = new Map((frame?.towers ?? []).map((r) => [r[0], { x: r[3] + 0.5, y: r[4] + 0.5 }]));
  if (playing) reactToPhase(frame);
  if (selected && !frame?.towers.some((r) => r[0] === selected)) { selected = 0; uiDirty = true; }
  const rs = ui.reserve;
  renderer.setRect(rs.x, rs.y, rs.w, rs.h);
  const slot = session.slot();
  const pointed = input.touch ? cell : hover;
  const ghost = shop >= 0 && slot >= 0 && playing ? (cursor ?? pointed) : null;
  const cost = shop >= 0 ? priceOf(shop, (frame?.towers ?? []).filter((r) => r[1] === slot && r[2] === shop).length) : 0;
  const scene: Scene = {
    frame: playing && session.phase() === 0 ? null : frame,
    level: playing ? st?.settings.level ?? 0 : 0,
    t, fx, colors: COLORS, selected, cursor: playing ? cursor : null,
    placing: ghost ? { kind: shop, cx: ghost[0], cy: ghost[1], ok: freeCell(frame, ghost[0], ghost[1]) && slotMoney(frame) >= cost } : null,
    hint: playing && session.phase() === PH_PLAY && needsFirstTower(frame, slot) ? firstSpot(LEVELS[st?.settings.level ?? 0], frame?.towers ?? []) : null,
    hover: playing && !input.touch && shop < 0 && session.phase() === PH_PLAY ? hover : null,
    lives: playing && frame ? frame.lives : 99,
    maxLives: DIFFICULTIES[st?.settings.diff ?? 1].lives,
  };
  renderer.render(scene);
  if (playing && frame && frame.phase === 'wave') audio.setIntensity(Math.min(1, frame.enemies.length / 40));
  if (uiDirty || now - uiAt > 100) {
    uiAt = now;
    uiDirty = false;
    ui.update(model(frame));
  }
}

function exposeTestHooks(): void {
  (globalThis as unknown as Record<string, unknown>).__siege = {
    session, ui, renderer, fx, prefs, input, demo, audio,
    play: () => ui.handlers.play(),
    screen: () => screen,
    status: () => ({ status: netStatus, detail: netDetail }),
    state: () => session.state(),
    frame: () => session.frame(performance.now()),
    sim: () => session.host?.sim ?? null,
    bestCell: (kind: number) => (session.host?.sim ? bestCell(session.host.sim, kind) : null),
    hintCell: () => firstSpot(LEVELS[session.state()?.settings.level ?? 0], session.frame(performance.now())?.towers ?? []),
    drop: () => net?.kick(),
    hold: (on: boolean) => { hold = on; },
    step: (sec: number) => { for (let i = 0; i < Math.round(sec * 30); i++) { session.update(1 / 30); fx.update(1 / 30); } },
    shopKind: () => shop,
    selected: () => selected,
    toScreen: (x: number, y: number) => renderer.toScreen(x, y),
    rect: () => ({ ...ui.reserve, cs: renderer.cs, rotated: renderer.rotated }),
  };
}

startNet();
if (params.test || params.solo) exposeTestHooks();
requestAnimationFrame(frameLoop((cb) => requestAnimationFrame(cb), tick));
