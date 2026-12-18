import { ROUND_CHOICES, TIME_CHOICES } from '../consts.ts';
import type { Settings } from '../wire.ts';
import { avatar, h, ICONS, setText, svg, syncList, toggle } from './dom.ts';
import type { Actions, View } from './types.ts';

interface Seg<T> { label: string; value: T }

export class LobbyScreen {
  readonly el = h('section', { class: 'screen lobby' });
  private readonly list = h('div');
  private readonly rows = new Map<string, HTMLElement>();
  private readonly count = h('h2', { class: 'ui-heading' });
  private readonly start = h('button', { class: 'ui-btn ui-btn--primary ui-btn--lg', text: 'Start game' });
  private readonly wait = h('div', { class: 'wait' });
  private readonly note = h('div', { class: 'ui-notice ui-notice--bad note' });
  private readonly segs: Array<{ el: HTMLElement; buttons: HTMLButtonElement[]; values: unknown[]; key: keyof Settings }> = [];

  constructor(private readonly a: Actions) {
    this.start.addEventListener('click', () => a.start());
    const people = h('div', { class: 'ui-panel' }, this.count, this.list, this.note);
    const setup = h('div', { class: 'ui-panel' },
      h('h2', { class: 'ui-heading', text: 'Game setup' }),
      this.seg('Rounds', 'rounds', ROUND_CHOICES.map((n) => ({ label: String(n), value: n }))),
      this.seg('Drawing time', 'drawSec', TIME_CHOICES.map((n) => ({ label: `${n}s`, value: n }))),
      this.seg('Hints for guessers', 'hints', [{ label: 'On', value: true }, { label: 'Off', value: false }]),
      this.seg('Words', 'words', [{ label: 'All', value: 'all' }, { label: 'Easy only', value: 'easy' }]),
      h('div', { class: 'startrow', style: { textAlign: 'center', marginTop: '18px' } }, this.start),
      this.wait);
    this.el.append(people, setup,
      h('button', { class: 'ui-btn ui-btn--icon fab', title: 'Settings', attrs: { 'aria-label': 'Settings' }, on: { click: () => a.settings() } }, svg(ICONS.gear)),
      h('button', { class: 'ui-btn ui-btn--ghost ui-btn--sm', text: 'How to play', style: { position: 'fixed', left: '14px', bottom: '14px' }, on: { click: () => a.how() } }));
  }

  private seg<T extends string | number | boolean>(title: string, key: keyof Settings, opts: Array<Seg<T>>): HTMLElement {
    const el = h('div', { class: 'ui-seg' });
    const buttons = opts.map((o) => {
      const b = h('button', { text: o.label, on: { click: () => this.a.config({ [key]: o.value } as Partial<Settings>) } });
      el.append(b);
      return b;
    });
    this.segs.push({ el, buttons, values: opts.map((o) => o.value), key });
    return h('div', { class: 'ui-field' }, h('label', { class: 'ui-label', text: title }), el);
  }

  update(v: View): void {
    const s = v.s;
    const st = s.state;
    const players = st?.players.filter((p) => p.here) ?? [];
    setText(this.count, `Players (${players.length})`);
    syncList(this.list, this.rows, players.map((p) => p.id), (id) => {
      const p = players.find((x) => x.id === id);
      const nm = h('span', { class: 'grow' });
      const tags = h('span');
      const row = h('div', { class: 'ui-row' }, avatar(id, p?.name ?? '?'), nm, tags);
      row.dataset.name = '';
      return row;
    });
    for (const p of players) {
      const row = this.rows.get(p.id);
      if (!row) continue;
      const nm = row.querySelector('.grow') as HTMLElement;
      setText(nm, p.name);
      const tags = row.lastElementChild as HTMLElement;
      const want = `${p.id === s.hostId ? 'h' : ''}${p.id === s.selfId ? 'y' : ''}`;
      if (tags.dataset.k !== want) {
        tags.dataset.k = want;
        tags.replaceChildren();
        if (p.id === s.hostId) tags.append(h('span', { class: 'ui-pill', text: 'host' }), ' ');
        if (p.id === s.selfId) tags.append(h('span', { class: 'ui-pill ui-pill--muted', text: 'you' }));
      }
    }
    const cfg = st?.settings;
    for (const g of this.segs) {
      g.buttons.forEach((b, i) => {
        toggle(b, 'on', cfg ? cfg[g.key] === g.values[i] : false);
        b.disabled = !s.isHost;
      });
    }
    const enough = players.length >= 2;
    this.start.style.display = s.isHost ? '' : 'none';
    this.start.disabled = !enough;
    const hostName = s.nameOf(s.hostId);
    if (s.isHost) setText(this.wait, enough ? (players.length < 3 ? 'Works with two players, better with three or more.' : 'Start when everyone is in.') : 'Waiting for another player');
    else setText(this.wait, `Waiting for ${hostName} to start`);
    this.wait.classList.toggle('dots', !enough || !s.isHost);
    this.note.style.display = st?.note ? '' : 'none';
    setText(this.note, st?.note ?? '');
  }
}
