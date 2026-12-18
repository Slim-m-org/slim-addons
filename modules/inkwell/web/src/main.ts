import { Sound } from './audio.ts';
import { Career } from './career.ts';
import { Net, type NetStatus } from './net.ts';
import { DEFAULTS, Prefs, type Settings } from './prefs.ts';
import { Session } from './session.ts';
import { mulberry32 } from './util.ts';
import { h, setText, toggle } from './ui/dom.ts';
import { howToPlay, settingsSheet } from './ui/modals.ts';
import { LobbyScreen } from './ui/lobby.ts';
import { PlayScreen } from './ui/play.ts';
import { ResultsScreen } from './ui/results.ts';
import { StartScreen } from './ui/start.ts';
import { CSS, CSS2 } from './ui/styles.ts';
import type { Actions, Shot, View } from './ui/types.ts';

interface Params { ticket: string; socket: string; test: boolean }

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
  };
}

const params = readParams();
const style = document.createElement('style');
style.textContent = CSS + CSS2;
document.head.append(style);

const settings: Settings = { ...DEFAULTS };
const sound = new Sound();
let net: Net | null = null;
let netStatus: NetStatus = 'connecting';
let netDetail = '';
const SEAT_KEY = 'inkwell-seated';
let entered = false;
try {
  entered = sessionStorage.getItem(SEAT_KEY) === '1';
} catch {
  entered = false;
}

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

const prefs = new Prefs({
  read: () => ({ ...settings }),
  apply: (saved) => {
    Object.assign(settings, saved);
    applySettings();
    play.pickColor(settings.color, false);
    play.pickWidth(settings.width, false);
  },
  send: (value) => (net ? net.save(value) : false),
});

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
    try {
      sessionStorage.setItem(SEAT_KEY, '1');
    } catch {
      // Private mode: the seat just is not remembered.
    }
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
const results = new ResultsScreen(actions);
play.onBrush = () => {
  settings.color = play.brush.color;
  settings.width = play.brush.width;
  prefs.changed();
};
const banner = h('div', { class: 'banner' });
const root = h('div', { attrs: { id: 'app' } },
  h('div', { class: 'blobs' }, h('i', { class: 'blob a' }), h('i', { class: 'blob b' }), h('i', { class: 'blob c' })),
  start.el, lobby.el, play.el, results.el, how.modal, prefsSheet.modal, banner);
document.body.append(root);

function screenFor(): 'start' | 'lobby' | 'play' | 'results' {
  const phase = session.state?.phase;
  if (!entered || !phase) return 'start';
  if (phase === 'lobby') return 'lobby';
  if (phase === 'results') return 'results';
  return 'play';
}

const gallery: Shot[] = [];
let lastScreen = '';
let lastPhase = '';
let lastTurn = -1;
let wasGuessed = false;
let tickSecond = -1;

function view(): View {
  return { s: session, online: netStatus === 'online', detail: netDetail, entered, gallery };
}

let lastTurnShot = -1;

function shootGallery(turn: number, word: string, by: string): void {
  if (turn === lastTurnShot) return;
  lastTurnShot = turn;
  setTimeout(() => {
    const url = play.canvas.snapshot();
    if (url) gallery.push({ turn, word, by, url });
  }, 150);
}

function track(): void {
  const st = session.state;
  if (!st) return;
  const me = session.me;
  if (st.turn !== lastTurn) {
    wasGuessed = false;
    lastTurn = st.turn;
  }
  if (me?.guessed && !wasGuessed && st.phase === 'draw') {
    wasGuessed = true;
    const elapsed = st.settings.drawSec * 1000 - session.left();
    career.stats.solved(me.gain, Math.round(elapsed / 100));
  }
  if (st.phase !== lastPhase) {
    if (st.phase === 'lobby') {
      gallery.length = 0;
      lastTurnShot = -1;
    }
    if (st.phase === 'reveal') shootGallery(st.turn, st.pattern, session.nameOf(st.drawer));
    if (st.phase === 'reveal' && st.drawer === session.selfId) {
      career.stats.drawn(me?.gain ?? 0, st.players.some((p) => p.id !== st.drawer && p.guessed));
    }
    if (st.phase === 'results') {
      const top = st.players.slice().sort((a, b) => b.score - a.score)[0];
      career.stats.gameOver(top?.id === session.selfId);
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
  else results.update(v);
  const quiet = which !== 'start' && netStatus === 'online' && session.hostQuiet;
  const bad = netStatus === 'reconnecting' || (netStatus === 'closed' && which !== 'start');
  toggle(banner, 'on', bad || quiet);
  toggle(banner, 'bad', netStatus === 'closed');
  if (bad) setText(banner, netStatus === 'closed' ? netDetail || 'Disconnected' : 'Connection lost, reconnecting...');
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
  }, (url) => new WebSocket(url) as never, () => performance.now());
  net.connect();
  const keep = (): void => {
    prefs.flush();
    career.save(performance.now(), true);
  };
  document.addEventListener('visibilitychange', () => document.hidden && keep());
  window.addEventListener('pagehide', keep);
}

document.addEventListener('keydown', (e) => {
  const typing = (e.target as HTMLElement | null)?.tagName === 'INPUT';
  if (e.key === 'Escape') {
    how.close();
    prefsSheet.close();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) {
    e.preventDefault();
    session.undo();
    return;
  }
  if (typing || !session.canDraw()) {
    if (!typing && lastScreen === 'play' && e.key === 'Enter') play.focusInput();
    return;
  }
  if (e.key >= '1' && e.key <= '3') play.pickWidth(Number(e.key) - 1);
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
    settings,
  };
}
