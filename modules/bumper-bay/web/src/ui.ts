import * as C from './consts.ts';
import { CROWN, ICON, PICK_SVG } from './icons.ts';
import { SLIM_UI_CSS } from './slim-ui.css.js';
import { STUCK_TEXT, leaveApp } from './leave.js';
import { CSS } from './ui.css.ts';
import type { Prefs, Stats } from './prefs.ts';
import { BOTS_ALONE, BOTS_FILL, BOTS_OFF, PH_LOBBY, PH_MATCH_END } from './wire.ts';
import type { Cmd, Member, StateMsg } from './wire.ts';

export type ModalName = 'help' | 'settings' | null;

export interface UiModel {
  screen: 'start' | 'play';
  net: { status: string; detail: string };
  st: StateMsg | null;
  you: string;
  name: string;
  hostId: string;
  prefs: Prefs;
  stats: Stats;
  muted: boolean;
  idleLeft: number;
  humans: number;
  rtt: number;
}

export interface UiHandlers {
  play(): void;
  menu(): void;
  command(c: Cmd): void;
  pref(p: Partial<Prefs>): void;
  mute(): void;
  dash(): void;
  use(): void;
  click(): void;
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const CLOSED_TEXT: Record<string, string> = {
  room_full: 'The room is full. The game is at its player limit.',
  replaced: 'Bumper Bay is open in another window.',
  removed: 'You no longer have access to this game.',
  module_off: 'This game was turned off or updated.',
  too_fast: 'The connection was closed for sending too much.',
  too_slow: 'The connection was too slow to keep up.',
};

const dot = (slot: number): string => `<span class="dot" style="background:${C.COLORS[slot] ?? '#fff'}"></span>`;

export class Ui {
  private modal: ModalName = null;
  private sig = new Map<string, string>();
  private last: UiModel | null = null;
  // The app did not answer Leave game, so the button says where its own way out is.
  private stuck = false;
  private readonly el: Record<string, HTMLElement> = {};

