import '../../../../web-shared/src/hostvisible.js';
import { Attention, alertFor, easyToMiss, needsMe, titleFor, type Alert } from './attention.ts';
import { CUES } from './audio.ts';
import { Sound } from '../../../../web-shared/src/sound.ts';
import { botAct } from './rules/bot.ts';
import type { Act } from './rules/game.ts';
import { Net, type NetStatus } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from './netconfig.ts';
import { cleanSettings, DEFAULTS, type Settings } from './prefs.ts';
import { Prefs } from '../../../../web-shared/src/prefs.ts';
import { listSaves, loadSave, recoverTable, sat, Saver, type SharedLike } from './save.ts';
import { Session } from './session.ts';
import { SLIM_UI_CSS } from '../../../../web-shared/src/slim-ui.css.js';
import { startWhatsNew, type SeenStore } from '../../../../web-shared/src/whatsnew.ts';
import { createStore } from '../../../../web-shared/src/store.js';
import { BIRD_INDEX } from './data/index.ts';
import { themeOf } from './theme.ts';
import { Tutorial, STEPS } from './tutorial.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { h, setText, toggle } from '../../../../web-shared/src/dom.ts';
import { DeckSheet } from './ui/deck.ts';
import { hidePreview } from './ui/hover.ts';
import { LobbyScreen } from './ui/lobby.ts';
import { PlayScreen } from './ui/play.ts';
import { ResultsScreen } from './ui/results.ts';
import { rulesSheet } from './ui/rules.ts';
import { CardSheet, settingsSheet, sheet } from './ui/sheets.ts';
import { StartScreen } from './ui/start.ts';
import { CSS } from './ui/styles.ts';
import { NO_MODE, type Env, type Model } from './ui/types.ts';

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
  return { ticket: (q.get('t') ?? '').slice(0, 512), socket: /^wss?:\/\//.test(socket) ? socket.slice(0, 1024) : '', test: q.get('test') === '1', theme: themeOf(raw) };
}

const params = readParams();
const style = document.createElement('style');
style.textContent = SLIM_UI_CSS + CSS;
document.head.append(style);
document.documentElement.classList.toggle('light', params.theme === 'light');

const settings: Settings = { ...DEFAULTS };
const sound = new Sound(CUES);
let net: Net | null = null;
let netStatus: NetStatus = 'connecting';
let netDetail = '';
let entered = false;
let tutorial: Tutorial | null = null;
const attention = new Attention();
const baseTitle = document.title;
let callout: Alert | null = null;
let dismissed = '';
let turnAt = 0;

const store = createStore((frame: unknown) => {
  if (!net) throw new Error('offline');
  net.store(frame);
});
const shared = (): SharedLike | null => (store.limits?.shared ? (store.shared as unknown as SharedLike) : null);
const saver = new Saver(shared, () => Date.now());
startWhatsNew({ store: () => (store.limits ? (store as unknown as SeenStore) : null), atMenu: () => ['start', 'lobby'].includes(screenFor()) });

const session = new Session({
  transport: { send: (to, json) => (net ? net.send(to, json) : false) },
  clock: () => performance.now(),
  rnd: mulberry32(Math.floor(Math.random() * 2 ** 31)),
  events: {
    changed: () => undefined,
    cue: () => undefined,
    notes: (n) => session.view && play.enqueue(n, session.view),
  },
  recover: async (tid) => {
    const s = shared();
    return s ? recoverTable(s, tid) : null;
  },
  saved: (t) => saver.changed(t),
});

const prefs = new Prefs<Settings>({
  read: () => ({ ...settings }),
  apply: (saved) => {
    Object.assign(settings, saved);
    applySettings();
  },
  send: (value) => (net ? net.save(value) : false),
}, cleanSettings);

function applySettings(): void {
  sound.set(settings.sfx, settings.music);
  document.body.classList.toggle('nomotion', !settings.motion);
  play.steps.motion = settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (lastScreen === 'play') play.update();
}

const cards = new CardSheet({ on: () => settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches });
const rules = rulesSheet();
const prefsSheet = settingsSheet(settings, () => {
  applySettings();
  prefs.changed();
}, () => sound.cue('click'));
const info = sheet('Table info', true);
const deck = new DeckSheet(cards);

