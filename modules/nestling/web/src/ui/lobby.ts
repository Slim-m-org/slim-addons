import { MAX_SAVES, MAX_SEATS, MIN_SEATS } from '../consts.ts';
import type { SavedTable } from '../save.ts';
import type { Session } from '../session.ts';
import type { Lobby } from '../wire.ts';
import { BIRDS } from '../data/index.ts';
import { LEVELS, type Level } from '../rules/hardbot.ts';
import { HAB_NAME, HABS } from '../rules/types.ts';
import { sceneCanvas } from './art.ts';
import { avatar } from './dom.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { leaveButton } from '../../../../../web-shared/src/leavebutton.ts';

export interface LobbyActions { start(): void; resume(s: SavedTable): void; drop(s: SavedTable): void; rounds(n: number): void; bot(add: boolean): void; autopilot(on: boolean): void; level(l: Level): void; swap(on: boolean): void }

const ago = (ms: number): string => {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return 'just now';
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

// Four habitats with a bird each, so the waiting room looks like the valley being played for.
function gallery(): HTMLElement {
  const box = h('div', { class: 'gallery', attrs: { 'aria-hidden': 'true' } });
  for (const hab of HABS) {
    const idx = Math.max(0, BIRDS.findIndex((b) => b.habs[0] === hab && b.pts >= 3));
    box.append(h('div', { class: `gtile ${hab}` }, sceneCanvas(idx, hab, 240, 150), h('span', { text: HAB_NAME[hab] })));
  }
  return box;
}

export class LobbyScreen {
  readonly el = h('section', { class: 'screen lobby' });
  private readonly panel = h('div', { class: 'ui-panel hero' });
  saved: SavedTable[] = [];
  noSave = false;
  private notice = '';
  private noticeAt = -1e9;

  // A short message above the table, such as a save that could not be read.
  say(text: string): void {
    this.notice = text;
    this.noticeAt = performance.now();
  }

  noticeKey(): string {
    return performance.now() - this.noticeAt < 8000 ? this.notice : '';
  }

  constructor(private readonly a: LobbyActions) {
    this.el.append(h('div', { class: 'lobbywrap' }, gallery(), this.panel));
  }

  update(s: Session, now: number): void {
    const l = s.lobby;
    const host = s.isHost;
    const kids: Array<Node | null> = [h('h2', { class: 'ui-heading', text: 'The table' })];
    const list = h('div', { class: 'ui-list' });
    (l?.seats ?? []).forEach((seat) => {
      list.append(h('div', { class: 'seat' }, avatar(seat.name, seat.name, 32), h('span', { class: 'grow', text: seat.name }),
        seat.bot ? h('span', { class: 'ui-pill ui-pill--muted', text: 'bot' }) : null, seat.pid === s.hostId ? h('span', { class: 'ui-pill', text: 'host' }) : null));
    });
    kids.push(list);
    const spectators = [...s.peers.keys()].length - (l?.seats.filter((x) => !x.bot).length ?? 0);
    if (spectators > 0) kids.push(h('p', { class: 'ui-muted', text: `${spectators} watching (the table seats ${MAX_SEATS})` }));
    if (host && l) kids.push(this.controls(l));
    else kids.push(h('p', { class: 'ui-muted', text: l ? `${l.rounds >= 5 ? 'Full game, 6 rounds' : 'Short game, 4 rounds'}, ${l.level} bots. The host starts the game and sets the table.` : 'Waiting for the host...' }));
    if (!host && l && !l.seats.some((x) => x.pid === s.selfId) && l.seats.length >= MAX_SEATS) kids.push(h('p', { class: 'ui-notice', attrs: { 'data-full': '1' }, text: `The table is full (${MAX_SEATS} seats). You are watching and can take a seat when one frees up.` }));
    if (host && this.noSave) kids.push(h('p', { class: 'ui-muted', text: 'Saving is not available here, so the game ends if the host leaves.' }));
    if (this.noticeKey()) kids.push(h('p', { class: 'ui-notice', attrs: { role: 'status' }, text: this.noticeKey() }));
    kids.push(h('div', { class: 'row' }, host && !s.recovering && l ? this.startBtn(l.seats.length) : null, leaveButton()));
    if (host && this.saved.length) kids.push(this.savedList(now));
    this.panel.replaceChildren(...kids.filter((x): x is Node => !!x));
  }

  private startBtn(n: number): HTMLElement {
    const b = h('button', { class: 'ui-btn ui-btn--primary ui-btn--lg', text: n < MIN_SEATS ? 'Start with a bot' : 'Start the game', attrs: { 'data-go': 'start' }, on: { click: () => this.a.start() } });
    return b;
  }

  private controls(l: Lobby): HTMLElement {
    const { rounds, autopilot } = l;
    const seats = l.seats.length;
    const hasBot = l.seats.some((x) => x.bot);
    const seg = h('div', { class: 'ui-seg' },
      ...[[4, 'Short, 4 rounds'], [6, 'Full, 6 rounds']].map(([n, t]) => h('button', { text: String(t), attrs: { 'aria-pressed': String(rounds === n || (n === 4 && rounds < 5 && rounds !== 6)) }, on: { click: () => this.a.rounds(Number(n)) } })));
    const bots = h('div', { class: 'row' },
      h('button', { class: 'ui-btn ui-btn--sm', text: 'Add a bot', on: { click: () => this.a.bot(true) } }),
      h('button', { class: 'ui-btn ui-btn--sm', text: 'Remove a bot', on: { click: () => this.a.bot(false) } }));
    const levels = h('div', { class: 'ui-seg', attrs: { 'aria-label': 'Bot level' } },
      ...LEVELS.map((x) => h('button', { text: x[0].toUpperCase() + x.slice(1), attrs: { 'aria-pressed': String(l.level === x), 'data-level': x }, on: { click: () => this.a.level(x) } })));
    (bots.firstChild as HTMLButtonElement).disabled = seats >= MAX_SEATS;
    (bots.lastChild as HTMLButtonElement).disabled = !hasBot;
    const box = h('input', { attrs: { type: 'checkbox', id: 'autopilot' } });
    box.checked = autopilot;
    box.addEventListener('change', () => this.a.autopilot(box.checked));
    const swap = h('input', { attrs: { type: 'checkbox', id: 'swap' } });
    swap.checked = l.swap;
    swap.addEventListener('change', () => this.a.swap(swap.checked));
    return h('div', { class: 'ui-field' }, h('span', { class: 'ui-label', text: 'Length' }), seg, h('span', { class: 'ui-muted lenhint', text: 'Short: about 18 turns each. Full: about 30. Some weather adds or takes one.' }), h('div', { class: 'ui-field' }, bots, h('span', { class: 'ui-label lvl', text: 'Bot level' }), levels),
      h('label', { class: 'ui-toggle', attrs: { for: 'autopilot' } }, box, h('span', { text: 'A bot plays for anyone who is away, or slow to move for a minute and a half' })),
      h('label', { class: 'ui-toggle', attrs: { for: 'swap' } }, swap, h('span', { text: 'Someone joining late may take over a bot\'s seat' })));
  }

  private savedList(now: number): HTMLElement {
    const box = h('div', { class: 'saved' }, h('span', { class: 'ui-label', text: 'Saved tables' }));
    for (const s of this.saved.slice(0, MAX_SAVES)) {
      const names = s.meta.roster.map((r) => r[0]).join(', ');
      box.append(h('div', { class: 'ui-row' }, h('span', { class: 'grow', text: `${s.host}: ${names} (round ${s.meta.round + 1} of ${s.meta.rounds}, ${ago(now - s.meta.at)})` }),
        h('button', { class: 'ui-btn ui-btn--sm', text: 'Resume', attrs: { 'data-resume': s.meta.tid }, on: { click: () => this.a.resume(s) } }),
        s.mine ? h('button', { class: 'ui-btn ui-btn--sm', text: 'Delete', attrs: { 'data-drop': s.meta.tid }, on: { click: () => this.a.drop(s) } }) : null));
    }
    return box;
  }
}

