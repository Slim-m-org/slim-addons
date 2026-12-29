import '../../../../web-shared/src/safepads.js';
import '../../../../web-shared/src/hostvisible.js';
import { Audio } from './audio.ts';
import { isLight } from './theme.ts';
import type { Handling } from './controls.ts';
import { rebindKey } from './keymap.ts';
import { Bot } from './bot.ts';
import * as C from './consts.ts';
import { drawCell } from './draw.ts';
import { Demo } from './demo.ts';
import { Fx } from './fx.ts';
import { Grid } from './grid.ts';
import { ACTIONS, DEFAULT_KEYS, Input } from './input.ts';
import type { InputHooks } from './input.ts';
import type { Layout } from './layout.ts';
import { Net } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from './netconfig.ts';
import { DEFAULT_PREFS, PrefsStore } from './prefs.ts';
import type { StoreApi } from './prefs.ts';
import { Renderer } from './render.ts';
import type { MainModel, RenderModel } from './render.ts';
import { Session } from './session.ts';
import { cleanBest, plausible } from './prefs.ts';
import { startWhatsNew, type SeenStore } from '../../../../web-shared/src/whatsnew.ts';
import { createStore } from '../../../../web-shared/src/store.js';
import { Ui } from './ui.ts';
import type { UiModel } from './ui-views.ts';
import { playedMatch } from './rounds.ts';
import { PhaseClock, layoutFor, mainOf, minisOf, pickRivals, practiceOf, shifted, shownCount, watchedOf } from './view.ts';
import { PH_COUNTDOWN, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END } from './wire.ts';

interface Params { ticket: string; socket: string; test: boolean; solo: boolean; theme: string }

function readParams(): Params {
  let raw = '';
  try { raw = location.hash.slice(1); } catch { raw = ''; }
  const q = new URLSearchParams(raw);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the page may not rewrite its address */ }
  const socket = q.get('s') ?? '';
  return {
    ticket: (q.get('t') ?? '').slice(0, 512),
    socket: /^wss?:\/\//.test(socket) ? socket.slice(0, 1024) : '',
    test: q.get('test') === '1',
    solo: q.get('solo') === '1',
    theme: q.get('theme') ?? '',
  };
}

const params = readParams();
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let screen: 'start' | 'play' = 'start';
let muted = false;
let net: Net | null = null;
let netStatus = 'connecting';
let netDetail = '';
let quiet = true;
let t = 0;
let uiDirty = true;
let hideResults = false;
let boardTab = 0;
// The leaderboard opens on the mode played last: versus, co-op, race, timed.
const TAB_OF_MODE = [3, 2, 0, 1];
let boardRows: UiModel['board']['rows'] = null;
let boardErr = false;
let rebind: UiModel['rebind'] = null;
let rebindNote = '';
let recordedRd = -1;
let prevPh = -1;
let prevRd = -1;
let prevCount = -1;
let lastWarn = 0;
let autoBot: Bot | null = null;
const perf = { render: 0, frames: 0 };

const canvas = document.createElement('canvas');
canvas.setAttribute('role', 'img');
canvas.setAttribute('aria-label', 'The quarry');
document.body.appendChild(canvas);
const audio = new Audio();
const clockOf = new PhaseClock();
const store = createStore((frame: unknown) => {
  if (!net) throw new Error('no connection');
  net.store(frame);
}) as unknown as StoreApi & { receive(f: unknown): boolean; closed(): void };
startWhatsNew({ store: () => (store.limits ? (store as unknown as SeenStore) : null), atMenu: () => screen === 'start' });

const fx = new Fx({ sound: (n, a, b) => { if (!quiet) audio.play(n, a, b); } }, () => C.ROWS);
const prefs = new PrefsStore(() => { applyPrefs(); uiDirty = true; }, reduced ? { ...DEFAULT_PREFS, shake: 0 } : DEFAULT_PREFS);

const session = new Session({
  send: (to, json) => (net ? net.send(to, json) : false),
  events: (list) => fx.events(list, true),
  handling: () => handling(),
  targetMode: () => prefs.prefs.target,
});

const demo = new Demo((e) => { quiet = true; fx.events(e, true); });

