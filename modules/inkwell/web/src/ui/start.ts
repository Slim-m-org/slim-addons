import type { Ranked } from '../stats.ts';
import { h, ICONS, setText, svg, toggle } from './dom.ts';
import type { Actions, View } from './types.ts';

const fmtTenths = (t: number): string => (t > 0 ? `${(t / 10).toFixed(1)}s` : '-');

export class StartScreen {
  readonly el = h('section', { class: 'screen start on' });
  private readonly status = h('div', { class: 'status' });
  private readonly play = h('button', { class: 'btn primary', text: 'Play' });
  private readonly board = h('div', { class: 'board' });

  constructor(a: Actions) {
    this.play.addEventListener('click', () => a.enter());
    const hero = h('div', { class: 'card hero' },
      svg(ICONS.drop, 'logo'),
      h('h1', { class: 'title serif', text: 'Inkwell' }),
      h('p', { class: 'tag', text: 'Draw it. Guess it. Mind your ink.' }),
      h('div', { class: 'row' },
        this.play,
        h('button', { class: 'btn', text: 'How to play', on: { click: () => a.how() } }),
        h('button', { class: 'btn', text: 'Settings', on: { click: () => a.settings() } })),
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
    if (!v.online) setText(this.status, v.detail || 'Connecting to the table...');
    else setText(this.status, n <= 1 ? 'You are the first one here. Press Play and wait for friends.' : `${n} ${n === 1 ? 'person is' : 'people are'} at the table.`);
    setText(this.play, s.state && s.state.phase !== 'lobby' && s.state.phase !== 'results' ? 'Join the game' : 'Play');
  }

  showBoard(rows: Ranked[] | null): void {
    this.board.replaceChildren();
    if (!rows || rows.length === 0) return;
    const head = h('tr', {}, ...['Player', 'Wins', 'Games', 'Solved', 'Drawn', 'Fastest'].map((t) => h('th', { text: t })));
    const body = rows.slice(0, 6).map((r) => h('tr', { class: r.me ? 'me' : '' },
      h('td', { text: r.name }), h('td', { text: String(r.wins) }), h('td', { text: String(r.games) }),
      h('td', { text: String(r.solved) }), h('td', { text: String(r.drawn) }), h('td', { text: fmtTenths(r.fastest) })));
    this.board.append(h('h3', { text: 'This space, all time' }), h('table', {}, head, ...body));
  }
}
