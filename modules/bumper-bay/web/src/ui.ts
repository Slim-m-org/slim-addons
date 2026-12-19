import { pickupIcon } from './draw_items.ts';
import * as C from './consts.ts';
import { CROWN, ICON } from './icons.ts';
import { SLIM_UI_CSS } from '../../../../web-shared/src/slim-ui.css.js';
import { STUCK_TEXT, leaveApp } from '../../../../web-shared/src/leave.js';
import { TEAM_BASE, isTeamWin } from './modes.ts';
import { CSS } from './ui.css.ts';
import { helpHtml, paintPickIcons } from './ui_help.ts';
import { dot, esc } from './ui_html.ts';
import { lobbyHtml, rosterHtml } from './ui_lobby.ts';
import { rematchText } from './hud_notes.ts';
import type { Prefs, Stats } from './prefs.ts';
import { PH_LOBBY, PH_MATCH_END } from './wire.ts';
import type { Cmd, StateMsg } from './wire.ts';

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
  held: number;
}

export interface UiHandlers {
  play(): void;
  menu(): void;
  command(c: Cmd): void;
  pref(p: Partial<Prefs>): void;
  mute(): void;
  dash(): void;
  use(): void;
  hop(): void;
  click(): void;
}

export const CLOSED_TEXT: Record<string, string> = {
  room_full: 'The room is full. The game is at its player limit.',
  replaced: 'Bumper Bay is open in another window.',
  removed: 'You no longer have access to this game.',
  module_off: 'This game was turned off or updated.',
  too_fast: 'The connection was closed for sending too much.',
  too_slow: 'The connection was too slow to keep up.',
};

// The selector that finds a control again after its panel is repainted, so focus stays put.
function selectorOf(el: HTMLElement): string {
  if (!el.dataset.act) return '';
  const value = el.dataset.v === undefined ? '' : `[data-v="${el.dataset.v}"]`;
  return `[data-act="${el.dataset.act}"]${value}`;
}

const teamTag = (team: number): string =>
  team < 0 ? '' : ` <span class="tm" style="color:${C.TEAM_COLORS[team]}">${C.TEAM_SHORT[team]}</span>`;