const input = new Input({
  press: (a, down) => { if (screen === 'play') session.press(a, down); if (a === 'target' && down && screen === 'play') cycleTarget(); },
  gesture: () => audio.unlock(),
  blocked: () => ui.modalOpen() || screen !== 'play',
  tabFree: () => screen === 'play' && (session.spectating || !!session.practice),
  menu: () => { if (ui.modalOpen() && !hasModal()) return; if (hasModal()) ui.openModal(null); else if (screen === 'play') ui.openModal('settings'); },
  tap: (x, y) => tapMini(x, y),
  board: () => { const run = session.practice ?? session.local; return screen === 'play' && run && run.engine.alive && !run.frozen && !run.finished ? gestureBox(lastLayout) : null; },
}, document.body);

function hasModal(): boolean { return !!document.querySelector('.ui-overlay:not(.hidden):not(#results):not(#closed)'); }

const ui = new Ui({
  play: () => { screen = 'play'; session.sit(); audio.unlock(); audio.startMusic(); fx.clear(); uiDirty = true; },
  menu: () => { screen = 'start'; uiDirty = true; },
  command: (c) => { session.command(c); uiDirty = true; },
  pref: (p) => prefs.set(p),
  mute: () => { muted = !muted; audio.setMuted(muted); uiDirty = true; },
  click: () => { audio.unlock(); audio.play('click'); },
  press: (a, down) => { audio.unlock(); session.press(a, down, true); if (a === 'target' && down) cycleTarget(); },
  rebind: (action, slot) => startRebind(action, slot),
  resetKeys: () => prefs.set({ keys: { ...DEFAULT_KEYS } }),
  openBoard: (tab) => { boardTab = tab; void loadBoard(); },
  cycleTarget: () => cycleTarget(),
  rerun: () => { session.rerun(); audio.play('go'); uiDirty = true; },
  practice: (on) => {
    if (on) session.startPractice();
    else session.stopPractice();
    uiDirty = true;
  },
  cycleWatch: (dir) => { session.follow(dir); uiDirty = true; },
  hideResults: (on) => { hideResults = on; uiDirty = true; },
});

if (!canvas.getContext('2d')) {
  document.body.textContent = 'This browser cannot draw the game. Try another browser.';
  throw new Error('no 2d canvas');
}
const renderer = new Renderer(canvas, fx);
renderer.resize();
globalThis.addEventListener('resize', () => { renderer.resize(); uiDirty = true; });

// The board and the hold and next panels beside it: a touch there plays, a touch on a rival's board does not.
function gestureBox(l: Layout): NonNullable<ReturnType<InputHooks['board']>> {
  const left = Math.min(l.hold.x, l.board.x);
  const right = Math.max(l.next.x + l.next.w, l.board.x + l.board.w);
  return { ...l.board, area: { x: left, y: l.board.y, w: right - left, h: l.board.h } };
}

function handling(): Handling {
  const p = prefs.prefs;
  return { das: p.das / 1000, arr: p.arr / 1000, sdf: p.sdf, tdas: p.tdas / 1000 };
}

function applyPrefs(): void {
  const p = prefs.prefs;
  audio.setVolumes(p.sfx, p.music);
  fx.shakeScale = reduced ? 0 : p.shake;
  input.keys = p.keys;
  session.setHandling(handling());
  const light = isLight(p.theme, params.theme);
  document.documentElement.classList.toggle('light', light);
  renderer.retheme();
}

function startRebind(action: (typeof ACTIONS)[number], slot: number): void {
  rebind = { action, slot };
  rebindNote = '';
  uiDirty = true;
  input.rebind((code) => {
    rebind = null;
    uiDirty = true;
    if (!code) return;
    const r = rebindKey(prefs.prefs.keys, action, slot, code);
    rebindNote = r.note;
    if (r.keys !== prefs.prefs.keys) prefs.set({ keys: r.keys });
  });
}

async function loadBoard(): Promise<void> {
  uiDirty = true;
  if (boardRows) return;
  try {
    const list = await store.shared.list({ key: 'best' });
    boardRows = list.map((e) => ({ name: e.name || 'Player', mine: e.mine, best: plausible(cleanBest(e.value)) }));
    boardErr = false;
  } catch {
    boardErr = true;
    boardRows = [];
  }
  uiDirty = true;
}

