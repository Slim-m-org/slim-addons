import '../../../../web-shared/src/hostvisible.js';
import { CUES } from './audio.ts';
import { Sound } from '../../../../web-shared/src/sound.ts';
import { setSeatOrder } from './ui/dom.ts';
import { startWhatsNew } from '../../../../web-shared/src/whatsnew.ts';
import { Career } from './career.ts';
import { gameOutcome, tookPart } from './stats.ts';
import { Net, type NetStatus } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from './netconfig.ts';
import { cleanSettings, DEFAULTS, type Settings } from './prefs.ts';
import { Prefs } from '../../../../web-shared/src/prefs.ts';
import { Session } from './session.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { h, setText, toggle } from '../../../../web-shared/src/dom.ts';
import { howToPlay, settingsSheet } from './ui/modals.ts';
import { LobbyScreen } from './ui/lobby.ts';
import { PlayScreen } from './ui/play.ts';
import { ResultsScreen } from './ui/results.ts';
import { StartScreen } from './ui/start.ts';
import { SLIM_UI_CSS } from '../../../../web-shared/src/slim-ui.css.js';
import { CSS } from './ui/styles.ts';
import type { Tool } from './ui/canvasview.ts';
import type { Shot } from './ui/gallery.ts';
import type { Actions, View } from './ui/types.ts';
import { parseCustom } from './custom.ts';
import { followTheme, themeOf } from './theme.ts';
import { followViewport } from './viewport.ts';

interface Params { ticket: string; socket: string; test: boolean; theme: 'light' | 'dark' }

function readParams(): Params {
  let raw = '';
  try {
    raw = location.hash.slice(1);
  } catch {
    raw = '';
  }
  const q = new URLSearchParams(raw);
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch {
    // The page may not be allowed to rewrite its URL; the fragment then stays.
  }
  const socket = q.get('s') ?? '';
  return {
    ticket: (q.get('t') ?? '').slice(0, 512),
    socket: /^wss?:\/\//.test(socket) ? socket.slice(0, 1024) : '',
    test: q.get('test') === '1',
    theme: themeOf(raw),
  };
}

const params = readParams();
const style = document.createElement('style');
style.textContent = SLIM_UI_CSS + CSS;
document.head.append(style);
followTheme(document, params.theme, () => location.hash);

const settings: Settings = { ...DEFAULTS };
const sound = new Sound(CUES);
let net: Net | null = null;
let netStatus: NetStatus = 'connecting';
let netDetail = '';
let entered = false;

const session = new Session({
  transport: { send: (to, json) => (net ? net.send(to, json) : false) },
  clock: () => performance.now(),
  rnd: mulberry32(Math.floor(Math.random() * 2 ** 31)),
  events: {
    changed: () => undefined,
    cue: (name) => sound.cue(name),
  },
});

const career = new Career(() => net, (rows) => start.showBoard(rows));

const prefs = new Prefs<Settings>({
  read: () => ({ ...settings }),
  apply: (saved) => {
    Object.assign(settings, saved);
    applySettings();
    Object.assign(play.brush, { color: settings.color, width: settings.width, custom: settings.custom });
    play.toolbar.refresh();
  },
  send: (value) => (net ? net.save(value) : false),
}, cleanSettings);

function applySettings(): void {
  sound.set(settings.sfx, settings.music);
  document.body.classList.toggle('nomotion', !settings.motion);
}

const how = howToPlay();
const prefsSheet = settingsSheet(settings, () => {
  applySettings();
  prefs.changed();
}, () => sound.cue('click'));

const actions: Actions = {
  enter: () => {
    sound.unlock();
    sound.cue('click');
    entered = true;
  },
  start: () => {
    sound.unlock();
    session.start();
  },
  again: () => session.again(),
  config: (p) => {
    sound.cue('click');
    session.setSettings(p);
  },
  guess: (t) => session.guess(t),
  pick: (i) => {
    sound.cue('pick');
    session.pick(i);
  },
  hint: () => {
    sound.cue('hint');
    session.hint();
  },
  undo: () => session.undo(),
  redo: () => session.redo(),
  customWords: (text) => {
    const parsed = parseCustom(text);
    session.setSettings({ custom: parsed.kept });
    return parsed;
  },
  clear: () => session.clear(),
  how: () => {
    sound.unlock();
    how.open();
  },
  settings: () => {
    sound.unlock();
    prefsSheet.open();
  },
  click: () => sound.cue('nope'),
};

