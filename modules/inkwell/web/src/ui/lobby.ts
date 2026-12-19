import { HINT_COST, INK_CHOICES, ROUND_CHOICES, TIME_CHOICES } from '../consts.ts';
import { speedMax, table } from '../scoring.ts';
import { THEMES } from '../words.ts';
import { summary } from '../custom.ts';
import type { Settings } from '../wire.ts';
import { avatar, paintSeat, ICONS } from './dom.ts';
import { h, setText, svg, syncList, toggle } from '../../../../../web-shared/src/dom.ts';
import type { Actions, View } from './types.ts';

const INK_LABEL = { tight: 'Tight', normal: 'Normal', unlimited: 'Unlimited' } as const;

interface Seg<T> { label: string; value: T }

export class LobbyScreen {
  readonly el = h('section', { class: 'screen lobby' });
  private readonly list = h('div');
  private readonly rows = new Map<string, HTMLElement>();
  private readonly count = h('h2', { class: 'ui-heading' });
  private readonly start = h('button', { class: 'ui-btn ui-btn--primary ui-btn--lg', text: 'Start game' });
  private readonly wait = h('div', { class: 'wait' });
  private readonly note = h('div', { class: 'ui-notice ui-notice--bad note' });
  private readonly theme = h('select', { class: 'ui-select', attrs: { 'aria-label': 'Word theme' } });
  private readonly custom = h('textarea', { class: 'ui-input words', attrs: { rows: '3', maxlength: '1200', placeholder: 'Your own words, one per line or separated by commas', 'aria-label': 'Your own words' } });
  private readonly customNote = h('div', { class: 'ui-muted' });
  private readonly points = h('div', { class: 'ui-muted pointsnote' });
  private readonly segs: Array<{ el: HTMLElement; buttons: HTMLButtonElement[]; values: unknown[]; key: keyof Settings }> = [];

  constructor(private readonly a: Actions) {
    this.start.addEventListener('click', () => a.start());
    const people = h('div', { class: 'ui-panel' }, this.count, this.list, this.note, h('details', { class: 'more' }, h('summary', { text: 'How points work' }), this.points));
    const setup = h('div', { class: 'ui-panel' },
      h('h2', { class: 'ui-heading', text: 'Game setup' }),
      this.seg('Rounds', 'rounds', ROUND_CHOICES.map((n) => ({ label: String(n), value: n }))),
      this.seg('Drawing time', 'drawSec', TIME_CHOICES.map((n) => ({ label: `${n}s`, value: n }))),
      h('details', { class: 'more' }, h('summary', { text: 'More options' }),
        this.seg('Hints for guessers', 'hints', [{ label: 'On', value: true }, { label: 'Off', value: false }]),
        this.seg('Words', 'words', [{ label: 'All', value: 'all' }, { label: 'Easy only', value: 'easy' }]),
        this.seg('Ink on the sheet', 'ink', INK_CHOICES.map((v) => ({ label: INK_LABEL[v], value: v }))),
        h('div', { class: 'ui-field' }, h('label', { class: 'ui-label', text: 'Theme' }), this.theme),
        h('div', { class: 'ui-field' }, h('label', { class: 'ui-label', text: 'Words of your own' }), this.custom, this.customNote)),
    );
    this.buildWords();
    const head = h('div', { class: 'lhead' }, h('h1', { class: 'ui-heading', text: 'Inkwell' }),
      h('div', { class: 'lhelp' },
        h('button', { class: 'ui-btn ui-btn--ghost ui-btn--sm', text: 'How to play', on: { click: () => a.how() } }),
        h('button', { class: 'ui-btn ui-btn--icon', title: 'Settings', attrs: { 'aria-label': 'Settings' }, on: { click: () => a.settings() } }, svg(ICONS.gear))));
    this.el.append(head, h('div', { class: 'lbody' }, people, setup), h('div', { class: 'lfoot' }, this.start, this.wait));
  }

  private touched = false;
  private typedNote = '';

  private report(): void {
    this.typedNote = summary(this.a.customWords(this.custom.value));
    setText(this.customNote, this.typedNote);
  }

  private buildWords(): void {
    this.theme.append(h('option', { text: 'Anything', attrs: { value: 'any' } }), ...THEMES.map((t) => h('option', { text: t[0].toUpperCase() + t.slice(1), attrs: { value: t } })));
    this.theme.addEventListener('change', () => this.a.config({ theme: this.theme.value }));
    let timer: ReturnType<typeof setTimeout> | null = null;
    this.custom.addEventListener('input', () => {
      if (timer) clearTimeout(timer);
      this.touched = true;
      timer = setTimeout(() => this.report(), 400);
    });
    this.custom.addEventListener('keydown', (e) => e.stopPropagation());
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
      paintSeat(row, p.id);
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
    if (cfg) {
      if (this.theme.value !== cfg.theme) this.theme.value = cfg.theme;
      this.theme.disabled = !s.isHost;
      this.custom.disabled = !s.isHost;
      this.custom.style.display = s.isHost ? '' : 'none';
      if (s.isHost && !this.touched && !this.custom.value && cfg.custom.length) this.custom.value = cfg.custom.join('\n');
      const idle = cfg.custom.length ? `${cfg.custom.length} of your words will be offered, one at a time in the third slot.` : 'One of your words is offered in the third slot while any is unused.';
      setText(this.customNote, s.isHost ? this.typedNote || idle : cfg.custom.length ? `${cfg.custom.length} words added by the host` : 'The host can add words of their own');
      this.customNote.style.display = s.isHost || cfg.custom.length ? '' : 'none';
    }
    const guessers = Math.max(1, players.length - 1);
    const places = table(guessers);
    setText(this.points, `The first right guess earns ${places[0]}, later ones a little less, down to ${places[places.length - 1]}. Up to ${speedMax(guessers)} more for guessing fast. A hint costs ${HINT_COST}. The drawer earns more when more people get it.`);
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