function cycleTarget(): void {
  const local = session.local;
  if (!local || session.state()?.mode !== C.MODE_VERSUS || session.spectating || session.practice) return;
  const next = (local.targetMode + 1) % C.TARGET_NAMES.length;
  local.targetMode = next;
  if (next === C.TARGET_MANUAL) {
    const pick = session.state()?.members.find((m) => m.alive && m.id !== session.you && !m.late);
    local.chosen = session.chosen || pick?.id || '';
  } else prefs.set({ target: next });
  audio.play('aim');
  uiDirty = true;
}

let lastLayout = layoutFor(1280, 720, 0, C.COLS, false);
let shownMinis: ReturnType<typeof minisOf> = [];

// A rival's board and its name, grown to at least 44 px each way so a thumb can find it.
function hitsMini(b: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean {
  const padX = Math.max(6, (44 - b.w) / 2);
  const padY = Math.max(6, (44 - b.h) / 2);
  return x >= b.x - padX && x <= b.x + b.w + padX && y >= b.y - 18 && y <= b.y + b.h + padY;
}

function tapMini(x: number, y: number): boolean {
  const st = session.state();
  if (!st || screen !== 'play') return false;
  const members = shownMinis;
  const hit = lastLayout.minis.findIndex((b) => hitsMini(b, x, y));
  if (hit < 0 || !members[hit]) return false;
  const m = members[hit];
  if (session.local && st.mode === C.MODE_VERSUS && m.alive && !session.out) {
    session.setTarget(m.id);
    audio.play('aim');
  } else if (!session.practice) session.focus = m.id;
  uiDirty = true;
  return true;
}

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
    onWelcome: (w) => { session.onWelcome(w); void prefs.attach(store); },
    onJoin: (p) => { session.onJoin(p); audio.play('join'); uiDirty = true; },
    onLeave: (id) => { session.onLeave(id); uiDirty = true; },
    onHost: (id) => { session.onHost(id); uiDirty = true; },
    onMsg: (from, d) => session.onMsg(from, d),
    onFrame: (o) => { if (o.t === 'welcome' || o.t === 'store') store.receive(o); },
    onStatus: (s, d) => { netStatus = s; netDetail = d; if (s !== 'online') store.closed(); uiDirty = true; },
  }, (url) => new WebSocket(url) as never, () => performance.now(), NET_CONFIG);
  net.connect();
  setInterval(() => session.beat(document.hidden), C.HEARTBEAT_S * 1000);
  document.addEventListener('visibilitychange', () => {
    net?.setYield(document.hidden);
    if (document.hidden) void prefs.flush();
  });
  globalThis.addEventListener('pagehide', () => void prefs.flush());
}

function react(): void {
  const st = session.state();
  if (!st) return;
  if (st.rd !== prevRd) {
    fx.clear();
    prevRd = st.rd;
  }
  const left = clockOf.left(st, performance.now());
  const n = Math.ceil(left);
  if (st.ph === PH_COUNTDOWN && n !== prevCount && n > 0 && screen === 'play') audio.play('tick');
  prevCount = st.ph === PH_COUNTDOWN ? n : -1;
  if (st.ph !== prevPh) phaseChanged(st.ph, st);
  prevPh = st.ph;
  const local = session.local;
  if (local && st.ph === PH_PLAYING && local.engine.alive) {
    const high = C.ROWS - local.engine.grid.top();
    audio.setIntensity((high - 8) / 10);
    if (local.engine.danger && performance.now() - lastWarn > 900) {
      lastWarn = performance.now();
      if (screen === 'play') audio.play('warn');
    }
  } else audio.setIntensity(0);
}

function phaseChanged(ph: number, st: NonNullable<ReturnType<Session['state']>>): void {
  const me = session.me();
  if (ph === PH_PLAYING && prevPh === PH_COUNTDOWN && screen === 'play') audio.play('go');
  if (ph === PH_ROUND_END && screen === 'play') audio.play(me && st.rw === me.slot ? 'win' : 'lose');
  if (ph === PH_MATCH_END && screen === 'play') {
    audio.play(me && st.win === me.slot ? 'win' : 'lose');
    hideResults = false;
    recordMatch(st);
  }
  if (ph === PH_LOBBY) hideResults = false;
  uiDirty = true;
}