  constructor(private readonly h: UiHandlers) {
    const style = document.createElement('style');
    style.textContent = SLIM_UI_CSS + CSS;
    document.head.appendChild(style);
    const root = document.createElement('div');
    root.id = 'ui';
    root.innerHTML = [
      '<section id="start" class="screen"></section>',
      '<aside id="lobby" class="ui-panel hidden" aria-label="Lobby"></aside>',
      '<section id="results" class="ui-overlay hidden" role="dialog" aria-modal="true" aria-label="Match results"></section>',
      '<section id="help" class="ui-overlay hidden" role="dialog" aria-modal="true" aria-label="How to play"></section>',
      '<section id="settings" class="ui-overlay hidden" role="dialog" aria-modal="true" aria-label="Settings"></section>',
      '<section id="closed" class="ui-overlay hidden" role="alertdialog" aria-modal="true" aria-label="Disconnected"></section>',
      '<div id="banner" class="banner ui-notice hidden" role="status"></div>',
      '<div id="topbar" class="topbar hidden"></div>',
      '<div id="chip" class="chip ui-hud hidden" role="status"></div>',
      '<div id="stick"><div id="knob"></div></div>',
      '<div id="tbtns"><button id="tdash" aria-label="Dash">DASH</button><button id="tuse" aria-label="Use item">ITEM</button></div>',
    ].join('');
    document.body.appendChild(root);
    for (const id of ['start', 'lobby', 'results', 'help', 'settings', 'closed', 'banner', 'topbar', 'chip']) this.el[id] = root.querySelector(`#${id}`) as HTMLElement;
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('input', (e) => this.onInput(e));
    root.addEventListener('scroll', () => this.syncMore(), true);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.modal) { this.openModal(null); e.preventDefault(); }
    });
    const press = (id: string, fn: () => void): void => {
      document.getElementById(id)!.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
    };
    press('tdash', () => this.h.dash());
    press('tuse', () => this.h.use());
  }

  modalOpen(): boolean {
    return this.modal !== null || !this.el.start.classList.contains('hidden') || !this.el.closed.classList.contains('hidden');
  }

  get reserve(): { left: number; right: number; bottom: number } {
    const wide = window.innerWidth > 900;
    const shortWide = !wide && window.innerWidth >= 700 && window.innerHeight <= 560;
    if (!this.el.start.classList.contains('hidden')) return wide ? { left: Math.min(620, Math.round(window.innerWidth * 0.46)), right: 0, bottom: 0 } : { left: 0, right: 0, bottom: Math.round(window.innerHeight * 0.36) };
    if (this.el.lobby.classList.contains('hidden')) return { left: 0, right: 0, bottom: 0 };
    return wide || shortWide ? { left: 0, right: Math.min(352, Math.round(window.innerWidth * 0.42) + 12), bottom: 0 } : { left: 0, right: 0, bottom: Math.round(window.innerHeight * 0.5) };
  }

  openModal(name: ModalName): void {
    this.modal = name;
    if (this.last) this.update(this.last, true);
    const target = name ? (this.el[name].querySelector('button') as HTMLElement | null) : null;
    target?.focus();
  }

  private onClick(e: MouseEvent): void {
    const t = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!t || (t as HTMLButtonElement).disabled) return;
    this.h.click();
    const act = t.dataset.act!;
    const v = t.dataset.v ?? '';
    switch (act) {
      case 'play': this.h.play(); break;
      case 'retry': location.reload(); break;
      case 'menu': this.h.menu(); break;
      case 'leave': leaveApp(() => { this.stuck = true; }); break;
      case 'help': this.openModal('help'); break;
      case 'settings': this.openModal('settings'); break;
      case 'close': this.openModal(null); break;
      case 'mute': this.h.mute(); break;
      case 'start': this.h.command({ c: 'start' }); break;
      case 'again': this.h.command({ c: 'again' }); break;
      case 'tolobby': this.h.command({ c: 'lobby' }); break;
      case 'bots': this.h.command({ c: 'set', bots: Number(v) }); break;
      case 'fill': this.h.command({ c: 'set', fill: Number(v) }); break;
      case 'target': this.h.command({ c: 'set', target: Number(v) }); break;
      case 'shake': this.h.pref({ shake: Number(v) }); break;
      default:
    }
    if (act !== 'close' && !t.closest('.modal')) (t as HTMLElement).blur?.();
  }

  private onInput(e: Event): void {
    const t = e.target as HTMLInputElement;
    if (t.dataset.pref === 'sfx') this.h.pref({ sfx: Number(t.value) / 100 });
    else if (t.dataset.pref === 'music') this.h.pref({ music: Number(t.value) / 100 });
  }

  private syncMore(): void {
    const sc = this.el.lobby.querySelector('.scroll') as HTMLElement | null;
    const more = this.el.lobby.querySelector('.more') as HTMLElement | null;
    if (!sc || !more) return;
    more.classList.toggle('on', sc.scrollHeight - sc.scrollTop - sc.clientHeight > 6);
  }

  private put(id: string, html: string): boolean {
    if (this.sig.get(id) === html) return false;
    this.sig.set(id, html);
    const box = this.el[id];
    const held = document.activeElement as HTMLElement | null;
    const keep = held && box.contains(held) && held.dataset.act ? `[data-act="${held.dataset.act}"]${held.dataset.v !== undefined ? `[data-v="${held.dataset.v}"]` : ''}` : '';
    box.innerHTML = html;
    if (keep) (box.querySelector(keep) as HTMLElement | null)?.focus();
    return true;
  }

  update(m: UiModel, force = false): void {
    this.last = m;
    if (force) this.sig.clear();
    const st = m.st;
    const closed = m.net.status === 'closed';
    const inGame = m.screen === 'play';
    this.show('start', m.screen === 'start' && !closed);
    const phase0 = st?.ph ?? PH_LOBBY;
    this.show('topbar', !closed && !(inGame && !!st && phase0 === PH_MATCH_END && this.modal === null));
    this.show('chip', inGame && !closed);
    this.show('closed', closed);
    this.show('banner', m.net.status === 'reconnecting');
    this.show('help', this.modal === 'help');
    this.show('settings', this.modal === 'settings');
    const phase = st?.ph ?? PH_LOBBY;
    this.show('lobby', inGame && !closed && !!st && phase === PH_LOBBY && this.modal === null);
    this.show('results', inGame && !closed && !!st && phase === PH_MATCH_END && this.modal === null);
    document.body.classList.toggle('playing', inGame && !!st && phase !== PH_LOBBY && phase !== PH_MATCH_END);
    this.paintStart(m);
    this.paintTop(m);
    this.paintChip(m);
    this.paintBanner(m);
    this.paintClosed(m);
    if (st) { this.paintLobby(m, st); this.paintResults(m, st); }
    this.paintHelp();
    this.paintSettings(m);
  }

  private show(id: string, on: boolean): void {
    this.el[id].classList.toggle('hidden', !on);
  }

  private paintStart(m: UiModel): void {
    const s = m.stats;
    const stats = s.matches > 0 ? `${s.matches} matches, ${s.wins} won, ${s.kos} knock outs` : 'Last boat afloat wins the round.';
    const ready = m.net.status === 'online';
    const play = ready ? 'Play' : 'Connecting...';
    this.put('start', `
      <h1 class="logo">Bumper<span>Bay</span></h1>
      <p class="tag-line">Bump your friends off the pond. The pond shrinks.</p>
      <div class="row">
        <button class="ui-btn ui-btn--primary ui-btn--lg" data-act="play" ${ready ? '' : 'disabled'} id="playBtn">${ICON.play} ${play}</button>
      </div>
      <div class="row">
        <button class="ui-btn" data-act="help">${ICON.help} How to play</button>
        <button class="ui-btn" data-act="settings">${ICON.gear} Settings</button>
        <button class="ui-btn" data-act="leave">${ICON.home} ${this.stuck ? STUCK_TEXT : 'Leave game'}</button>
      </div>
      <div class="stats-line">${esc(stats)}</div>
      ${m.name ? `<div class="who">Playing as <b>${esc(m.name)}</b></div>` : ''}`);
  }

  private paintTop(m: UiModel): void {
    const inGame = m.screen === 'play';
    this.put('topbar', `
      ${inGame ? `<button class="ui-btn" data-act="menu" aria-label="Menu">${ICON.home}</button>` : ''}
      <button class="ui-btn" data-act="help" aria-label="How to play">${ICON.help}</button>
      <button class="ui-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button>
      <button class="ui-btn" data-act="mute" aria-label="${m.muted ? 'Unmute' : 'Mute'}" aria-pressed="${m.muted}">${m.muted ? ICON.mute : ICON.sound}</button>`);
  }

  private paintChip(m: UiModel): void {
    const bad = m.net.status !== 'online';
    const you = m.you === m.hostId ? ' - hosting' : '';
    const ping = m.rtt > 0 && !you ? ` - ${m.rtt} ms` : '';
    const text = m.net.status === 'online' ? `Online - ${m.humans} here${you}${ping}` : m.net.status === 'reconnecting' ? 'Reconnecting' : 'Connecting';
    this.el.chip.classList.toggle('warn', bad);
    this.put('chip', `<i></i>${text}`);
  }

  private paintBanner(m: UiModel): void {
    this.put('banner', m.net.status === 'reconnecting' ? 'Connection lost. Reconnecting...' : '');
  }

  private paintClosed(m: UiModel): void {
    if (m.net.status !== 'closed') return;
    const text = CLOSED_TEXT[m.net.detail] ?? (m.net.detail.includes(' ') ? m.net.detail : 'The connection ended.');
    const full = m.net.detail === 'room_full';
    this.put('closed', `<div class="ui-sheet"><div class="big-msg"><h2>${full ? 'Room is full' : 'Disconnected'}</h2><p>${esc(text)}</p>${full ? '<p><button class="ui-btn ui-btn--primary ui-btn--lg" data-act="retry">Try again</button></p>' : '<p>Close this window and press Play again to rejoin.</p>'}</div></div>`);
  }

  private memberRow(m: Member, you: string, hostId: string): string {
    const tags = [m.id === you ? '<span class="ui-pill">You</span>' : '', m.id === hostId ? '<span class="ui-pill ui-pill--muted">Host</span>' : '', m.bot ? '<span class="ui-pill ui-pill--muted">Bot</span>' : '', m.late ? '<span class="ui-pill ui-pill--muted">Next round</span>' : ''].join('');
    return `<li>${dot(m.slot)}<span class="nm">${esc(m.name)}</span>${tags}</li>`;
  }

  private paintLobby(m: UiModel, st: StateMsg): void {
    const cfg = st.settings;
    const can = st.members.length >= 2;
    const mem = [...st.members].sort((a, b) => a.slot - b.slot);
    const alone = m.humans < 2 && cfg.bots === BOTS_OFF;
    const seg = (act: string, cur: number, opts: Array<[number, string]>, label: string): string =>
      `<div class="ui-seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</div>`;
    const size = cfg.fill;
    this.put('lobby', `<div class="scroll">
      <div><h2>Lobby</h2><p class="sub">Anyone who opens Bumper Bay here joins.</p></div>
      <div><h3>Players (${mem.length}/${C.MAX_PLAYERS})</h3>
        <ul class="roster">${mem.map((x) => this.memberRow(x, m.you, m.hostId)).join('')}</ul>
        ${alone ? '<div class="wait"><i></i>Waiting for another player</div>' : ''}
        ${cfg.bots === BOTS_ALONE && m.humans >= 2 ? '<p class="hint">Bots sit out while two or more people are here. Pick Always to keep them.</p>' : ''}
      </div>
      <div class="field"><h3>Bots</h3>${seg('bots', cfg.bots, [[BOTS_OFF, 'Off'], [BOTS_ALONE, 'When alone'], [BOTS_FILL, 'Always']], 'Bots')}</div>
      ${cfg.bots === BOTS_OFF ? '' : `<div class="field step-field"><h3>Bots fill empty seats up to</h3><div class="step"><button data-act="fill" data-v="${size - 1}" ${size <= 2 ? 'disabled' : ''} aria-label="Fewer seats">-</button><b>${size} boats</b><button data-act="fill" data-v="${size + 1}" ${size >= C.MAX_PLAYERS ? 'disabled' : ''} aria-label="More seats">+</button></div></div>`}
      <div class="field"><h3>First to</h3>${seg('target', cfg.target, C.WIN_TARGETS.map((n) => [n, `${n} wins`] as [number, string]), 'Rounds to win')}</div>
      </div>
      <div class="more" aria-hidden="true">More settings below</div>
      <div class="foot">
        <button class="ui-btn ui-btn--primary ui-btn--lg" data-act="start" ${can ? '' : 'disabled'}>${ICON.play} Start match</button>
        <p class="hint">${can ? 'Anyone can start. Settings apply to everyone.' : 'Turn bots on to play alone, or wait for a friend.'} Drive around while you wait.</p>
      </div>`);
    this.syncMore();
    requestAnimationFrame(() => this.syncMore());
  }

  private paintResults(m: UiModel, st: StateMsg): void {
    const rows = [...st.members].sort((a, b) => b.wins - a.wins || b.ko - a.ko || a.falls - b.falls);
    const champ = st.members.find((x) => x.slot === st.win);
    const body = rows.map((r) => `<tr class="${r.slot === st.win ? 'champ' : ''}"><td>${dot(r.slot)} ${esc(r.name)}${r.id === m.you ? ' <span class="ui-pill">You</span>' : ''}</td><td class="n">${r.wins}</td><td class="n">${r.ko}</td><td class="n">${r.falls}</td></tr>`).join('');
    const s = m.stats;
    const best = (key: 'ko' | 'falls', label: string): string => {
      const top = Math.max(0, ...st.members.map((x) => x[key]));
      const who = st.members.filter((x) => x[key] === top);
      return top > 0 && who.length === 1 ? `<span style="color:${C.COLORS[who[0].slot] ?? '#fff'}">${label}: ${esc(who[0].name)} (${top})</span>` : '';
    };
    const awards = [best('ko', 'Most KOs'), best('falls', 'Most falls')].join('');
    this.put('results', `<div class="ui-sheet">
      ${CROWN}
      <p class="champ-name" style="color:${C.COLORS[st.win] ?? '#fff'}">${esc(champ?.name ?? 'Nobody')} won the match</p>
      ${awards ? `<p class="awards">${awards}</p>` : ''}
      <table class="ui-table"><thead><tr><th>Player</th><th class="n">Rounds</th><th class="n">KOs</th><th class="n">Falls</th></tr></thead><tbody>${body}</tbody></table>
      <div class="row"><button class="ui-btn ui-btn--primary ui-btn--lg" data-act="again" id="againBtn">${ICON.play} Play again</button><button class="ui-btn" data-act="tolobby">Back to lobby</button></div>
      <p class="idle" id="idleTxt"></p>
    </div>`);
    const idle = document.getElementById('idleTxt');
    if (idle) idle.textContent = `Back to the lobby in ${m.idleLeft}s. You have won ${s.wins} of ${s.matches} matches here.`;
  }

  private paintHelp(): void {
    this.put('help', `<div class="ui-sheet">
      <header><h2>How to play</h2><button class="ui-btn ui-btn--icon ui-btn--ghost" data-act="close" aria-label="Close">${ICON.close}</button></header>
      <p class="hint" style="font-size:15px;color:#cfe3f8">Everyone drives a round bumper boat on a pond that keeps shrinking. Knock the others over the edge. The last boat afloat wins the round, and the first to ${C.WIN_TARGETS[1]} rounds won the match by default.</p>
      <div><h3>Controls</h3><div class="help-grid">
        <div class="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows</div><div>Steer. Boats slide, so brake early near the edge.</div>
        <div class="keys"><kbd>Space</kbd></div><div>Dash. A dash hits much harder, then recharges.</div>
        <div class="keys"><kbd>E</kbd> or <kbd>Shift</kbd></div><div>Drop the bounce pad you are holding.</div>
        <div class="keys">Controller</div><div>Left stick steers, A or the trigger dashes, X uses an item.</div>
        <div class="keys">Touch</div><div>Drag on the left to steer, tap Dash and Item on the right.</div>
      </div></div>
      <div><h3>Pickups</h3>
        <div class="pk"><div>${PICK_SVG[0]}</div><div><b>Heavy hull</b><span>Much heavier for ${C.HEAVY_TIME} seconds. Hard to shove, hard to turn.</span></div></div>
        <div class="pk" style="margin-top:8px"><div>${PICK_SVG[1]}</div><div><b>Magnet</b><span>Pulls boats near you closer for ${C.MAGNET_TIME} seconds. Dash into them.</span></div></div>
        <div class="pk" style="margin-top:8px"><div>${PICK_SVG[2]}</div><div><b>Bounce pad</b><span>Hold it, then drop it. Whoever rolls over it is flung outward.</span></div></div>
      </div>
      <p class="hint">Tip: the dashed ring shows where the edge will be in a few seconds.</p>
    </div>`);
  }

  private paintSettings(m: UiModel): void {
    const p = m.prefs;
    const shake = [[0, 'Off'], [0.5, 'Low'], [1, 'Full']] as Array<[number, string]>;
    this.put('settings', `<div class="ui-sheet">
      <header><h2>Settings</h2><button class="ui-btn ui-btn--icon ui-btn--ghost" data-act="close" aria-label="Close">${ICON.close}</button></header>
      <div class="slider"><label for="sfx">Effects volume</label><output id="sfxOut"></output><input id="sfx" type="range" min="0" max="100" data-pref="sfx"></div>
      <div class="slider"><label for="music">Music volume</label><output id="musicOut"></output><input id="music" type="range" min="0" max="100" data-pref="music"></div>
      <div class="field"><h3>Screen shake</h3><div class="ui-seg" role="group" aria-label="Screen shake">${shake.map(([v, t]) => `<button data-act="shake" data-v="${v}">${t}</button>`).join('')}</div></div>
      <p class="hint">Settings are saved on the server for you, so they follow you between devices.</p>
      <div class="row"><button class="ui-btn" data-act="leave">${ICON.home} ${this.stuck ? STUCK_TEXT : 'Leave game'}</button></div>
    </div>`);
    const root = this.el.settings;
    for (const key of ['sfx', 'music'] as const) {
      const input = root.querySelector(`#${key}`) as HTMLInputElement;
      const out = root.querySelector(`#${key}Out`) as HTMLElement;
      const v = String(Math.round(p[key] * 100));
      if (document.activeElement !== input && input.value !== v) input.value = v;
      out.textContent = `${v}%`;
    }
    root.querySelectorAll('[data-act="shake"]').forEach((b) => b.setAttribute('aria-pressed', String(Number((b as HTMLElement).dataset.v) === p.shake)));
  }
}
