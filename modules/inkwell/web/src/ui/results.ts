import { avatar, h, setText } from './dom.ts';
import type { Actions, View } from './types.ts';

export class ResultsScreen {
  readonly el = h('section', { class: 'screen results' });
  private readonly title = h('h1', { class: 'ui-title' });
  private readonly podium = h('div', { class: 'podium' });
  private readonly rest = h('div', { class: 'ui-panel rest' });
  private readonly again = h('button', { class: 'ui-btn ui-btn--primary ui-btn--lg', text: 'Play again' });
  private readonly wait = h('div', { class: 'ui-muted' });
  private readonly gallery = h('div', { class: 'gallery' });
  private shots = 0;
  private key = '';

  constructor(a: Actions) {
    this.again.addEventListener('click', () => a.again());
    this.el.append(this.title, this.podium, this.rest, this.gallery, this.again, this.wait);
  }

  update(v: View): void {
    const s = v.s;
    const st = s.state;
    if (!st) return;
    const ranked = st.players.slice().sort((a, b) => b.score - a.score);
    const key = ranked.map((p) => `${p.id}:${p.score}:${p.here ? 1 : 0}`).join('|');
    const top = ranked[0];
    setText(this.title, top ? (top.id === s.selfId ? 'You won' : `${top.name} won`) : 'Game over');
    setText(this.again, s.isHost ? 'Play again' : 'Back to lobby');
    setText(this.wait, s.isHost ? '' : `Back to the lobby in ${Math.ceil(s.left() / 1000)}s, or now with the button`);
    if (v.gallery.length !== this.shots) {
      this.shots = v.gallery.length;
      this.gallery.style.display = this.shots ? '' : 'none';
      this.gallery.replaceChildren(...v.gallery.map((g) => h('figure', { class: 'shot' },
        g.url ? h('img', { attrs: { src: g.url, alt: `${g.by} drew ${g.word}` } }) : h('div', { class: 'noshot', text: 'Drawing not saved' }),
        h('figcaption', {}, h('b', { text: g.word }), h('span', { text: g.by })))));
    }
    if (key === this.key) return;
    this.key = key;
    const order = [1, 0, 2];
    this.podium.replaceChildren(...order.filter((i) => ranked[i]).map((i) => {
      const p = ranked[i];
      return h('div', { class: `pod p${i + 1}` }, avatar(p.id, p.name, i === 0 ? 64 : 48),
        h('div', { class: 'nm', text: p.here ? p.name : `${p.name} (left)` }), h('div', { class: 'sc2', text: String(p.score) }), h('div', { class: 'step', text: String(i + 1) }));
    }));
    this.rest.style.display = ranked.length > 3 ? '' : 'none';
    this.rest.replaceChildren(...ranked.slice(3).map((p, i) => h('div', {}, h('span', { text: `${i + 4}. ${p.here ? p.name : `${p.name} (left)`}` }), h('b', { text: String(p.score) }))));
  }
}