function recordMatch(st: NonNullable<ReturnType<Session['state']>>): void {
  const me = session.me();
  if (!playedMatch(me, session.local !== null) || !me || recordedRd === st.rd) return;
  recordedRd = st.rd;
  boardTab = TAB_OF_MODE[st.mode] ?? 0;
  const won = st.win === me.slot;
  const local = session.local;
  prefs.addStats({ matches: 1, wins: won && st.mode !== C.MODE_COOP ? 1 : 0, rounds: 1, lines: local?.engine.lines ?? 0, pieces: local?.engine.placed ?? 0 });
  let value = 0;
  if (st.mode === C.MODE_RACE) value = me.lines >= C.RACE_LINES ? me.fin * 10 : 0;
  else if (st.mode === C.MODE_TIMED) value = me.score;
  else if (st.mode === C.MODE_COOP) value = st.team.score;
  boardRows = null;
  void prefs.record(st.mode, value, won);
}

function demoMain(): MainModel {
  const e = demo.engine;
  return {
    grid: e.grid, cols: C.COLS, piece: e.alive ? e.cur : null, fall: e.fallFrac, ghostY: e.ghostY(), hold: e.holdKind, holdUsed: e.holdUsed, next: e.preview(), pending: 0, danger: false,
    alive: e.alive, stats: [['Score', e.score.toLocaleString('en-US')], ['Rows', String(e.lines)]], place: 0, incoming: null, name: 'Demo', slot: 3, others: [], lanes: [], tag: '',
  };
}

const watchCache = { grid: new Grid() };
// Height kept under the board for the bar a watching player gets.
const WATCH_BAR = 60;

function watchOf(st: ReturnType<Session['state']>): UiModel['watch'] {
  if (!st || !session.watching) return null;
  const name = st.members.find((m) => m.id === session.focus)?.name ?? '';
  const living = st.members.filter((m) => m.alive && !m.late && !m.away).length;
  const me = session.me();
  let lead = 'You are out';
  if (me?.late) lead = 'You join next round';
  else if (me && me.place > 0) lead = `You placed #${me.place}`;
  return { name, line: living > 0 ? `${lead}. ${living} still in.` : `${lead}.`, many: living > 1 };
}

function buildModel(dt: number): { render: RenderModel; ui: UiModel } {
  const w = renderer.width;
  const h = renderer.height;
  const st = session.state();
  const playing = screen === 'play' && !!st && st.ph !== PH_LOBBY;
  const me = session.me();
  const local = session.local;
  const versus = st?.mode === C.MODE_VERSUS;
  const aimed = local && versus && local.targetMode === C.TARGET_MANUAL ? local.chosen : '';
  let main: MainModel | null = null;
  let minis: ReturnType<typeof minisOf> = [];
  let more = 0;
  if (playing && st) {
    const shared = st.mode === C.MODE_COOP;
    const following = !!local && session.out && !shared && hasLiving(st);
    if (session.practice) main = practiceOf(session, me);
    else if (local && !following) main = mainOf(session, me);
    if (!main) main = spectated(st);
    let shown = local && !following ? session.you : session.focus;
    if (session.practice) shown = '';
    const every = shared ? [] : minisOf(session, st, shown, aimed);
    const room = session.watching ? h - WATCH_BAR : h;
    minis = pickRivals(every, shownCount(w, room, every.length, local?.engine.grid.w ?? C.COLS, input.touch, input.touch && !session.watching));
    more = every.length - minis.length;
  }
  shownMinis = minis;
  let layout;
  let main2: MainModel | null = main;
  if (playing && st) layout = layoutFor(w, session.watching ? h - WATCH_BAR : h, minis.length, local?.engine.grid.w ?? C.COLS, input.touch && !session.watching);
  else {
    const wide = w >= 760;
    const area = wide ? { x: Math.min(560, Math.round(w * 0.42)), y: 0, w: w - Math.min(560, Math.round(w * 0.42)), h } : { x: 0, y: Math.round(h * 0.5), w, h: Math.round(h * 0.5) };
    layout = shifted(layoutFor(area.w, area.h, 0, C.COLS, false), area.x, area.y);
    main2 = demoMain();
  }
  lastLayout = layout;
  const left = playing ? clockOf.left(st, performance.now()) : 0;
  const render: RenderModel = { layout, main: main2, minis, countdown: left, more, ghost: prefs.prefs.ghost, t, dt };
  return { render, ui: uiModel(st, me, versus, local !== null) };
}

function hasLiving(st: NonNullable<ReturnType<Session['state']>>): boolean {
  return st.members.some((m) => m.alive && !m.late && !m.away && m.id !== session.you);
}

