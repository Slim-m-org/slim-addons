import * as C from './consts.ts';
import { DIFFICULTIES, ENEMIES } from './content.ts';
import { background } from './draw-map.ts';
import { ICON, enemyIcon } from './icons.ts';
import { STUCK_TEXT, leaveApp } from '../../../../web-shared/src/leave.js';
import { LEVELS } from './levels.ts';
import { SLIM_UI_CSS } from '../../../../web-shared/src/slim-ui.css.js';
import { CSS } from './ui.css.ts';
import { dot, mainHtml, playersHtml, sideSig, waveHtml, waveSig } from './ui-side.ts';
import { leftOut } from './seating.ts';
import { nextSpeedVote } from './speed.ts';
import { bestLine, enemyAdvice, esc, leakAdvice, shortMoney } from './ui-text.ts';
import type { SideModel } from './ui-side.ts';
import type { Prefs, Stats } from './prefs.ts';
import type { Frame } from './view.ts';
import { PH_LOBBY, PH_RESULTS } from './wire.ts';
import type { Cmd, Member, StateMsg } from './wire.ts';

export type ModalName = 'help' | 'settings' | 'enemy' | null;

export interface UiModel {
  screen: 'start' | 'play';
  net: { status: string; detail: string };
  st: StateMsg | null;
  frame: Frame | null;
  you: string;
  slot: number;
  hostId: string;
  prefs: Prefs;
  stats: Stats;
  bestBefore: number;
  muted: boolean;
  shop: number;
  cell: [number, number] | null;
  selected: number;
  notice: string;
  noticeGood: boolean;
  rtt: number;
}

export interface UiHandlers {
  play(): void;
  menu(): void;
  command(c: Cmd): void;
  pref(p: Partial<Prefs>): void;
  mute(): void;
  click(): void;
  shop(kind: number): void;
  cancel(): void;
  place(): void;
  deselect(): void;
}

export interface Rect { x: number; y: number; w: number; h: number }


const CLOSED_TEXT: Record<string, string> = {
  room_full: 'The room is full. The game is at its player limit.',
  replaced: 'Server Siege is open in another window.',
  removed: 'You no longer have access to this game.',
  module_off: 'This game was turned off or updated.',
  too_fast: 'The connection was closed for sending too much.',
  too_slow: 'The connection was too slow to keep up.',
};

const TOP = 48;

// A phone held sideways: short, wide and touched. Its map takes the full height.
export const isPhoneLandscape = (w: number, h: number): boolean =>
  h <= 500 && w > h * 1.3 && (globalThis.matchMedia?.('(pointer:coarse)').matches || globalThis.navigator?.maxTouchPoints > 0);
export const landSideWidth = (w: number, h: number): number => Math.max(220, Math.min(260, Math.round(w - h * 1.5)));
const LEVEL_THUMBS = new Map<number, string>();

function thumb(id: number): string {
  let url = LEVEL_THUMBS.get(id);
  if (!url) {
    const src = background(id);
    const cv = document.createElement('canvas');
    cv.width = 224;
    cv.height = 144;
    cv.getContext('2d')!.drawImage(src, 0, 0, 224, 144);
    url = cv.toDataURL('image/png');
    LEVEL_THUMBS.set(id, url);
  }
  return url;
}

// The step the player saw when they pressed, so a double tap buys one step and not two.
const tierOf = (m: UiModel, path: number): number => {
  const row = m.frame?.towers.find((r) => r[0] === m.selected);
  return row ? (path === 1 ? row[6] : row[5]) : 0;
};

export class Ui {
  private modal: ModalName = null;
  private enemyId = 0;
  private sig = new Map<string, string>();
  private last: UiModel | null = null;
  private stuck = false;
  private narrow = false;
  private land = false;
  private readonly el: Record<string, HTMLElement> = {};
  private mapRect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  get handlers(): UiHandlers { return this.h; }