const env: Env = {
  get model(): Model {
    return tutorial ?? session;
  },
  cards,
  get hints() {
    return settings.hints;
  },
  cue: (n) => sound.cue(n),
} as Env;

const menu = sheet('Menu');
const ruleSheet = sheet('Rule');
const play = new PlayScreen(env, {
  menu: () => menu.open(),
  deck: () => deck.open(env.model.view),
  rule: (title, text) => {
    ruleSheet.title(title);
    ruleSheet.body.replaceChildren(h('p', { text }));
    ruleSheet.open();
  },
});
const menuBtn = (label: string, go: () => void): HTMLElement => h('button', { class: 'ui-btn', text: label, on: { click: () => { menu.close(); go(); } } });
menu.body.append(
  menuBtn('Table: market, seasons, goals, log', () => {
    info.body.replaceChildren(...play.infoPanels());
    info.open();
  }),
  menuBtn('Deck and every bird', () => deck.open(env.model.view)),
  menuBtn('Rules', () => rules.open()),
  menuBtn('Settings', () => prefsSheet.open()));


const start = new StartScreen({
  enter: () => {
    sound.unlock();
    sound.cue('click');
    entered = true;
  },
  tutorial: () => startTutorial(),
  rules: () => rules.open(),
  settings: () => {
    sound.unlock();
    prefsSheet.open();
  },
});

const lobby = new LobbyScreen({
  start: () => {
    sound.unlock();
    session.startGame();
  },
  resume: (s) => {
    const sh = shared();
    if (!sh) return;
    void loadSave(sh, s).then((got) => {
      if (got && session.resumeTable(got.cfg, got.log, s.meta.tid, got.settings)) saver.flushNow(session.table);
      else if (!got) lobby.say('That saved table could not be read. It may be damaged or from another version of the game.');
    }, () => lobby.say('That saved table could not be loaded just now. Try again in a moment.'));
  },
  drop: (s) => {
    void saver.drop(s.meta.tid).then(() => {
      lobby.saved = lobby.saved.filter((x) => x.meta.tid !== s.meta.tid);
      savedAt = -1e9;
    });
  },
  rounds: (n) => session.lobbyDo((t) => { t.rounds = n; }),
  bot: (add) => session.lobbyDo((t) => (add ? t.addBot() : t.removeBot())),
  autopilot: (on) => session.lobbyDo((t) => { t.autopilot = on; }),
  level: (l) => session.lobbyDo((t) => { t.level = l; }),
  swap: (on) => session.lobbyDo((t) => { t.swap = on; }),
});
const results = new ResultsScreen(() => {
  const old = session.table?.tid;
  session.again();
  if (old && session.table && session.table.tid !== old) void saver.drop(old);
});
const banner = h('div', { class: 'ui-notice banner', attrs: { role: 'status' }, on: { click: () => { dismissed = callout?.key ?? ''; } } });
const tutText = h('p');
const tutNext = h('button', { class: 'ui-btn ui-btn--primary ui-btn--sm', text: 'Next' });
const tutSkip = h('button', { class: 'ui-btn ui-btn--sm', text: 'Leave the lesson' });
const tutNote = h('p', { class: 'ui-dim' });
const tut = h('div', { class: 'ui-panel tut' }, tutText, tutNote, h('div', { class: 'row' }, tutNext, tutSkip));
play.el.insertBefore(tut, play.el.querySelector('.dock'));
const root = h('div', { attrs: { id: 'app' } }, start.el, lobby.el, play.el, results.el, menu.modal, ruleSheet.modal, rules.modal, prefsSheet.modal, info.modal, deck.el, cards.el, banner);
document.body.append(root);

function startTutorial(): void {
  sound.unlock();
  tutorial = new Tutorial(() => refreshTutorial(), (n, v) => play.enqueue(n, v));
  play.steps.lines = [];
  play.viewSeat = -1;
  play.mode = { ...NO_MODE };
  refreshTutorial();
}

function endTutorial(): void {
  tutorial = null;
  play.steps.lines = [];
  tut.classList.remove('on');
}