function spectated(st: NonNullable<ReturnType<Session['state']>>): MainModel | null {
  const others = st.members.filter((m) => !m.late && m.id !== session.you);
  const live = others.filter((m) => m.alive && !m.away);
  const kept = others.find((m) => m.id === session.focus && (m.alive || live.length === 0));
  const pick = kept?.id ?? (live[0] ?? others[0])?.id ?? '';
  if (!pick) return null;
  session.focus = pick;
  const b = session.boards.get(pick);
  const m = st.members.find((x) => x.id === pick);
  return b && m ? watchedOf(b, m, watchCache) : null;
}

function uiModel(st: ReturnType<Session['state']>, me: ReturnType<Session['me']>, versus: boolean, hasLocal: boolean): UiModel {
  const local = session.local;
  const mode = local ? local.targetMode : prefs.prefs.target;
  const chosen = st?.members.find((m) => m.id === local?.chosen)?.name ?? '';
  const targetName = mode === C.TARGET_MANUAL && chosen ? chosen : C.TARGET_NAMES[mode];
  return {
    screen, net: { status: netStatus, detail: netDetail }, st, you: session.you, hostId: session.hostId, isHost: session.isHost, prefs: prefs.prefs, stats: prefs.stats, best: prefs.best, muted,
    idleLeft: Math.max(0, Math.ceil(C.MATCH_END_IDLE - (st?.pt ?? 0))), rtt: net ? Math.round(net.rttMs) : 0, me, playing: hasLocal,
    watch: watchOf(st), practicing: !!session.practice, canPractice: session.canPractice,
    knocked: !!me && !me.late && hasLocal && !!local && !local.engine.alive && st?.ph === PH_PLAYING, canRerun: session.canRerun, targetName: versus ? targetName : '',
    canStart: session.host ? session.host.canStart() : false, hideResults, board: { tab: boardTab, rows: boardRows, err: boardErr }, rebind, rebindNote, keys: prefs.prefs.keys, touch: input.touch, keyboard: input.keyboardUsed || !input.touch,
  };
}

let last = performance.now();
let uiAt = 0;

function tick(now: number): void {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  t += dt;
  input.poll();
  const mine = session.local;
  if (autoBot && mine && !mine.frozen && !mine.finished) autoBot.update(mine.engine, dt);
  session.update(dt);
  const inRound = screen === 'play' && (!!session.local || !!session.practice);
  quiet = !inRound;
  if (!inRound) demo.update(dt);
  fx.update(dt);
  react();
  const p0 = performance.now();
  const m = buildModel(dt);
  renderer.render(m.render);
  perf.render += (performance.now() - p0 - perf.render) * 0.05;
  perf.frames++;
  const local = session.local;
  const st = session.state();
  const live = !!local && local.engine.alive && (st?.ph === PH_PLAYING || st?.ph === PH_COUNTDOWN);
  const practising = !!session.practice;
  ui.setPad(m.render.layout.pad, screen === 'play' && (live || practising) && input.touch, st?.mode === C.MODE_VERSUS && !practising);
  if (uiDirty || now - uiAt > 100) {
    uiAt = now;
    uiDirty = false;
    ui.update(m.ui);
  }
}

function exposeTestHooks(): void {
  (globalThis as unknown as Record<string, unknown>).__sf = {
    session, ui, renderer, fx, prefs, input, demo, audio, store, perf,
    swatch: (ctx: CanvasRenderingContext2D, kind: number, x: number, y: number, size: number) => drawCell(ctx, x, y, size, kind),
    play: () => (document.querySelector('[data-act="play"]') as HTMLElement | null)?.click(),
    screen: () => screen,
    status: () => ({ status: netStatus, detail: netDetail }),
    state: () => session.state(),
    layout: () => lastLayout,
    drop: () => net?.kick(),
    auto: (level: number | null) => { autoBot = level === null ? null : new Bot(level, Math.random); },
    stats: () => (net ? { out: net.msgsOut, in: net.msgsIn, bytesOut: net.bytesOut, bytesIn: net.bytesIn, dropped: net.dropped, maxFrame: net.maxFrameOut } : null),
  };
}

applyPrefs();
startNet();
if (params.test || params.solo) exposeTestHooks();
requestAnimationFrame(tick);