const start = new StartScreen(actions);
const lobby = new LobbyScreen(actions);
const play = new PlayScreen(actions, session.board, () => session);
const gallery: Shot[] = [];
const results = new ResultsScreen(actions, () => gallery);
play.onBrush = () => {
  settings.color = play.brush.color;
  settings.width = play.brush.width;
  settings.custom = play.brush.custom;
  prefs.changed();
};
const banner = h('div', { class: 'ui-notice banner' });
const root = h('div', { attrs: { id: 'app' } },
  start.el, lobby.el, play.el, results.el, how.modal, prefsSheet.modal, results.lightbox.el, banner);
followViewport(root);
document.body.append(root);

function screenFor(): 'start' | 'lobby' | 'play' | 'results' {
  const phase = session.state?.phase;
  if (!entered || !phase) return 'start';
  if (phase === 'lobby') return 'lobby';
  if (phase === 'results') return 'results';
  return 'play';
}

startWhatsNew({ store: () => career.ownStore(), atMenu: () => screenFor() === 'start' });
let lastHold = 0;
let lastScreen = '';
let lastPhase = '';
let lastTurn = -1;
// Set once this page took part in a turn, so joining at the results screen or only watching the last turn counts nothing.
let playedThisGame = false;
let wasGuessed = false;
let tickSecond = -1;

function view(): View {
  return { s: session, online: netStatus === 'online', detail: netDetail, entered, gallery };
}

let lastTurnShot = -1;

function shootGallery(turn: number, word: string, by: string): void {
  if (turn === lastTurnShot || session.board.items.length === 0) return;
  lastTurnShot = turn;
  gallery.push({ turn, word, by, items: session.board.items.slice(), fills: play.canvas.snapshotFills() });
}

function track(): void {
  const st = session.state;
  if (!st) return;
  const me = session.me;
  if (tookPart(st.phase, me)) playedThisGame = true;
  if (st.turn !== lastTurn) {
    wasGuessed = false;
    lastTurn = st.turn;
    play.resetTool();
  }
  if (me?.guessed && !wasGuessed && st.phase === 'draw') {
    wasGuessed = true;
    const elapsed = (st.total ?? st.settings.drawSec * 1000) - session.left();
    career.stats.solved(me.gain, Math.round(elapsed / 100));
  }
  if (st.phase !== lastPhase) {
    results.lightbox.close();
    if (st.phase === 'lobby') {
      playedThisGame = false;
      gallery.length = 0;
      lastTurnShot = -1;
    }
    if (st.phase === 'reveal') shootGallery(st.turn, st.pattern, session.nameOf(st.drawer));
    if (st.phase === 'reveal' && st.drawer === session.selfId) {
      career.stats.drawn(me?.gain ?? 0, st.players.some((p) => p.id !== st.drawer && p.guessed));
    }
    if (st.phase === 'results') {
      const out = gameOutcome(st.players.map((p) => p.score), me?.score, playedThisGame);
      if (out.counted) career.stats.gameOver(out.won);
      career.save(performance.now(), true);
    }
    if (st.phase === 'draw' && !session.isDrawer && matchMedia('(pointer: fine)').matches) play.focusInput();
    lastPhase = st.phase;
  }
  const secs = Math.ceil(session.left() / 1000);
  if (st.phase === 'draw' && secs <= 5 && secs > 0 && secs !== tickSecond) sound.cue('tick');
  tickSecond = secs;
}