function refreshTutorial(): void {
  if (!tutorial) return;
  const t = tutorial;
  tut.classList.add('on');
  setText(tutText, STEPS[Math.min(t.step, STEPS.length - 1)].text);
  setText(tutNote, t.rejected);
  const waiting = !!t.current.expect;
  tutNext.style.display = waiting ? 'none' : '';
  setText(tutNext, t.finished ? 'Done' : 'Next');
  play.update();
}

tutNext.addEventListener('click', () => {
  if (tutorial?.finished) endTutorial();
  else tutorial?.next();
});
tutSkip.addEventListener('click', endTutorial);
play.onUpdated = () => {
  if (!tutorial) return;
  const sels = tutorial.current.glow?.(play.mode.k, tutorial.view as never) ?? [];
  for (const el of document.querySelectorAll('.glow')) el.classList.remove('glow');
  for (const sel of sels) for (const el of [...play.el.querySelectorAll(sel)].slice(0, 6)) el.classList.add('glow');
};

let lastScreen = '';
function screenFor(): 'start' | 'lobby' | 'play' | 'results' {
  if (tutorial) return 'play';
  if (!entered) return 'start';
  const v = session.view;
  if (!v) return 'lobby';
  return v.phase === 'over' ? 'results' : 'play';
}

let savedAt = -1e9;
function refreshSaves(now: number): void {
  const sh = shared();
  if (!sh || !session.isHost || now - savedAt < 15000) return;
  savedAt = now;
  void listSaves(sh).then((l) => {
    lobby.saved = l.filter((s) => (!session.table || s.meta.tid !== session.table.tid) && sat(s, session.myUid, session.myName));
  }, () => undefined);
}

let lastKey = '';
function render(): void {
  const which = screenFor();
  toggle(start.el, 'on', which === 'start');
  toggle(lobby.el, 'on', which === 'lobby');
  toggle(play.el, 'on', which === 'play');
  toggle(results.el, 'on', which === 'results');
  const now = performance.now();
  const key = `${which}.${session.view?.v}.${session.lobby ? JSON.stringify(session.lobby) : ''}.${session.priv?.v}.${session.nudgeLine()}.${session.nudgeNote().replace(/\d+ s/, '')}.${session.peers.size}.${lobby.saved.length}.${lobby.noticeKey()}.${session.ended}`;
  if (which === 'start') start.update({ online: netStatus === 'online', detail: netDetail, here: session.peers.size, running: !!session.lobby?.started });
  if (key !== lastKey || which !== lastScreen) {
    lastKey = key;
    if (which === 'lobby') lobby.update(session, Date.now());
    else if (which === 'play' && !tutorial) {
      play.update();
      if (deck.isOpen) deck.refresh(session.view);
    }
    else if (which === 'results') results.update(session);
  }
  if (which !== lastScreen) {
    hidePreview();
    deck.close();
  }
  const note = play.el.querySelector('.nudgenote');
  if (note && note.textContent !== session.nudgeNote()) setText(note as HTMLElement, session.nudgeNote());
  if (which !== 'play') play.steps.hideRecap();
  if (which === 'results' && lastScreen !== 'results') sound.cue('end');
  lastScreen = which;
  if (which === 'lobby') refreshSaves(now);
  lobby.noSave = shared() === null;
  const quiet = which !== 'start' && !tutorial && netStatus === 'online' && session.hostQuiet;
  const bad = !tutorial && (netStatus === 'reconnecting' || (netStatus === 'closed' && which !== 'start'));
  const ended = session.ended !== '' && !tutorial;
  const trouble = bad || quiet || ended || session.recovering || session.lostNote !== '';
  const call = !trouble && callout !== null && callout.key !== dismissed;
  toggle(banner, 'on', trouble || call);
  toggle(banner, 'ui-notice--bad', netStatus === 'closed' || ended);
  toggle(banner, 'ui-notice--call', call);
  if (ended) setText(banner, session.ended);
  else if (session.recovering) setText(banner, 'Picking the table up from where it was saved...');
  else if (bad) setText(banner, netStatus === 'closed' ? netDetail || 'Disconnected' : 'Connection lost. Reconnecting...');
  else if (quiet) setText(banner, 'Waiting for the host to reconnect...');
  else if (session.lostNote) setText(banner, session.lostNote);
  else if (call) setText(banner, callout?.text ?? '');
}

