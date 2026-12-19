import type { Award } from '../awards.ts';
import { headline, placeOf } from '../standing.ts';
import { avatar } from './dom.ts';
import { h, setText } from '../../../../../web-shared/src/dom.ts';
import { Lightbox, thumbOf } from './gallery.ts';
import type { Actions, View } from './types.ts';

const AWARD_TEXT: Record<Award[0], (n: number) => string> = {
  artist: (n) => `Best artist, ${n} points from drawing`,
  eye: (n) => `Sharpest eye, ${n} words found`,
  first: (n) => `Quickest on the draw, first to guess ${n} times`,
  fast: (n) => `Fastest guess, ${(n / 1000).toFixed(1)} seconds`,
};

export class ResultsScreen {
  readonly el = h('section', { class: 'screen results' });
  readonly lightbox = new Lightbox();
  private readonly title = h('h1', { class: 'ui-title' });
  private readonly podium = h('div', { class: 'podium' });
  private readonly table = h('div', { class: 'ui-panel standings' });
  private readonly awards = h('div', { class: 'awards' });
  private readonly again = h('button', { class: 'ui-btn ui-btn--primary ui-btn--lg', text: 'Play again' });
  private readonly collage = h('button', { class: 'ui-btn', text: 'Make a collage of all drawings' });
  private readonly wait = h('div', { class: 'ui-muted' });
  private readonly galleryHead = h('div', { class: 'galhead' }, h('h2', { class: 'ui-heading', text: 'Drawings' }), this.collage);
  private readonly gallery = h('div', { class: 'gallery' });
  private shots = 0;
  private key = '';

  constructor(a: Actions, private readonly shotsOf: () => View['gallery']) {
    this.again.addEventListener('click', () => a.again());
    this.collage.addEventListener('click', () => this.lightbox.openCollage(this.shotsOf()));
    this.el.append(this.title, this.podium, h('div', { class: 'endrow' }, this.again), this.wait, this.awards, this.table, this.galleryHead, this.gallery);
  }

  update(v: View): void {
    const s = v.s;
    const st = s.state;
    if (!st) return;
    const ranked = st.players.slice().sort((a, b) => b.score - a.score);
    const places = placeOf(ranked);
    setText(this.title, headline(ranked, s.selfId).text);
    this.again.style.display = s.isHost ? '' : 'none';
    setText(this.wait, s.isHost ? '' : `Back to the lobby in ${Math.ceil(s.left() / 1000)}s, or sooner when the host plays again`);
    this.gallerySync(v);
    const key = `${ranked.map((p) => `${p.id}:${p.score}:${p.here ? 1 : 0}`).join('|')}#${JSON.stringify(st.results)}`;
    if (key === this.key) return;
    this.key = key;
    const name = (p: { name: string; here: boolean }): string => (p.here ? p.name : `${p.name} (left)`);
    const order = ranked.length > 1 && places[0] === places[1] ? [0, 1, 2] : [1, 0, 2];
    this.podium.replaceChildren(...order.filter((i) => ranked[i]).map((i) => {
      const p = ranked[i];
      const tied = places.filter((x) => x === places[i]).length > 1;
      return h('div', { class: `pod p${Math.min(3, places[i])}` }, avatar(p.id, p.name, places[i] === 1 ? 64 : 48),
        h('div', { class: 'nm', text: name(p) }), h('div', { class: 'sc2', text: String(p.score) }), h('div', { class: 'step', text: `${places[i]}${tied ? '=' : ''}` }));
    }));
    const split = new Map(st.results.split.map(([id, g, d]) => [id, [g, d] as const]));
    this.table.replaceChildren(h('div', { class: 'trow thead' }, h('span', { text: 'Player' }), h('span', { text: 'Guessing' }), h('span', { text: 'Drawing' }), h('span', { text: 'Total' })),
      ...ranked.map((p, i) => h('div', { class: 'trow' }, h('span', { class: 'who', text: `${places[i]}${places.filter((x) => x === places[i]).length > 1 ? '=' : '.'} ${name(p)}` }), h('span', { text: String(split.get(p.id)?.[0] ?? 0) }), h('span', { text: String(split.get(p.id)?.[1] ?? 0) }), h('b', { text: String(p.score) }))));
    this.awards.style.display = st.results.awards.length ? '' : 'none';
    this.awards.replaceChildren(...st.results.awards.map(([kind, id, n]) => {
      const who = st.players.find((p) => p.id === id);
      return h('div', { class: 'award' }, avatar(id, who?.name ?? '?', 28), h('div', {}, h('b', { text: who?.name ?? 'Someone' }), h('span', { text: AWARD_TEXT[kind](n) })));
    }));
  }

  private gallerySync(v: View): void {
    if (v.gallery.length === this.shots) return;
    this.shots = v.gallery.length;
    this.galleryHead.style.display = this.gallery.style.display = this.shots ? '' : 'none';
    this.gallery.replaceChildren(...v.gallery.map((g, i) => h('button', { class: 'shot', title: 'Open', attrs: { 'aria-label': `${g.word} by ${g.by}` }, on: { click: () => this.lightbox.openShot(v.gallery, i) } },
      h('img', { attrs: { src: thumbOf(g), alt: `${g.by} drew ${g.word}`, draggable: 'false' } }),
      h('span', { class: 'cap' }, h('b', { text: g.word }), h('span', { text: g.by })))));
  }
}