function render(): void {
  setSeatOrder(session.state?.players.map((p) => p.id) ?? []);
  const which = screenFor();
  toggle(start.el, 'on', which === 'start');
  toggle(lobby.el, 'on', which === 'lobby');
  toggle(play.el, 'on', which === 'play');
  toggle(results.el, 'on', which === 'results');
  if (which !== lastScreen) {
    lastScreen = which;
    if (which === 'lobby') lobby.el.scrollTop = 0;
    if (which === 'play') requestAnimationFrame(() => play.canvas.fit());
  }
  const v = view();
  if (which === 'start') {
    start.update(v);
    career.refresh(performance.now());
  } else if (which === 'lobby') lobby.update(v);
  else if (which === 'play') play.update(v);
  else {
    results.update(v);
    if (results.lightbox.isOpen && performance.now() - lastHold > 15000) {
      lastHold = performance.now();
      session.hold();
    }
  }
  const quiet = which !== 'start' && netStatus === 'online' && session.hostQuiet;
  const bad = netStatus === 'reconnecting' || (netStatus === 'closed' && which !== 'start');
  toggle(banner, 'on', bad || quiet);
  toggle(banner, 'bad', netStatus === 'closed');
  if (bad) setText(banner, netStatus === 'closed' ? netDetail || 'Disconnected' : 'Connection lost. Reconnecting...');
  else if (quiet) setText(banner, 'Waiting for the host to reconnect...');
}

function frame(): void {
  track();
  render();
  requestAnimationFrame(frame);
}

function startNet(): void {
  if (!params.ticket || !params.socket) {
    netStatus = 'closed';
    netDetail = 'This page needs to be opened from the app. Close it and press Play again.';
    return;
  }
  let wasOnline = false;
  net = new Net(params.socket, params.ticket, {
    onWelcome: (w) => {
      session.onWelcome(w);
      net?.load();
      prefs.flush();
      if (wasOnline) session.resync();
      wasOnline = true;
    },
    onFrame: (o) => career.onFrame(o),
    onDown: () => career.onDown(),
    onSaved: (d) => prefs.onSaved(d),
    onStored: (ok) => prefs.onStored(ok),
    onJoin: (p) => session.onJoin(p),
    onLeave: (id) => session.onLeave(id),
    onHost: (id) => session.onHost(id),
    onMsg: (from, d) => session.onMsg(from, d),
    onStatus: (s, d) => {
      netStatus = s;
      netDetail = d;
    },
  }, (url) => new WebSocket(url) as never, () => performance.now(), NET_CONFIG);
  net.connect();
  const keep = (): void => {
    prefs.flush();
    career.save(performance.now(), true);
  };
  document.addEventListener('visibilitychange', () => {
    net?.setYield(document.hidden);
    if (document.hidden) keep();
  });
  window.addEventListener('pagehide', keep);
}

const TOOL_KEYS: Record<string, Tool> = { b: 'pen', p: 'pen', e: 'eraser', l: 'line', r: 'rect', o: 'ellipse', f: 'fill', g: 'fill' };

document.addEventListener('keydown', (e) => {
  const typing = (e.target as HTMLElement | null)?.tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'range';
  const key = e.key.toLowerCase();
  if (e.key === 'Escape') {
    how.close();
    prefsSheet.close();
    results.lightbox.close();
    return;
  }
  if (how.modal.classList.contains('on') || prefsSheet.modal.classList.contains('on') || results.lightbox.isOpen) return;
  if ((e.ctrlKey || e.metaKey) && !typing && (key === 'z' || key === 'y')) {
    e.preventDefault();
    if (key === 'y' || e.shiftKey) session.redo();
    else session.undo();
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || !session.canDraw()) {
    if (!typing && lastScreen === 'play' && e.key === 'Enter') play.focusInput();
    return;
  }
  const tb = play.toolbar;
  if (TOOL_KEYS[key]) tb.setTool(TOOL_KEYS[key]);
  else if (key === 's') tb.toggleSolid();
  else if (key === '[') tb.stepWidth(-1);
  else if (key === ']') tb.stepWidth(1);
  else if (key >= '1' && key <= '9') tb.pickSwatch(Number(key) - 1);
  else if (key === '0') tb.pickSwatch(9);
});

document.addEventListener('pointerdown', () => sound.unlock(), { once: true });
setInterval(() => session.tick(), 100);
setInterval(() => career.save(performance.now()), 5000);
applySettings();
startNet();
requestAnimationFrame(frame);

if (params.test) {
  (window as unknown as Record<string, unknown>).__inkwell = {
    session,
    actions,
    enter: () => actions.enter(),
    net: () => ({ status: netStatus, detail: netDetail }),
    dropSocket: () => (net as unknown as { ws: { close(): void } | null }).ws?.close(),
    screen: () => lastScreen,
    play,
    results,
    gallery,
    settings,
  };
}