function frame(): void {
  requestAnimationFrame(frame);
  try {
    render();
  } catch {
    // One bad frame must not stop the next one from being drawn.
  }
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
    onFrame: (o) => store.receive(o),
    onDown: () => store.closed(),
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
  document.addEventListener('visibilitychange', () => {
    net?.setYield(document.hidden);
    if (document.hidden) prefs.flush();
  });
  globalThis.addEventListener('pagehide', () => prefs.flush());
}

// Escape closes the sheet on top and nothing else; the later in the page, the higher it sits.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const stack: Array<{ el: HTMLElement; close(): void }> = [menu, ruleSheet, rules, prefsSheet, info, deck, { el: cards.el, close: () => cards.el.classList.remove('on') }]
    .map((x) => ('modal' in x ? { el: x.modal, close: x.close } : x));
  stack.filter((x) => x.el.classList.contains('on')).pop()?.close();
});
document.addEventListener('pointerdown', () => sound.unlock(), { once: true });
document.addEventListener('visibilitychange', () => {
  session.reportHidden(document.hidden);
  if (document.hidden && session.isHost) saver.flushNow(session.table);
});
globalThis.addEventListener('pagehide', () => {
  if (session.isHost) saver.flushNow(session.table);
});
// Runs on the timer, not on the drawing loop, which stops while the page is hidden.
function watchTurn(): void {
  if (tutorial) {
    callout = null;
    document.title = baseTitle;
    return;
  }
  const mine = needsMe(session.view, session.priv, session.seat);
  const ping = attention.step(mine, session.nudgedAt, session.nudgedBy, session.view?.phase);
  if (ping) {
    sound.cue(ping.kind === 'nudge' ? 'nudge' : 'turn');
    play.pulse();
    if (ping.kind === 'turn') turnAt = performance.now();
  }
  const glance = { hidden: document.hidden, focused: document.hasFocus(), width: innerWidth, height: innerHeight };
  callout = alertFor(mine, { by: session.nudgedBy, at: session.nudgedAt, now: performance.now() }, easyToMiss(glance), { key: String(attention.turn), age: performance.now() - turnAt });
  document.title = titleFor(baseTitle, callout, glance.hidden || !glance.focused);
}

setInterval(() => {
  session.tick();
  watchTurn();
  tutorial?.tick(100);
}, 100);
applySettings();
startNet();
requestAnimationFrame(frame);

if (params.test) {
  (globalThis as unknown as Record<string, unknown>).__nestling = {
    session, play, settings, sound, deck, net: () => ({ status: netStatus, detail: netDetail }), enter: () => { entered = true; }, screen: () => lastScreen,
    drive: (stop: number) => {
      const t = session.table;
      for (let i = 0; i < 4000 && t?.g && t.g.phase !== 'over' && t.g.round < stop; i++) {
        if (t.g.pend?.kind === 'keep') {
          t.g.seats.forEach((st, k) => !st.goal && (t as unknown as { move(by: number, a: Act): string | null }).move(k, { t: 'k', s: k, i: 0 }));
          session.publish(true);
        } else if (t.g.pend && t.g.pend.seat === session.seat) session.act(botAct(t.g, session.seat, { rnd: Math.random, skill: 1 }));
        else if (t.g.pend && t.g.seats[t.g.pend.seat]?.bot === false) {
          (t as unknown as { move(by: number, a: Act): string | null }).move(t.g.pend.seat, botAct(t.g, t.g.pend.seat, { rnd: Math.random, skill: 1 }));
          session.publish(true);
        } else {
          (t as unknown as { changedAt: number }).changedAt = -1e9;
          session.tick();
        }
      }
    },
    idx: (id: string) => BIRD_INDEX.get(id), tutorial: () => tutorial, startTutorial, saver, store,
    dropSocket: () => (net as unknown as { ws: { close(): void } | null }).ws?.close(),
  };
}
