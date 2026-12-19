import { leaveButton } from '../../../../../web-shared/src/leavebutton.ts';
import type { Ranked } from '../stats.ts';
import { h, setText, toggle } from '../../../../../web-shared/src/dom.ts';
import type { Actions, View } from './types.ts';

const fmtTenths = (t: number): string => (t > 0 ? `${(t / 10).toFixed(1)}s` : '-');

export class StartScreen {
  readonly el = h('section', { class: 'screen start on' });
  private readonly status = h('div', { class: 'status' });
  private readonly play = h('button', { class: 'ui-btn ui-btn--primary ui-btn--lg', text: 'Play' });
  private readonly board = h('div', { class: 'board' });

  constructor(a: Actions) {
    this.play.addEventListener('click', () => a.enter());
    const hero = h('div', { class: 'ui-panel hero' },
      h('h1', { class: 'ui-title hero-title', text: 'Inkwell' }),
      h('p', { class: 'tag ui-muted', text: 'Draw it. Guess it. Mind your ink.' }),
      h('div', { class: 'row' },
        this.play,
        h('button', { class: 'ui-btn', text: 'How to play', on: { click: () => a.how() } }),
        h('button', { class: 'ui-btn', text: 'Settings', on: { click: () => a.settings() } }),
        leaveButton()),
      this.status,
      this.board);
    this.el.append(hero);
  }

  update(v: View): void {
    const s = v.s;
    const n = [...s.peers.keys()].length;
    this.play.disabled = !v.online;
    const bad = !v.online && v.detail !== '';
    toggle(this.status, 'bad', bad);
    if (!v.online) setText(this.status, v.detail || 'Connecting...');
    else setText(this.status, n <= 1 ? 'You are the first one here. Press Play to start a table.' : `${n} here already. Press Play to join them.`);
    setText(this.play, s.state && s.state.phase !== 'lobby' && s.state.phase !== 'results' ? 'Join the game' : 'Play');
  }

  showBoard(rows: Ranked[] | null): void {
    this.board.replaceChildren();
    if (!rows || rows.length === 0) return;
    const head = h('tr', {}, ...['Player', 'Wins', 'Games', 'Solved', 'Drawn', 'Fastest'].map((t) => h('th', { text: t })));
    const body = rows.slice(0, 6).map((r) => h('tr', { class: r.me ? 'me' : '' },
      h('td', { text: r.name }), h('td', { text: String(r.wins) }), h('td', { text: String(r.games) }),
      h('td', { text: String(r.solved) }), h('td', { text: String(r.drawn) }), h('td', { text: fmtTenths(r.fastest) })));
    this.board.append(h('h2', { class: 'ui-label', text: 'This space, all time' }), h('table', { class: 'ui-table' }, head, ...body));
  }
}
