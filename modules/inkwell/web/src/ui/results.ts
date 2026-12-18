import { avatar, h, setText } from './dom.ts';
import type { Actions, View } from './types.ts';

const COLORS = ['#7b8dff', '#f5b942', '#ff6b6b', '#5be3a8', '#a78bfa', '#2fb5c9'];

export class ResultsScreen {
  readonly el = h('section', { class: 'screen results' });
  private readonly title = h('h1', { class: 'title serif', style: { fontSize: 'clamp(1.8rem,6vw,2.8rem)' } });
  private readonly podium = h('div', { class: 'podium' });
  private readonly rest = h('div', { class: 'card rest' });
  private readonly again = h('button', { class: 'btn primary', text: 'Play again' });
  private readonly wait = h('div', { class: 'muted' });
  private readonly gallery = h('div', { class: 'gallery' });
  private shots = 0;
  private readonly confetti = h('div', { class: 'blobs' });
  private key = '';

  constructor(a: Actions) {
    this.again.addEventListener('click', () => a.again());
    this.el.append(this.confetti, this.title, this.podium, this.rest, this.gallery, this.again, this.wait);
  }

  update(v: View): void {
    const s = v.s;
    const st = s.state;
    if (!st) return;
    const ranked = st.players.slice().sort((a, b) => b.score - a.score);
    const key = ranked.map((p) => `${p.id}:${p.score}:${p.here ? 1 : 0}`).join('|');
    const top = ranked[0];
    setText(this.title, top ? (top.id === s.selfId ? 'You win!' : `${top.name} wins!`) : 'Game over');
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
    this.confetti.replaceChildren(...Array.from({ length: 26 }, (_, i) => {
      const d = h('i', { style: { position: 'absolute', top: '-20px', left: `${(i * 37) % 100}%`, width: `${8 + (i % 4) * 3}px`, height: `${12 + (i % 3) * 4}px`, borderRadius: '40% 60% 50% 50%', background: COLORS[i % COLORS.length], opacity: '.85', animation: `fall ${3.5 + (i % 5) * 0.6}s linear ${(i % 7) * 0.35}s infinite` } });
      return d;
    }));
  }
}
