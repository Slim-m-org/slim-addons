import { ICON } from './icons.ts';
import { STUCK_TEXT, leaveApp } from '../../../../web-shared/src/leave.js';
import { SLIM_UI_CSS } from '../../../../web-shared/src/slim-ui.css.js';
import { CSS } from './ui.css.ts';
import { bannerText, boardView, closedView, confirmView, helpView, lobbyView, resultsView, settingsView, startView, syncWatch } from './ui-views.ts';
import type { UiModel } from './ui-views.ts';
import type { Prefs } from './prefs.ts';
import type { Action } from './play.ts';
import type { Cmd } from './wire.ts';
import { PH_MATCH_END } from './wire.ts';

export type ModalName = 'help' | 'settings' | 'board' | 'confirm' | null;
export type { UiModel };

export interface UiHandlers {
  play(): void;
  menu(): void;
  command(c: Cmd): void;
  pref(p: Partial<Prefs>): void;
  mute(): void;
  click(): void;
  press(a: Action, down: boolean): void;
  rebind(action: Action, slot: number): void;
  resetKeys(): void;
  openBoard(tab: number): void;
  cycleTarget(): void;
  rerun(): void;
  practice(on: boolean): void;
  cycleWatch(dir: number): void;
  hideResults(on: boolean): void;
}

const PAD_BUTTONS: Array<[Action, string, string]> = [
  ['left', 'Move left', ICON.left], ['right', 'Move right', ICON.right], ['soft', 'Soft drop', ICON.soft],
  ['ccw', 'Turn left', ICON.ccw], ['cw', 'Turn right', ICON.cw], ['hold', 'Hold', ICON.hold], ['hard', 'Hard drop', ICON.hard], ['target', 'Change target', ICON.target],
];

const PAD_LABELS: Partial<Record<Action, string>> = { hold: 'Hold', target: 'Aim', soft: 'Soft', hard: 'Drop', left: 'Left', right: 'Right', cw: 'Turn', ccw: 'Back' };

const SLIDERS: Record<string, (v: number) => Partial<Prefs>> = {
  sfx: (v) => ({ sfx: v / 100 }),
  music: (v) => ({ music: v / 100 }),
  shake: (v) => ({ shake: v / 100 }),
  das: (v) => ({ das: v }),
  tdas: (v) => ({ tdas: v }),
  arr: (v) => ({ arr: v }),
  sdf: (v) => ({ sdf: v }),
};

const SLIDER_TEXT: Record<string, (v: number) => string> = {
  sfx: (v) => `${v}%`, music: (v) => `${v}%`, shake: (v) => `${v}%`, das: (v) => `${v} ms`, tdas: (v) => `${v} ms`,
  arr: (v) => (v === 0 ? 'Instant' : `${v} ms`), sdf: (v) => (v >= 60 ? 'Max' : `x${v}`),
};