export class Ui {
  private modal: ModalName = null;
  private sig = new Map<string, string>();
  private last: UiModel | null = null;
  // The app did not answer Leave game, so the button says where its own way out is.
  private stuck = false;
  private heldDrawn = -1;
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
      '<section id="wait" class="ui-overlay hidden" role="alertdialog" aria-modal="true" aria-label="Waiting for a player"></section>',
      '<div id="banner" class="banner ui-notice hidden" role="status"></div>',
      '<div id="topbar" class="topbar hidden"></div>',
      '<div id="chip" class="chip ui-hud hidden" role="status"></div>',
      '<div id="stick"><div id="knob"></div></div>',
      '<div id="tbtns"><button id="tuse" aria-label="Use item"><canvas width="68" height="68"></canvas><span>ITEM</span></button><button id="thop" aria-label="Hop">HOP</button><button id="tdash" aria-label="Dash">DASH</button></div>',
    ].join('');
    document.body.appendChild(root);
    for (const id of ['start', 'lobby', 'results', 'help', 'settings', 'closed', 'wait', 'banner', 'topbar', 'chip']) this.el[id] = root.querySelector(`#${id}`) as HTMLElement;
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('input', (e) => this.onInput(e));
    root.addEventListener('scroll', () => this.syncMore(), true);
    globalThis.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.modal) { this.openModal(null); e.preventDefault(); }
    });
    const press = (id: string, fn: () => void): void => {
      document.getElementById(id)!.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
    };
    press('tdash', () => this.h.dash());
    press('tuse', () => this.h.use());
    press('thop', () => this.h.hop());
  }

  modalOpen(): boolean {
    return this.modal !== null || !this.el.start.classList.contains('hidden') || !this.el.closed.classList.contains('hidden');
  }

  get reserve(): { left: number; right: number; bottom: number } {
    const wide = globalThis.innerWidth > 900;
    const shortWide = !wide && globalThis.innerWidth >= 700 && globalThis.innerHeight <= 560;
    if (!this.el.start.classList.contains('hidden')) return wide ? { left: Math.min(620, Math.round(globalThis.innerWidth * 0.46)), right: 0, bottom: 0 } : { left: 0, right: 0, bottom: Math.round(globalThis.innerHeight * 0.36) };
    if (this.el.lobby.classList.contains('hidden')) return { left: 0, right: 0, bottom: 0 };
    return wide || shortWide ? { left: 0, right: Math.min(352, Math.round(globalThis.innerWidth * 0.42) + 12), bottom: 0 } : { left: 0, right: 0, bottom: Math.round(globalThis.innerHeight * 0.5) };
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
      case 'ready': this.h.command({ c: 'ready', on: v === '1' }); break;
      case 'bots': this.h.command({ c: 'set', bots: Number(v) }); break;
      case 'fill': this.h.command({ c: 'set', fill: Number(v) }); break;
      case 'target': this.h.command({ c: 'set', target: Number(v) }); break;
      case 'arena': this.h.command({ c: 'set', arena: Number(v) }); break;
      case 'mode': this.h.command({ c: 'set', mode: Number(v) }); break;
      case 'mod': this.h.command({ c: 'set', mod: Number(v) }); break;
      case 'shake': this.h.pref({ shake: Number(v) }); break;
      default:
    }
    // No boat is steered on the results sheet, so a second Enter there can take the ask back.
    if (act !== 'close' && act !== 'ready' && !t.closest('.modal')) (t as HTMLElement).blur?.();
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
    const keep = held && box.contains(held) ? selectorOf(held) : '';
    const scroller = box.querySelector('.scroll');
    const top = scroller ? scroller.scrollTop : 0;
    box.innerHTML = html;
    const fresh = box.querySelector('.scroll');
    if (fresh && top > 0) fresh.scrollTop = top;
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
    this.show('wait', inGame && !closed && !!st?.wait);
    this.show('banner', m.net.status === 'reconnecting');
    this.show('help', this.modal === 'help');
    this.show('settings', this.modal === 'settings');
    const phase = st?.ph ?? PH_LOBBY;
    this.show('lobby', inGame && !closed && !!st && phase === PH_LOBBY && this.modal === null);
    this.show('results', inGame && !closed && !!st && phase === PH_MATCH_END && this.modal === null);
    document.body.classList.toggle('playing', inGame && !!st && phase !== PH_LOBBY && phase !== PH_MATCH_END);
    this.paintUse(m.held);
    this.paintStart(m);
    this.paintTop(m);
    this.paintChip(m);
    this.paintBanner(m);
    this.paintClosed(m);
    this.paintWait(m);
    if (st) { this.paintLobby(m, st); this.paintResults(m, st); }
    this.paintHelp();
    this.paintSettings(m);
  }

  // The ITEM button shows the icon of what it will use.
  private paintUse(kind: number): void {
    if (kind === this.heldDrawn) return;
    this.heldDrawn = kind;
    const btn = document.getElementById('tuse');
    const c = btn?.querySelector('canvas');
    const g = c?.getContext('2d');
    if (!btn || !c || !g) return;
    btn.classList.toggle('has', kind > 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    if (kind <= 0) return;
    g.translate(c.width / 2, c.height / 2);
    pickupIcon(g, kind, 30);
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
      <p class="tag-line">Bump your friends off the water. It keeps draining.</p>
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

  // A paused match: the other person went quiet and nobody else is left to play against.
  private paintWait(m: UiModel): void {
    const name = m.st?.wait ?? '';
    const host = m.you === m.hostId;
    this.put('wait', name ? `<div class="ui-sheet"><div class="big-msg"><h2>Waiting for ${esc(name)}</h2><p>They went quiet, so the match is paused. It carries on when they are back.</p>${host ? '<p><button class="ui-btn ui-btn--primary ui-btn--lg" data-act="tolobby">Back to lobby</button></p>' : '<p>The host can end the match.</p>'}</div></div>` : '');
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

  private paintLobby(m: UiModel, st: StateMsg): void {
    const rebuilt = this.put('lobby', lobbyHtml(m, st));
    const roster = rosterHtml(m, st);
    const head = this.el.lobby.querySelector('#rosterHead');
    const list = this.el.lobby.querySelector('#rosterList');
    if (head && head.textContent !== roster.head) head.textContent = roster.head;
    if (list && (rebuilt || this.sig.get('roster') !== roster.list)) { list.innerHTML = roster.list; this.sig.set('roster', roster.list); }
    this.syncMore();
    requestAnimationFrame(() => this.syncMore());
  }

  private paintResults(m: UiModel, st: StateMsg): void {
    const rows = [...st.members].sort((a, b) => b.wins - a.wins || b.ko - a.ko || a.falls - b.falls);
    const teamWin = isTeamWin(st.win);
    const champ = teamWin ? undefined : st.members.find((x) => x.slot === st.win);
    const champName = teamWin ? (C.TEAM_NAMES[st.win - TEAM_BASE] ?? 'A team') : champ?.name ?? 'Nobody';
    const champColor = teamWin ? C.TEAM_COLORS[st.win - TEAM_BASE] ?? '#ecedef' : C.COLORS[st.win] ?? '#fff';
    const won = (r: StateMsg['members'][number]): boolean => (teamWin ? r.team === st.win - TEAM_BASE : r.slot === st.win);
    const anyCalls = st.members.some((x) => (x.calls ?? 0) > 0);
    const body = rows.map((r) => `<tr class="${won(r) ? 'champ' : ''}"><td>${dot(r.slot)} ${esc(r.name)}${teamTag(r.team)}${r.id === m.you ? ' <span class="ui-pill">You</span>' : ''}</td><td class="n">${r.wins}</td><td class="n">${r.ko}</td><td class="n">${r.falls}</td>${anyCalls ? `<td class="n">${r.calls ?? 0}</td>` : ''}</tr>`).join('');
    const s = m.stats;
    const host = m.you === m.hostId;
    const best = (key: 'ko' | 'falls' | 'calls', label: string): string => {
      const top = Math.max(0, ...st.members.map((x) => x[key] ?? 0));
      const who = st.members.filter((x) => (x[key] ?? 0) === top);
      return top > 0 && who.length === 1 ? `<span style="color:${C.COLORS[who[0].slot] ?? '#fff'}">${label}: ${esc(who[0].name)} (${top})</span>` : '';
    };
    const awards = [best('ko', 'Most KOs'), best('falls', 'Most falls'), best('calls', 'Best caller')].join('');
    this.put('results', `<div class="ui-sheet">
      ${CROWN}
      <p class="champ-name" style="color:${champColor}">${esc(champName)} ${teamWin ? 'win' : 'won'} the match</p>
      ${awards ? `<p class="awards">${awards}</p>` : ''}
      <table class="ui-table"><thead><tr><th>Player</th><th class="n">Rounds</th><th class="n">KOs</th><th class="n">Falls</th>${anyCalls ? '<th class="n">Calls</th>' : ''}</tr></thead><tbody>${body}</tbody></table>
      <div class="row">${host ? `<button class="ui-btn ui-btn--primary ui-btn--lg" data-act="again" id="againBtn">${ICON.play} Play again</button>` : `<button class="ui-btn ui-btn--primary ui-btn--lg" data-act="ready" id="againBtn"></button>`}<button class="ui-btn" data-act="tolobby" ${host ? '' : 'disabled'}>Back to lobby</button></div>
      <p class="idle" id="rematchTxt"></p>
      <p class="idle" id="idleTxt"></p>
    </div>`);
    this.paintAsk(st, m, host);
    const idle = document.getElementById('idleTxt');
    if (idle) idle.textContent = `Back to the lobby in ${m.idleLeft}s. You have won ${s.wins} of ${s.matches} matches here.`;
  }

  // The ask button and who asked change under a finger, so they are edited where they stand and the sheet is never rebuilt.
  private paintAsk(st: StateMsg, m: UiModel, host: boolean): void {
    const asked = st.rdy.includes(st.members.find((x) => x.id === m.you)?.slot ?? -1);
    const btn = document.getElementById('againBtn');
    if (btn && !host) {
      btn.dataset.v = asked ? '0' : '1';
      btn.setAttribute('aria-pressed', String(asked));
      const label = `${ICON.play} ${asked ? 'Asked - tap to undo' : 'Ask for another'}`;
      if (btn.innerHTML !== label) btn.innerHTML = label;
    }
    const line = document.getElementById('rematchTxt');
    if (line) line.textContent = rematchText(st, m.hostId, host);
  }

  private paintHelp(): void {
    if (this.put('help', helpHtml())) paintPickIcons(this.el.help);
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