  constructor(private readonly h: UiHandlers) {
    const style = document.createElement('style');
    style.textContent = SLIM_UI_CSS + CSS;
    document.head.appendChild(style);
    const root = document.createElement('div');
    root.id = 'ui';
    const ids = ['probe', 'start', 'lobby', 'top', 'side', 'toast', 'results', 'help', 'settings', 'enemy', 'closed', 'banner'];
    root.innerHTML = [
      '<div id="probe" class="probe"></div>',
      '<section id="start" class="screen"></section>',
      '<section id="lobby" class="lobby hidden"></section>',
      '<header id="top" class="topbar hidden"></header>',
      '<aside id="side" class="side hidden"><div id="wave" class="wave"></div><div id="main"></div><div id="crew"></div></aside>',
      '<div id="toast" class="ui-notice ui-notice--bad hidden" role="status"></div>',
      '<section id="results" class="ui-overlay" role="dialog" aria-modal="true" aria-label="Results"></section>',
      '<section id="help" class="ui-overlay" role="dialog" aria-modal="true" aria-label="How to play"></section>',
      '<section id="enemy" class="ui-overlay" role="dialog" aria-modal="true" aria-label="Enemy details"></section>',
      '<section id="settings" class="ui-overlay" role="dialog" aria-modal="true" aria-label="Settings"></section>',
      '<section id="closed" class="ui-overlay" role="alertdialog" aria-modal="true" aria-label="Disconnected"></section>',
      '<div id="banner" class="ui-notice hidden" style="position:fixed;left:50%;top:54px;transform:translateX(-50%)" role="status"></div>',
    ].join('');
    document.body.appendChild(root);
    for (const id of [...ids, 'wave', 'main', 'crew']) this.el[id] = root.querySelector(`#${id}`) as HTMLElement;
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('input', (e) => this.onInput(e));
    globalThis.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.modal) { this.openModal(null); e.preventDefault(); }
    });
  }

  modalOpen(): boolean {
    const open = (id: string): boolean => !this.el[id].classList.contains('hidden');
    return this.modal !== null || open('start') || open('closed') || open('lobby') || open('results');
  }

  get reserve(): Rect { return this.mapRect; }

  openModal(name: ModalName): void {
    this.modal = name;
    if (this.last) this.update(this.last, true);
    (name ? this.el[name].querySelector('button') as HTMLElement | null : null)?.focus();
  }

  private onClick(e: MouseEvent): void {
    const t = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!t || (t as HTMLButtonElement).disabled) return;
    this.h.click();
    const v = t.dataset.v ?? '';
    const m = this.last;
    switch (t.dataset.act) {
      case 'play': this.h.play(); break;
      case 'retry': location.reload(); break;
      case 'menu': this.openModal(null); this.h.menu(); break;
      case 'leave': leaveApp(() => { this.stuck = true; if (this.last) this.update(this.last, true); }); break;
      case 'enemy': this.enemyId = Number(v); this.openModal('enemy'); break;
      case 'help': this.openModal('help'); break;
      case 'settings': this.openModal('settings'); break;
      case 'close': this.openModal(null); break;
      case 'mute': this.h.mute(); break;
      case 'start': this.h.command({ c: 'start' }); break;
      case 'again': this.h.command({ c: 'again' }); break;
      case 'tolobby': this.h.command({ c: 'lobby' }); break;
      case 'level': this.h.command({ c: 'set', level: Number(v) }); break;
      case 'diff': this.h.command({ c: 'set', diff: Number(v) }); break;
      case 'mode': this.h.command({ c: 'set', endless: v === '1' }); break;
      case 'bots': this.h.command({ c: 'set', bots: Number(v) }); break;
      case 'shake': this.h.pref({ shake: Number(v) }); break;
      case 'shop': this.h.shop(Number(v)); break;
      case 'cancel': this.h.cancel(); break;
      case 'place': this.h.place(); break;
      case 'deselect': this.h.deselect(); break;
      case 'up': if (m) this.h.command({ c: 'up', id: m.selected, path: Number(v) as 0 | 1, lvl: tierOf(m, Number(v)) }); break;
      case 'sell': if (m) this.h.command({ c: 'sell', id: m.selected }); break;
      case 'tgt': if (m) this.h.command({ c: 'tgt', id: m.selected, mode: Number(v) }); break;
      case 'give': this.h.command({ c: 'give', to: Number(t.dataset.to), amt: Number(t.dataset.amt) }); break;
      case 'cover': this.h.command({ c: 'cover', slot: Number(v) }); break;
      case 'speed': if (m?.frame) this.cycleSpeed(m); break;
      case 'ready': if (m?.frame) this.h.command({ c: 'ready', on: !this.isReady(m) }); break;
      default:
    }
    if (t.dataset.act !== 'close' && !t.closest('.ui-sheet')) t.blur?.();
  }

  private cycleSpeed(m: UiModel): void {
    this.h.command({ c: 'speed', v: nextSpeedVote(this.myVote(m), m.frame?.speed ?? 1) });
  }

  private myVote(m: UiModel): number { return m.slot < 0 ? 0 : ((m.frame?.ready ?? 0) >> (4 + m.slot * 2)) & 3; }

  private isReady(m: UiModel): boolean { return m.slot >= 0 && (((m.frame?.ready ?? 0) >> m.slot) & 1) === 1; }

  private onInput(e: Event): void {
    const t = e.target as HTMLInputElement;
    if (t.dataset.pref === 'sfx') this.h.pref({ sfx: Number(t.value) / 100 });
    if (t.dataset.pref === 'music') this.h.pref({ music: Number(t.value) / 100 });
  }

  private put(id: string, html: string): void {
    if (this.sig.get(id) === html) return;
    this.sig.set(id, html);
    this.el[id].innerHTML = html;
  }

  private show(id: string, on: boolean): void {
    this.el[id].classList.toggle('hidden', !on);
    this.el[id].classList.toggle('on', on);
  }

  update(m: UiModel, force = false): void {
    this.last = m;
    if (force) this.sig.clear();
    const st = m.st;
    const closed = m.net.status === 'closed';
    const inGame = m.screen === 'play' && !closed && !!st;
    const ph = st?.ph ?? PH_LOBBY;
    this.show('start', m.screen === 'start' && !closed);
    this.show('closed', closed);
    this.show('banner', m.net.status === 'reconnecting');
    this.show('help', this.modal === 'help');
    this.show('settings', this.modal === 'settings');
    this.show('enemy', this.modal === 'enemy');
    this.show('lobby', inGame && ph === PH_LOBBY && this.modal === null);
    this.show('results', inGame && ph === PH_RESULTS && this.modal === null);
    const playing = inGame && ph !== PH_LOBBY;
    this.show('top', playing);
    this.show('side', playing);
    document.body.classList.toggle('playing', playing);
    this.layout(playing);
    this.paintStart(m);
    this.paintClosed(m);
    this.put('banner', m.net.status === 'reconnecting' ? 'Connection lost. Reconnecting...' : '');
    if (st && inGame) { this.paintLobby(m, st); this.paintResults(m, st); }
    if (playing && st) this.paintGame(m, st);
    this.paintHelp();
    this.paintEnemy();
    this.paintSettings(m);
    const toast = this.el.toast;
    toast.classList.toggle('hidden', !m.notice);
    toast.textContent = m.notice;
    toast.classList.toggle('ui-notice--bad', !m.noticeGood);
  }

  private layout(playing: boolean): void {
    const w = globalThis.innerWidth;
    const h = globalThis.innerHeight;
    this.land = isPhoneLandscape(w, h);
    this.narrow = !this.land && !(w >= 760 && w > h * 1.05);
    document.body.classList.toggle('land', this.land);
    const side = this.el.side;
    side.classList.toggle('narrow', this.narrow);
    side.classList.toggle('focus', !!this.last && (this.last.shop >= 0 || this.last.selected > 0));
    if (!playing) {
      this.mapRect = { x: 0, y: 0, w, h };
      return;
    }
    if (this.land) {
      const [left, right] = this.insets();
      const sw = landSideWidth(w, h);
      const root = document.documentElement.style;
      root.setProperty('--sw', `${sw + right}px`);
      side.style.height = '';
      side.style.width = '';
      this.mapRect = { x: left, y: 0, w: w - sw - right - left, h };
    } else if (this.narrow) {
      const sideH = Math.round(Math.max(250, Math.min(340, h * 0.4)));
      side.style.height = `${sideH}px`;
      side.style.width = '';
      this.mapRect = { x: 0, y: TOP, w, h: h - TOP - sideH };
    } else {
      side.style.height = '';
      side.style.width = '308px';
      this.mapRect = { x: 0, y: TOP, w: w - 308, h: h - TOP };
    }
  }

  private insets(): [number, number] {
    const probe = this.el.probe;
    const cs = getComputedStyle(probe);
    return [Number.parseFloat(cs.paddingLeft) || 0, Number.parseFloat(cs.paddingRight) || 0];
  }

  private paintStart(m: UiModel): void {
    const s = m.stats;
    const stats = s.games > 0 ? `${s.games} games, ${s.wins} won, best wave ${s.best}, ${s.kills} enemies sent home` : 'One to four players defend the server together.';
    const ready = m.net.status === 'online';
    this.put('start', `
      <div class="hero"><h1 class="logo">Server<span>Siege</span></h1>
      <p class="tag-line">Spam, trolls and pop-ups are coming for the server. Build, upgrade, hold the line.</p>
      <div class="row"><button class="ui-btn ui-btn--primary ui-btn--lg" data-act="play" ${ready ? '' : 'disabled'} id="playBtn">${ICON.play} ${ready ? 'Play' : 'Connecting...'}</button></div>
      <div class="row">
        <button class="ui-btn" data-act="help">${ICON.help} How to play</button>
        <button class="ui-btn" data-act="settings">${ICON.gear} Settings</button>
        <button class="ui-btn" data-act="leave">${ICON.door} ${this.stuck ? STUCK_TEXT : 'Leave game'}</button>
      </div>
      <div class="stats-line">${esc(stats)}</div></div>`);
  }

  private paintClosed(m: UiModel): void {
    const text = CLOSED_TEXT[m.net.detail] ?? (m.net.detail || 'The connection closed.');
    this.put('closed', `<div class="ui-sheet"><h2>Disconnected</h2><p>${esc(text)}</p><div class="row"><button class="ui-btn ui-btn--primary" data-act="retry">Try again</button><button class="ui-btn" data-act="leave">${ICON.door} ${this.stuck ? STUCK_TEXT : 'Leave game'}</button></div></div>`);
  }

  private paintLobby(m: UiModel, st: StateMsg): void {
    const host = m.you === m.hostId;
    const s = st.settings;
    const humans = st.members.filter((x) => !x.bot).length;
    const maxBots = Math.max(0, C.MAX_SEATS - Math.min(humans, C.MAX_SEATS));
    const dis = host ? '' : ' disabled';
    const out = new Set(leftOut(st.members));
    const roster = st.members.map((x, i) => `<div class="prow">${dot(Math.min(i, 3))}<span class="nm">${esc(x.name)}${x.id === m.you ? ' (you)' : ''}</span>${x.id === m.hostId ? '<span class="tag">host</span>' : ''}${out.has(x) ? '<span class="tag">watching</span>' : ''}</div>`).join('');
    const levels = LEVELS.map((l) => `<button class="ui-choice${s.level === l.id ? ' on' : ''}" data-act="level" data-v="${l.id}"${dis}><img class="mini" alt="" src="${thumb(l.id)}"><b>${esc(l.name)}</b><small>${esc(l.mechanic)}</small></button>`).join('');
    const diffs = DIFFICULTIES.map((d, i) => `<button data-act="diff" data-v="${i}" aria-pressed="${s.diff === i}"${dis}>${d.name}</button>`).join('');
    const bots = Array.from({ length: C.MAX_SEATS }, (_, i) => `<button data-act="bots" data-v="${i}" aria-pressed="${s.bots === i}"${host && i <= maxBots ? '' : ' disabled'}>${i}</button>`).join('');
    this.put('lobby', `<div class="ui-sheet"><h2>Lobby</h2>
      <div class="players">${roster}</div>
      <div class="field"><span class="ui-label">Map</span><div class="lv">${levels}</div></div>
      <div class="field"><span class="ui-label">Difficulty</span><div class="ui-seg">${diffs}</div><span class="sub">${esc(DIFFICULTIES[s.diff].note)}. The server starts with ${DIFFICULTIES[s.diff].lives} uptime.</span></div>
      <div class="field"><span class="ui-label">Game</span><div class="ui-seg"><button data-act="mode" data-v="0" aria-pressed="${!s.endless}"${dis}>${C.WAVES} waves</button><button data-act="mode" data-v="1" aria-pressed="${s.endless}"${dis}>Endless</button></div></div>
      <div class="field"><span class="ui-label">Bot allies</span><div class="ui-seg">${bots}</div></div>
      <div class="foot">${host ? `<button class="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" data-act="start">${ICON.play} Start</button>` : '<div class="wait">Waiting for the host to start. Only the host changes these.</div>'}
      <div class="row"><button class="ui-btn" data-act="help">${ICON.help} How to play</button><button class="ui-btn" data-act="settings">${ICON.gear} Settings</button><button class="ui-btn" data-act="leave">${ICON.door} ${this.stuck ? STUCK_TEXT : 'Leave game'}</button></div></div></div>`);
  }

  private paintResults(m: UiModel, st: StateMsg): void {
    const f = m.frame;
    const won = f?.phase === 'won';
    const host = m.you === m.hostId;
    const rows = st.members.filter((x) => x.slot >= 0).sort((a, b) => b.dealt - a.dealt).map((x: Member) => `<tr class="${x.slot === m.slot ? 'me' : ''}"><td>${dot(x.slot)} ${esc(x.name)}</td><td>${x.kills}</td><td>${Math.round(x.dealt)}</td></tr>`).join('');
    const advice = leakAdvice(st.leaks);
    const best = m.slot >= 0 && f ? bestLine(f.wave, m.bestBefore) : '';
    const where = st.settings.endless ? `Held out to wave ${f?.wave ?? 0}` : won ? `All ${C.WAVES} waves held` : `Fell on wave ${f?.wave ?? 0} of ${C.WAVES}`;
    this.put('results', `<div class="ui-sheet"><h2>${won ? 'The server held' : 'The server went down'}</h2><p>${esc(where)}. Uptime left: ${f?.lives ?? 0}.${best ? ` ${esc(best)}` : ''}</p>${won || !advice ? '' : `<p class="ui-notice">${esc(advice)}</p>`}
      <table class="ui-table res-table"><thead><tr><th>Player</th><th>Sent home</th><th>Damage</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="row" style="margin-top:12px">${host ? `<button class="ui-btn ui-btn--primary" data-act="again">Play again</button><button class="ui-btn" data-act="tolobby">Back to lobby</button>` : '<span class="ui-muted">Waiting for the host.</span>'}<button class="ui-btn" data-act="leave">${ICON.door} ${this.stuck ? STUCK_TEXT : 'Leave game'}</button></div></div>`);
  }

  private paintGame(m: UiModel, st: StateMsg): void {
    const f = m.frame;
    const sm: SideModel = { st, frame: f, slot: m.slot, shop: m.shop, cell: m.cell, selected: m.selected };
    const maxLives = DIFFICULTIES[st.settings.diff].lives;
    this.put('top', `<span class="stat"><b class="lbl">Wave</b> <span class="ui-num" data-b="wave"></span></span>
      <span class="stat" title="Uptime: lives left">${ICON.heart}<span class="ui-num" data-b="lives"></span><span class="ui-bar"><i data-b="bar"></i></span></span><span class="grow"></span>
      <span class="stat money" title="Your money">${ICON.coin}<span class="ui-num" data-b="money"></span></span>
      <button class="ui-btn" data-act="speed" title="Your speed vote. The table runs at the slowest vote, and players who have not voted do not count.">${ICON.fast}<span class="ui-num" data-b="speed"></span></button>
      <button class="ui-btn ui-btn--primary ready-btn" data-act="ready"><span data-b="ready"></span></button>
      <button class="ui-btn ui-btn--icon" data-act="settings" aria-label="Settings">${ICON.gear}</button>`);
    if (this.sig.get('waveSig') !== waveSig(sm)) { this.sig.set('waveSig', waveSig(sm)); this.el.wave.innerHTML = waveHtml(sm); }
    const key = `${sideSig(sm)}`;
    if (this.sig.get('sideSig') !== key) {
      this.sig.set('sideSig', key);
      this.el.main.innerHTML = mainHtml(sm);
      this.el.crew.innerHTML = playersHtml(sm);
    }
    if (f) this.bind(m, st, f, maxLives);
  }

  private bind(m: UiModel, st: StateMsg, f: Frame, maxLives: number): void {
    const set = (k: string, text: string): void => {
      for (const n of this.el.top.querySelectorAll(`[data-b="${k}"]`)) if (n.textContent !== text) n.textContent = text;
    };
    const money = f.money[m.slot] ?? 0;
    set('wave', st.settings.endless ? `${f.wave}` : `${Math.min(f.wave, C.WAVES)}/${C.WAVES}`);
    set('lives', `${f.lives}`);
    set('money', shortMoney(money));
    set('speed', `${this.myVote(m) || f.speed}x`);
    const bar = this.el.top.querySelector('[data-b="bar"]') as HTMLElement | null;
    if (bar) { bar.style.width = `${Math.max(0, Math.min(100, (f.lives / maxLives) * 100))}%`; (bar.parentElement as HTMLElement).classList.toggle('low', f.lives <= maxLives * 0.3); }
    const here = st.members.filter((x) => !x.bot && !x.away && x.slot >= 0);
    const ready = here.filter((x) => ((f.ready >> x.slot) & 1) === 1).length;
    const btn = this.el.top.querySelector('[data-act="ready"]') as HTMLButtonElement | null;
    if (btn) {
      const build = f.phase === 'build';
      const label = !build ? 'Running' : this.isReady(m) ? `Waiting ${ready}/${here.length}` : f.wave === 0 ? `Start ${Math.ceil(f.buildT)}s` : `Next ${Math.ceil(f.buildT)}s`;
      btn.disabled = !build || m.slot < 0;
      btn.classList.toggle('on', this.isReady(m));
      const span = btn.firstElementChild as HTMLElement;
      if (span.textContent !== label) span.textContent = label;
    }
    const sp = this.el.top.querySelector('[data-act="speed"]') as HTMLElement | null;
    if (sp) sp.classList.toggle('on', f.speed > 1);
    for (const n of this.el.crew.querySelectorAll('[data-money]')) {
      const v = `$${Math.floor(f.money[Number((n as HTMLElement).dataset.money)] ?? 0)}`;
      if (n.textContent !== v) n.textContent = v;
    }
    for (const n of this.el.side.querySelectorAll('[data-cost]')) {
      const cost = Number((n as HTMLElement).dataset.cost);
      n.classList.toggle('poor', money < cost);
    }
    const left = this.el.wave.querySelector('[data-left]');
    if (left) left.textContent = [f.enemies.length > 0 ? `${f.enemies.length} on the road` : '', this.holdBack(m, st, f)].filter(Boolean).join(' - ');
    for (const n of this.el.crew.querySelectorAll('[data-vote]')) {
      const v = (f.ready >> (4 + Number((n as HTMLElement).dataset.vote) * 2)) & 3;
      n.textContent = v > 0 ? `${v}x` : '';
      n.classList.toggle('hidden', v === 0);
    }
  }

  // Says who keeps the table below the speed you asked for.
  private holdBack(m: UiModel, st: StateMsg, f: Frame): string {
    const mine = this.myVote(m);
    if (mine <= f.speed) return '';
    const names = st.members.filter((x) => !x.bot && !x.away && x.slot >= 0 && x.slot !== m.slot && ((f.ready >> (4 + x.slot * 2)) & 3) === f.speed).map((x) => x.name);
    return names.length ? `Speed ${f.speed}x, held by ${names.join(', ')}` : '';
  }

  private paintEnemy(): void {
    const e = ENEMIES[this.enemyId];
    const a = enemyAdvice(this.enemyId);
    const list = (label: string, names: string[]): string => (names.length ? `<p><b>${label}</b> ${esc(names.join(', '))}</p>` : '');
    this.put('enemy', `<div class="ui-sheet"><div class="card-head"><img alt="" src="${enemyIcon(e.id)}" style="width:64px;height:64px"><div><h2>${esc(e.name)}</h2><span class="sub">${a.tags.join(', ') || 'Ground'}</span></div></div>
      <p>${esc(e.note)}.</p>${a.tip ? `<p>${esc(a.tip)}</p>` : ''}${list('Hit hardest by:', a.strong)}${list('Shrugs off:', a.weak)}
      <p class="sub">Uptime lost if it gets through: ${e.leak}.</p>
      <div class="row" style="margin-top:12px"><button class="ui-btn ui-btn--primary" data-act="close">Close</button></div></div>`);
  }

  private paintHelp(): void {
    const legend = ENEMIES.map((e) => `<div><img alt="" src="${enemyIcon(e.id)}"><span><b>${e.name}</b> ${enemyAdvice(e.id).tags.map((t) => `<em>${t}</em>`).join(' ')}<br>${e.note}</span></div>`).join('');
    this.put('help', `<div class="ui-sheet"><h2>How to play</h2>
      <p>Enemies walk the road toward the server. Each one that gets through costs uptime. Hold ${C.WAVES} waves to win, or play endless.</p>
      <ul><li>Pick a tower in the shop, then a free spot. You pay from your own money.</li>
      <li>Two different towers hitting the same enemy close together set off a COMBO, a bonus hit. Mix your towers, and your crew's.</li>
      <li>Tap a tower to upgrade it. It has two paths of three steps, five steps in all, so pick a plan.</li>
      <li>Kills pay the owner most of the reward and share the rest. Waves pay everyone. Send money to a teammate with the buttons under their name.</li>
      <li>Start the next wave early only when every human is ready. Speed is the slowest vote.</li>
      <li>A friend who arrives late joins between waves with a fair share of money, and the waves grow to match.</li></ul>
      <h3>Meet the crowd</h3><div class="legend">${legend}</div>
      <h3>Keys</h3>
      <div class="kbd-row"><span>1 to 8</span><span>Pick a tower</span></div><div class="kbd-row"><span>Q, W</span><span>Upgrade path one, two</span></div><div class="kbd-row"><span>T</span><span>Change aim</span></div>
      <div class="kbd-row"><span>Space</span><span>Ready for the next wave</span></div><div class="kbd-row"><span>F</span><span>Game speed</span></div><div class="kbd-row"><span>Arrows, Enter</span><span>Move the map cursor, place or select. Space does too until you press Esc</span></div><div class="kbd-row"><span>Esc</span><span>Cancel</span></div>
      <div class="row" style="margin-top:12px"><button class="ui-btn ui-btn--primary" data-act="close">Close</button></div></div>`);
  }

  private paintSettings(m: UiModel): void {
    const p = m.prefs;
    this.put('settings', `<div class="ui-sheet modal"><h2>Settings</h2>
      <label class="ui-slider"><span>Effects</span><input type="range" min="0" max="100" value="${Math.round(p.sfx * 100)}" data-pref="sfx" aria-label="Effects volume"></label>
      <label class="ui-slider"><span>Music</span><input type="range" min="0" max="100" value="${Math.round(p.music * 100)}" data-pref="music" aria-label="Music volume"></label>
      <div class="field"><span class="ui-label">Screen shake</span><div class="ui-seg"><button data-act="shake" data-v="0" aria-pressed="${p.shake === 0}">Off</button><button data-act="shake" data-v="0.5" aria-pressed="${p.shake === 0.5}">Low</button><button data-act="shake" data-v="1" aria-pressed="${p.shake === 1}">Full</button></div></div>
      <div class="row" style="margin-top:12px"><button class="ui-btn" data-act="mute" aria-pressed="${m.muted}">${m.muted ? ICON.mute : ICON.sound} ${m.muted ? 'Unmute' : 'Mute'}</button><button class="ui-btn" data-act="help">${ICON.help} How to play</button>${m.screen === 'play' ? `<button class="ui-btn" data-act="menu">Back to menu</button>` : ''}<button class="ui-btn" data-act="leave">${ICON.door} ${this.stuck ? STUCK_TEXT : 'Leave game'}</button><button class="ui-btn ui-btn--primary" data-act="close">Done</button></div></div>`);
  }
}