export class Ui {
  private modal: ModalName = null;
  private sig = new Map<string, string>();
  private last: UiModel | null = null;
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
      '<section id="results" class="ui-overlay hidden" role="dialog" aria-modal="true" aria-label="Results"></section>',
      '<section id="help" class="ui-overlay hidden" role="dialog" aria-modal="true" aria-label="How to play"></section>',
      '<section id="settings" class="ui-overlay hidden" role="dialog" aria-modal="true" aria-label="Settings"></section>',
      '<section id="board" class="ui-overlay hidden" role="dialog" aria-modal="true" aria-label="Leaderboard"></section>',
      '<section id="confirm" class="ui-overlay hidden" role="alertdialog" aria-modal="true" aria-label="Leave the round"></section>',
      '<section id="closed" class="ui-overlay hidden" role="alertdialog" aria-modal="true" aria-label="Disconnected"></section>',
      '<div id="banner" class="ui-notice hidden" role="status"></div>',
      `<div id="hud" class="hidden"><button class="ui-btn ui-btn--icon" data-act="help" aria-label="How to play">${ICON.help}</button><button class="ui-btn ui-btn--icon" data-act="settings" aria-label="Settings">${ICON.gear}</button><button class="ui-btn ui-btn--icon" data-act="mute" id="mutebtn" aria-label="Sound"></button><button class="ui-btn ui-btn--icon" data-act="menu" aria-label="Menu">${ICON.home}</button></div>`,
      '<div id="aim" class="hidden"><button class="ui-btn" data-act="aim"></button><button class="ui-btn ui-btn--primary hidden" data-act="rerun">Run it again</button><button class="ui-btn hidden" data-act="practice">Practice</button><button class="ui-btn hidden" data-act="unpractice">Watch the others</button></div>',
      '<div id="watch" class="ui-hud hidden" role="status"></div>',
      '<div id="chip" class="ui-hud hidden" role="status"></div>',
      '<button id="resultschip" class="ui-btn ui-btn--primary results-chip hidden" data-act="showresults">Show results</button>',
      `<div id="pad" data-kind="bottom"><div class="cl l"></div><div class="cl r"></div></div>`,
    ].join('');
    document.body.appendChild(root);
    for (const id of ['start', 'lobby', 'results', 'help', 'settings', 'board', 'confirm', 'closed', 'banner', 'hud', 'aim', 'watch', 'chip', 'resultschip', 'pad', 'mutebtn']) this.el[id] = root.querySelector(`#${id}`) as HTMLElement;
    this.buildPad();
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('input', (e) => this.onInput(e));
    root.addEventListener('change', (e) => this.onInput(e));
    root.addEventListener('scroll', () => this.syncMore(), true);
  }

  private buildPad(): void {
    const left = this.el.pad.querySelector('.cl.l') as HTMLElement;
    const right = this.el.pad.querySelector('.cl.r') as HTMLElement;
    for (const [a, label, icon] of PAD_BUTTONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.b = a;
      b.tabIndex = -1;
      b.setAttribute('aria-label', label);
      b.innerHTML = PAD_LABELS[a] ? `${icon}<span class="lab">${PAD_LABELS[a]}</span>` : icon;
      const side = a === 'left' || a === 'right' || a === 'soft' || a === 'target' ? left : right;
      side.appendChild(b);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        b.classList.add('held');
        this.h.press(a, true);
      });
      const up = (e: PointerEvent): void => {
        e.preventDefault();
        b.classList.remove('held');
        this.h.press(a, false);
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  // Leaving a round that is running takes a second tap; from the lobby or the results it is one.
  private askMenu(): void {
    const ph = this.last?.st?.ph ?? 0;
    if (this.last?.screen === 'play' && this.last.playing && (ph === 1 || ph === 2)) this.openModal('confirm');
    else this.h.menu();
  }

  modalOpen(): boolean {
    return this.modal !== null || !this.el.start.classList.contains('hidden') || !this.el.closed.classList.contains('hidden') || !this.el.lobby.classList.contains('hidden') || !this.el.results.classList.contains('hidden');
  }

  openModal(name: ModalName): void {
    this.modal = name;
    if (this.last) this.update(this.last, true);
    const target = name ? (this.el[name].querySelector('button') as HTMLElement | null) : null;
    target?.focus();
  }

  setPad(kind: 'bottom' | 'sides' | 'none', on: boolean, hasTarget: boolean): void {
    const pad = this.el.pad;
    pad.dataset.kind = kind === 'none' ? 'bottom' : kind;
    pad.classList.toggle('on', on && kind !== 'none' && this.modal === null);
    (pad.querySelector('[data-b=target]') as HTMLElement).classList.toggle('gone', !hasTarget);
    pad.classList.toggle('notarget', !hasTarget);
  }

  get lobbyWidth(): number {
    const l = this.el.lobby;
    return l.classList.contains('hidden') ? 0 : l.getBoundingClientRect().right;
  }

  private onClick(e: MouseEvent): void {
    const t = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!t || (t as HTMLButtonElement).disabled) return;
    this.h.click();
    const act = t.dataset.act ?? '';
    const v = Number(t.dataset.v ?? 0);
    const simple: Record<string, () => void> = {
      play: () => this.h.play(),
      retry: () => globalThis.location.reload(),
      menu: () => this.askMenu(),
      gomenu: () => { this.openModal(null); this.h.menu(); },
      leave: () => leaveApp(() => { this.stuck = true; this.update(this.last as UiModel, true); }),
      help: () => this.openModal('help'),
      settings: () => this.openModal('settings'),
      board: () => { this.h.openBoard(0); this.openModal('board'); },
      boardtab: () => this.h.openBoard(v),
      close: () => this.openModal(null),
      mute: () => this.h.mute(),
      aim: () => this.h.cycleTarget(),
      rerun: () => this.h.rerun(),
      practice: () => this.h.practice(true),
      unpractice: () => this.h.practice(false),
      wprev: () => this.h.cycleWatch(-1),
      wnext: () => this.h.cycleWatch(1),
      start: () => this.h.command({ c: 'start' }),
      again: () => this.h.command({ c: 'again' }),
      tolobby: () => this.h.command({ c: 'lobby' }),
      mode: () => this.h.command({ c: 'set', mode: v }),
      bots: () => this.h.command({ c: 'set', bots: v }),
      botlevel: () => this.h.command({ c: 'set', botLevel: v }),
      rounds: () => this.h.command({ c: 'set', rounds: [2, 3, 5][v] }),
      theme: () => this.h.pref({ theme: (['auto', 'dark', 'light'] as const)[v] }),
      rebind: () => this.h.rebind(t.dataset.a as Action, v),
      resetkeys: () => this.h.resetKeys(),
      hideresults: () => this.h.hideResults(true),
      showresults: () => this.h.hideResults(false),
    };
    simple[act]?.();
    // Space must go back to the game after a click, but someone stepping through players by keyboard stays on the arrow.
    const stepping = e.detail === 0 && (act === 'wprev' || act === 'wnext');
    if (act !== 'close' && !stepping && !t.closest('.ui-sheet')) t.blur?.();
  }

  private onInput(e: Event): void {
    const t = e.target as HTMLInputElement;
    if (t.id === 'ghost') {
      this.h.pref({ ghost: t.checked });
      return;
    }
    const map = SLIDERS[t.id];
    if (!map || e.type !== 'input') return;
    const v = Number(t.value);
    const out = this.el.settings.querySelector(`#${t.id}-o`);
    if (out) out.textContent = SLIDER_TEXT[t.id](v);
    this.h.pref(map(v));
  }

  private syncMore(): void {
    const sc = this.el.lobby.querySelector('#lobbyscroll') as HTMLElement | null;
    const more = this.el.lobby.querySelector('#more');
    if (sc && more) more.classList.toggle('on', sc.scrollHeight - sc.scrollTop - sc.clientHeight > 12);
  }

  private fill(id: string, html: string, sig: string, force: boolean): void {
    const el = this.el[id];
    if (!force && this.sig.get(id) === sig) return;
    this.sig.set(id, sig);
    const scroll = el.querySelector('#lobbyscroll,.body') as HTMLElement | null;
    const top = scroll?.scrollTop ?? 0;
    el.innerHTML = html;
    const again = el.querySelector('#lobbyscroll,.body') as HTMLElement | null;
    if (again) again.scrollTop = top;
  }

  update(m: UiModel, force = false): void {
    this.last = m;
    const playing = m.screen === 'play';
    const lobby = playing && (m.st?.ph ?? 0) === 0;
    const results = playing && m.st?.ph === PH_MATCH_END && !m.hideResults && this.modal === null;
    const closed = m.net.status === 'closed';
    this.show('start', !playing && !closed);
    this.show('lobby', lobby && !closed);
    this.show('results', results && !closed);
    this.show('help', this.modal === 'help');
    this.show('settings', this.modal === 'settings');
    this.show('board', this.modal === 'board');
    this.show('confirm', this.modal === 'confirm');
    this.show('closed', closed);
    this.show('hud', playing && !closed);
    this.show('resultschip', playing && m.st?.ph === PH_MATCH_END && m.hideResults);
    if (!this.el.start.classList.contains('hidden')) this.fill('start', startView(m), `${JSON.stringify(m.stats)}${m.net.status}`, force);
    if (!this.el.lobby.classList.contains('hidden')) {
      this.fill('lobby', lobbyView(m), JSON.stringify([m.st?.members, m.st?.settings, m.hostId, m.isHost, m.canStart, m.you]), force);
      this.syncMore();
    }
    if (results) this.fill('results', resultsView(m), `${JSON.stringify(m.st?.members)}${m.idleLeft}${m.isHost}${m.st?.win}`, force);
    if (this.modal === 'help') this.fill('help', helpView(m), JSON.stringify([m.keys, m.touch, m.keyboard]), force);
    if (this.modal === 'settings') this.fill('settings', settingsView(m), JSON.stringify([m.keys, m.rebind, m.rebindNote, m.prefs.theme, m.prefs.tdas, m.touch, m.keyboard]), force);
    if (this.modal === 'confirm') this.fill('confirm', confirmView(), '', force);
    if (this.modal === 'board') this.fill('board', boardView(m), JSON.stringify(m.board), force);
    if (closed) this.fill('closed', closedView(m), m.net.detail, force);
    this.hud(m, playing);
  }

  private fillWatch(w: NonNullable<UiModel['watch']>): void {
    syncWatch(this.el.watch, w);
  }

  private show(id: string, on: boolean): void {
    this.el[id].classList.toggle('hidden', !on);
  }

  private hud(m: UiModel, playing: boolean): void {
    this.el.mutebtn.innerHTML = m.muted ? ICON.mute : ICON.sound;
    const b = bannerText(m);
    const banner = this.el.banner;
    banner.textContent = this.stuck ? STUCK_TEXT : b.text;
    banner.classList.toggle('hidden', !banner.textContent);
    banner.classList.toggle('ui-notice--bad', b.bad);
    const ph = m.st?.ph ?? 0;
    const showAim = playing && m.st?.mode === 0 && m.playing && !m.knocked && (ph === 1 || ph === 2);
    const again = playing && m.knocked && m.canRerun;
    const practise = playing && m.canPractice && !m.practicing;
    this.show('aim', showAim || again || practise || m.practicing);
    const [aim, rerun, practice, unpractice] = Array.from(this.el.aim.querySelectorAll('button'));
    aim.classList.toggle('hidden', !showAim);
    rerun.classList.toggle('hidden', !again);
    practice.classList.toggle('hidden', !practise);
    unpractice.classList.toggle('hidden', !m.practicing);
    this.show('watch', playing && !!m.watch);
    if (m.watch) this.fillWatch(m.watch);
    aim.innerHTML = `${ICON.target} <span></span>`;
    aim.querySelector('span')!.textContent = m.targetName;
    const chip = this.el.chip;
    const slow = m.net.status === 'online' && m.rtt > 400;
    chip.classList.toggle('hidden', !(playing && slow));
    chip.textContent = slow ? `Slow connection, ${m.rtt} ms` : '';
  }
}
