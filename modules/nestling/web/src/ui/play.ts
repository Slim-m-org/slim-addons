import { BIRDS } from '../data/index.ts';
import { GOALS, WEATHER } from '../data/season.ts';
import { actionSize, defaultPay, welcomeCost } from '../rules/bonus.ts';
import { enc } from '../rules/effects.ts';
import type { Note } from '../rules/state.ts';
import { FOODS, HABS, type Hab } from '../rules/types.ts';
import type { PubView } from '../view.ts';
import { boardEl, displayEl, legalHabs, pantryEl } from './board.ts';
import { mineEl, oppsEl, scrollToActive } from './strip.ts';
import { effectText, handCard } from './cards.ts';
import { h, toggle } from '../../../../../web-shared/src/dom.ts';
import { goalsEl, logEl, roundEl, seasonEl } from './info.ts';
import { describeNote, stepMs, type Line } from './log.ts';
import { fitLabel, nudgeButton, watching } from './seating.ts';
import { guideEl, HOWTO } from './guide.ts';
import { recapEl, recentEl } from './recent.ts';
import { btn, foodChoiceEl, hintEl, keepEl, payEl, yesNoEl } from './prompts.ts';
import { previewable } from './sheets.ts';
import { goalValue } from '../rules/score.ts';
import { boardOf, NO_MODE, seatLike, stockOf, type Env, type Mode } from './types.ts';
import { ACTION_ICON } from './icons.ts';

function pipClass(i: number, round: number): string {
  if (i === round) return 'on';
  return i < round ? 'done' : '';
}

export interface Hooks { menu(): void; rule(title: string, text: string): void }

const WIDE = '(min-width:1000px) and (min-height:600px)';

const ACTIONS = [
  { k: 'forage', name: 'Forage' },
  { k: 'welcome', name: 'Welcome' },
  { k: 'nest', name: 'Nest' },
  { k: 'study', name: 'Study' },
] as const;

export class PlayScreen {
  readonly el = h('section', { class: 'screen play' });
  mode: Mode = { ...NO_MODE };
  viewSeat = -1;
  lines: Line[] = [];
  private readonly top = h('div', { class: 'top' });
  private readonly mine = h('div', { class: 'minebox' });
  private readonly oppsBox = h('div', { class: 'oppsbox' });
  private readonly boardWrap = h('div', { class: 'boardwrap' });
  private readonly side = h('div', { class: 'side' });
  private readonly dock = h('div', { class: 'dock' });
  private readonly recentBox = h('div', { class: 'recentbox' });
  private recapBox: HTMLElement | null = null;
  private recapTimer = 0;
  private readonly wide = matchMedia(WIDE);
  private pulseUntil = 0;
  private reason = '';
  private lastKey = '';
  private queue: Array<{ n: Note; v: PubView }> = [];
  private playing = false;
  motion = true;
  onUpdated: () => void = () => undefined;

  constructor(private readonly env: Env, private readonly hooks: Hooks) {
    this.el.append(this.top, this.mine, this.oppsBox, this.boardWrap, this.side, this.dock);
    document.addEventListener('keydown', (e) => this.key(e));
    this.wide.addEventListener('change', () => this.update());
    new ResizeObserver(() => this.measure()).observe(this.boardWrap);
  }

  private sizeOf(w: number, hgt: number): string {
    if (hgt < 70) return 'tiny';
    return hgt < 96 || w < 118 ? 'compact' : 'full';
  }

  // Cards show as many whole lines of effect text as fit, ending in an ellipsis, and none when not even one fits.
  private measure(): void {
    const slot = this.boardWrap.querySelector<HTMLElement>('.brow > :nth-child(4)');
    if (slot) {
      const r = slot.getBoundingClientRect();
      this.boardWrap.dataset.size = this.sizeOf(r.width, r.height);
    }
    for (const lab of this.el.querySelectorAll<HTMLElement>('.lab')) fitLabel(lab);
    for (const fx of this.el.querySelectorAll<HTMLElement>('.tile .fxl')) {
      const text = fx.lastElementChild as HTMLElement | null;
      if (!text || fx.offsetParent === null) continue;
      const lines = Math.floor(fx.clientHeight / 13.5);
      fx.style.visibility = lines > 0 ? '' : 'hidden';
      text.style.webkitLineClamp = String(Math.max(1, lines));
    }
  }

  private get v(): PubView | null {
    return this.env.model.view;
  }

  private get me(): number {
    return this.env.model.seat;
  }

  private key(e: KeyboardEvent): void {
    if (!this.el.classList.contains('on') || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.ui-overlay.on')) return;
    if (e.key === 'Escape' && this.mode.k !== 'none') this.setMode({ ...NO_MODE });
    const n = Number(e.key);
    if (n >= 1 && n <= 4 && this.canAct()) this.start(ACTIONS[n - 1].k);
  }

  private canAct(): boolean {
    const p = this.v?.pend;
    return !!p && p.kind === 'act' && p.seat === this.me && this.me >= 0;
  }

  private setMode(m: Mode): void {
    this.mode = m;
    this.reason = '';
    this.update();
  }

  private send(a: Parameters<Env['model']['act']>[0]): void {
    this.mode = { ...NO_MODE };
    this.reason = '';
    this.env.cue('click');
    this.env.model.act(a);
    this.update();
  }

  // The seat whose valley is on show: mine, or one picked from the strip, or whoever is playing.
  private shown(v: PubView): number {
    if (this.viewSeat >= 0 && this.viewSeat < v.seats.length) return this.viewSeat;
    return this.me >= 0 ? this.me : v.active;
  }

  update(): void {
    const v = this.v;
    if (!v) return;
    const key = `${v.v}.${v.pend?.kind}.${v.pend?.seat}.${this.env.model.nudgeLine()}`;
    if (!this.canAct()) this.mode = { ...NO_MODE };
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.dock.scrollTop = 0;
      if (this.canAct()) this.announce();
    }
    const tray = this.dock.querySelector('.tray')?.scrollLeft ?? 0;
    for (const old of document.querySelectorAll('.hover-card')) old.remove();
    this.place();
    this.buildTop(v);
    this.buildMine(v);
    this.buildBoard(v);
    this.buildSide(v);
    this.buildDock(v);
    const t = this.dock.querySelector('.tray');
    if (t) t.scrollLeft = tray;
    this.measure();
    this.onUpdated();
  }

  private announce(): void {
    this.env.cue('turn');
    this.pulseUntil = Date.now() + 1800;
  }

  // The wide layout keeps the other players above the market; the narrow ones give them a row of their own.
  private place(): void {
    const into = this.wide.matches ? this.side : this.el;
    if (this.oppsBox.parentElement === into) return;
    if (into === this.side) this.side.prepend(this.oppsBox);
    else this.el.insertBefore(this.oppsBox, this.boardWrap);
  }

  private buildTop(v: PubView): void {
    const w = WEATHER.find((x) => x.id === v.weather[v.round]);
    const g = GOALS.find((x) => x.id === v.goals[v.round]);
    const pips = h('span', { class: 'pips', attrs: { 'aria-label': `Round ${v.round + 1} of ${v.rounds}` } });
    for (let i = 0; i < v.rounds; i++) pips.append(h('i', { class: pipClass(i, v.round) }));
    const now = g ? ` Now: ${v.seats.map((s) => `${s.name} ${goalValue(g.id, seatLike(s))}`).join(', ')}.` : '';
    const chip = (cls: string, lead: string, name: string, text: string, more = ''): HTMLElement =>
      h('button', { class: `chip ${cls}`, attrs: { 'aria-label': `${lead} ${name}: ${text}` }, on: { click: () => this.hooks.rule(`${lead}: ${name}`, `${text}${more}`) } },
        h('span', { class: 'lead', text: lead }), h('b', { text: name }), h('span', { class: 'ui-dim', text }));
    this.top.replaceChildren(pips, chip('weather', 'Weather', w?.name ?? '', w?.text ?? ''), chip('goal', 'Goal', g?.name ?? '', g?.text ?? '', now),
      h('span', { class: 'grow' }),
      h('button', { class: 'ui-btn ui-btn--sm menubtn', attrs: { 'aria-label': 'Menu' }, on: { click: () => this.hooks.menu() } }, ACTION_ICON.menu(), h('span', { class: 'mtxt', text: 'Menu' })));
  }

  private buildMine(v: PubView): void {
    const shown = this.shown(v);
    const looking = this.me >= 0 && shown !== this.me && shown >= 0;
    const bar = mineEl(v, this.me, this.env.model.priv?.hand.length ?? 0, this.env.model.name);
    if (looking) {
      bar.append(h('span', { class: 'lookat', text: `Looking at ${v.seats[shown].name}'s valley` }),
        btn('Back to mine', () => { this.viewSeat = -1; this.update(); }, false, 'ui-btn--sm'));
    }
    this.mine.replaceChildren(bar);
  }

  private buildSide(v: PubView): void {
    if (!this.wide.matches) {
      this.side.replaceChildren();
      return;
    }
    const mkt = this.marketEl(v);
    this.side.replaceChildren(this.oppsBox, mkt, roundEl(v, this.env.model.priv, this.me), logEl(this.lines));
  }

  infoPanels(): HTMLElement[] {
    const v = this.v;
    return v ? [this.marketEl(v), seasonEl(v), goalsEl(v, this.env.model.priv, this.me), logEl(this.lines)] : [];
  }

  private buildBoard(v: PubView): void {
    const shown = this.shown(v);
    this.oppsBox.replaceChildren(oppsEl(v, this.me, this.viewSeat, (i) => { this.viewSeat = this.viewSeat === i ? -1 : i; this.update(); }));
    scrollToActive(this.oppsBox.firstElementChild as HTMLElement | null);
    const own = shown === this.me;
    const mode = this.mode;
    const legalRows = own && mode.k === 'welcome' && mode.card >= 0 ? legalHabs(v, v.seats[this.me], mode.card) : [];
    const pickable = new Set<string>();
    const chosen = new Map<string, number>();
    const pend = v.pend;
    if (own && this.me >= 0) {
      if (mode.k === 'nest') this.eggTargets(v).forEach((t) => pickable.add(`${Math.floor(t / 4)}.${t % 4}`));
      if (pend?.kind === 'egg' && pend.seat === this.me) pend.opts.forEach((t) => pickable.add(`${Math.floor(t / 4)}.${t % 4}`));
      for (const t of mode.picks) if (mode.k === 'nest') chosen.set(`${Math.floor(t / 4)}.${t % 4}`, (chosen.get(`${Math.floor(t / 4)}.${t % 4}`) ?? 0) + 1);
    }
    const seat = v.seats[shown >= 0 ? shown : 0];
    const board = boardEl(this.env, v, seat, {
      seat: shown, mine: own, mode, legalRows, pickable, chosen,
      onRow: (row) => this.pickRow(v, row),
      onBird: (row, slot) => this.pickBird(v, row, slot),
    });
    this.boardWrap.replaceChildren(board);
  }

  // The pantry and the three cards on show; always at hand on a wide screen, and in the dock when it is needed.
  private marketEl(v: PubView): HTMLElement {
    const own = this.shown(v) === this.me;
    const mode = this.mode;
    const pend = v.pend;
    const tokens = new Set<number>();
    if (own && (mode.k === 'forage' || (pend?.kind === 'pantry' && pend.seat === this.me))) v.pantry.forEach((_, i) => tokens.add(i));
    const pantry = pantryEl(v, tokens, mode.k === 'forage' ? mode.picks : [], (i) => this.pickToken(v, i));
    const studying = own && mode.k === 'study';
    return h('div', { class: 'market' },
      h('div', { class: 'panel' }, h('h3', { text: 'Pantry' }), pantry),
      h('div', { class: 'panel' }, h('h3', { text: 'Cards to study' }), displayEl(this.env, v, mode.picks, studying, (i) => this.pickDisplay(v, i), () => this.pickDeck(v))));
  }

  private eggTargets(v: PubView): number[] {
    const s = v.seats[this.me];
    const out: number[] = [];
    const queued = new Map<number, number>();
    for (const t of this.mode.picks) queued.set(t, (queued.get(t) ?? 0) + 1);
    s.board.forEach((row, r) => row.forEach(([c, eggs], i) => {
      if (BIRDS[c].cap - eggs - (queued.get(enc(r, i)) ?? 0) > 0) out.push(enc(r, i));
    }));
    return out;
  }

  private sizes(v: PubView): { forage: number; nest: number; study: number; room: number } {
    const b = boardOf(v.seats[this.me]);
    const room = b.flat().reduce((n, x) => n + (BIRDS[x.c].cap - x.eggs), 0);
    return {
      forage: Math.min(actionSize('forage', b, v.mods), v.pantry.length),
      nest: Math.min(actionSize('nest', b, v.mods), room),
      study: Math.min(actionSize('study', b, v.mods), v.deckN + v.display.length),
      room,
    };
  }

  private start(k: (typeof ACTIONS)[number]['k']): void {
    this.env.cue('click');
    this.viewSeat = -1;
    this.setMode({ ...NO_MODE, k });
  }

  private pickToken(v: PubView, i: number): void {
    const p = v.pend;
    if (p?.kind === 'pantry' && p.seat === this.me && p.opts.includes(i)) return this.send({ t: 'c', v: i });
    if (this.mode.k !== 'forage') return;
    const picks = this.mode.picks.includes(i) ? this.mode.picks.filter((x) => x !== i) : [...this.mode.picks, i];
    if (picks.length <= this.sizes(v).forage) this.setMode({ ...this.mode, picks });
  }

  private pickDisplay(v: PubView, i: number): void {
    if (this.mode.k !== 'study') return;
    const picks = this.mode.picks.includes(i) ? this.mode.picks.filter((x) => x !== i) : [...this.mode.picks, i];
    if (picks.length <= this.sizes(v).study) this.setMode({ ...this.mode, picks });
  }

  private pickDeck(v: PubView): void {
    if (this.mode.k !== 'study' || this.mode.picks.length >= this.sizes(v).study || this.mode.picks.filter((x) => x < 0).length >= v.deckN) return;
    this.setMode({ ...this.mode, picks: [...this.mode.picks, -1] });
  }

  private pickBird(v: PubView, row: number, slot: number): void {
    const p = v.pend;
    if (p?.kind === 'egg' && p.seat === this.me && p.opts.includes(enc(row, slot))) return this.send({ t: 'c', v: enc(row, slot) });
    if (this.mode.k === 'nest' && this.eggTargets(v).includes(enc(row, slot)) && this.mode.picks.length < this.sizes(v).nest) {
      this.setMode({ ...this.mode, picks: [...this.mode.picks, enc(row, slot)] });
    } else this.env.cards.show(v.seats[this.shown(v)].board[row][slot][0], HABS[row]);
  }

  private pickRow(v: PubView, row: number): void {
    if (this.mode.k !== 'welcome' || this.mode.card < 0) return;
    const s = v.seats[this.me];
    const hab = HABS[row];
    const cost = welcomeCost(BIRDS[this.mode.card], boardOf(s), v.mods, v.disc[this.me], hab);
    this.setMode({ ...this.mode, hab: row, pay: defaultPay(cost, stockOf(s.food)) ?? [0, 0, 0, 0] });
  }

  private pickCard(v: PubView, c: number): void {
    const p = v.pend;
    if (p?.kind === 'card' && p.seat === this.me) return this.send({ t: 'c', v: this.env.model.priv?.hand.indexOf(c) ?? -1 });
    if (!this.canAct()) return this.env.cards.show(c, BIRDS[c].habs[0]);
    const legal = legalHabs(v, v.seats[this.me], c);
    if (legal.length === 0) return this.say(`${BIRDS[c].name} cannot come yet: ${this.why(v, c)}.`);
    if (legal.length === 1) {
      const s = v.seats[this.me];
      const cost = welcomeCost(BIRDS[c], boardOf(s), v.mods, v.disc[this.me], HABS[legal[0]]);
      this.setMode({ k: 'welcome', picks: [], card: c, hab: legal[0], pay: defaultPay(cost, stockOf(s.food)) ?? [0, 0, 0, 0] });
    } else this.setMode({ k: 'welcome', picks: [], card: c, hab: -1, pay: [] });
  }

  private buildDock(v: PubView): void {
    const kids: HTMLElement[] = [];
    const turn = h('div', { class: `turn${this.canAct() ? ' yours' : ''}${Date.now() < this.pulseUntil && this.motion ? ' pulse' : ''}` });
    turn.append(h('span', { class: 'msg', text: this.statusLine(v) }));
    const left = v.seats[this.me]?.turns ?? 0;
    if (this.canAct() && this.mode.k === 'none' && left > 0) turn.append(h('span', { class: 'left', text: `${left} ${left === 1 ? 'turn' : 'turns'} left` }));
    if (v.undo === this.me && this.me >= 0) turn.append(btn('Undo', () => this.env.model.undo(), false, 'ui-btn--sm'));
    const nudge1 = this.me >= 0 ? nudgeButton(v, this.me, this.env.model) : null;
    if (nudge1) turn.append(nudge1);
    kids.push(turn);
    if (!this.wide.matches && this.mode.k === 'none' && this.me >= 0) {
      this.recentBox.classList.toggle('yourturn', this.canAct());
      this.refreshRecent();
      kids.push(this.recentBox);
    }
    if (this.reason) kids.push(h('div', { class: 'reason', attrs: { role: 'status' }, text: this.reason }));
    const needMarket = !this.wide.matches && this.canAct() && (this.mode.k === 'forage' || this.mode.k === 'study');
    const pendPantry = !this.wide.matches && v.pend?.kind === 'pantry' && v.pend.seat === this.me;
    if (needMarket || pendPantry) kids.push(this.marketEl(v));
    const nudge = this.env.model.nudgeLine();
    if (nudge && this.canAct()) kids.push(h('div', { class: 'reason', attrs: { role: 'status' }, text: nudge }));
    if (this.me < 0) kids.push(...watching(v, this.env.model));
    else kids.push(...this.prompts(v));
    const paying = this.mode.k === 'welcome' && this.mode.card >= 0;
    if (this.me >= 0 && !paying) kids.push(this.tray(v));
    this.dock.replaceChildren(...kids);
  }

  private statusLine(v: PubView): string {
    const pend = v.pend;
    if (v.phase === 'setup') return this.me >= 0 && this.env.model.priv?.opts.length ? 'Pick your private goal' : 'Waiting for everyone to pick a goal';
    if (!pend) return '';
    const m = this.mode;
    if (pend.seat === this.me && m.k === 'welcome' && m.card >= 0) {
      return m.hab < 0 ? `Where will ${BIRDS[m.card].name} live?` : `Pay for ${BIRDS[m.card].name}`;
    }
    if (pend.seat === this.me) return pend.kind === 'act' ? 'Your turn: choose an action' : 'Your choice';
    const who = v.seats[pend.seat];
    const doing = pend.kind === 'act' ? 'taking a turn' : 'choosing';
    return `${who?.name ?? 'Someone'} is ${doing}${who?.away ? ' (away)' : ''}`;
  }

  private prompts(v: PubView): HTMLElement[] {
    const pend = v.pend;
    const priv = this.env.model.priv;
    const m = this.mode;
    if (v.phase === 'setup') return [...(priv && priv.opts.length ? [keepEl(priv, v.rounds, (i) => this.send({ t: 'k', s: this.me, i }))] : []), guideEl()];
    if (!pend || pend.seat !== this.me) return [];
    if (pend.kind === 'food') return [foodChoiceEl(pend, (i) => this.send({ t: 'c', v: i }))];
    if (pend.kind === 'yn') return [yesNoEl(pend, (yes) => this.send({ t: 'c', v: yes ? 1 : 0 }))];
    const who = this.asker(v);
    if (pend.kind === 'pantry') return [hintEl(`${who}Take a token from the pantry. ${pend.text}`)];
    if (pend.kind === 'egg') return [hintEl(`${who}Tap a bird to lay the egg. ${pend.text}`)];
    if (pend.kind === 'card') return [hintEl(`${who}${pend.text || 'Discard a card from your hand.'}`, { label: 'Keep my cards', on: () => this.send({ t: 'c', v: -1 }) })];
    if (pend.kind !== 'act') return [];
    if (m.k === 'forage') return [this.confirmBar(`Take ${this.sizes(v).forage} tokens from the pantry`, m.picks.length, this.sizes(v).forage, () => this.send({ t: 'f', p: m.picks }))];
    if (m.k === 'nest') return [this.confirmBar(`Place ${this.sizes(v).nest} eggs on birds with room`, m.picks.length, this.sizes(v).nest, () => this.send({ t: 'n', e: m.picks }), () => this.setMode({ ...m, picks: [] }))];
    if (m.k === 'study') return [this.confirmBar(`Take ${this.sizes(v).study} cards from the display or the deck`, m.picks.length, this.sizes(v).study, () => this.send({ t: 's', d: m.picks }))];
    if (m.k === 'welcome') return [this.welcomePrompt(v, m)];
    return [this.actionsEl(v), ...(boardOf(v.seats[this.me]).flat().length === 0 ? [h('p', { class: 'howto ui-dim', text: HOWTO })] : [])];
  }

  // The bird whose ability is waiting on an answer, so the prompt says who is asking.
  private asker(v: PubView): string {
    const src = v.pend?.src;
    const b = src ? v.seats[src[0]]?.board[src[1]]?.[src[2]] : null;
    return b ? `${BIRDS[b[0]].name} asks: ` : '';
  }

  private welcomePrompt(v: PubView, m: Mode): HTMLElement {
    if (m.card < 0) return hintEl('Choose a bird from your hand.', { label: 'Cancel', on: () => this.setMode({ ...NO_MODE }) });
    if (m.hab < 0) return hintEl(`Where will ${BIRDS[m.card].name} live? Tap a highlighted row. ${effectText(BIRDS[m.card])}`, { label: 'Cancel', on: () => this.setMode({ ...NO_MODE }) });
    const s = v.seats[this.me];
    const cost = welcomeCost(BIRDS[m.card], boardOf(s), v.mods, v.disc[this.me], HABS[m.hab]);
    return payEl(cost, m.pay, s.food, m.card, (pay) => this.setMode({ ...m, pay }), () => this.send({ t: 'w', c: m.card, h: m.hab, pay: m.pay }), () => this.setMode({ ...NO_MODE }));
  }

  private confirmBar(text: string, have: number, need: number, go: () => void, reset?: () => void): HTMLElement {
    const ok = btn(`Confirm (${have}/${need})`, go, true);
    ok.disabled = have !== need;
    ok.dataset.go = 'confirm';
    return h('div', { class: 'prompt' }, h('b', { text }), h('div', { class: 'btns' }, ok, reset ? btn('Clear', reset) : null, btn('Cancel', () => this.setMode({ ...NO_MODE }))));
  }

  private actionsEl(v: PubView): HTMLElement {
    const z = this.sizes(v);
    const hand = this.env.model.priv?.hand ?? [];
    const playable = hand.filter((c) => legalHabs(v, v.seats[this.me], c).length > 0).length;
    const info: Record<string, { sub: string; off: boolean; why: string }> = {
      forage: { sub: `take ${z.forage}`, off: z.forage === 0, why: 'The pantry is empty.' },
      welcome: { sub: playable ? `${playable} can come` : 'none affordable', off: playable === 0, why: 'No bird in your hand fits your food and free slots.' },
      nest: { sub: z.nest ? `lay ${z.nest} eggs` : 'no room', off: z.nest === 0, why: 'None of your birds has room for another egg.' },
      study: { sub: `take ${z.study}`, off: z.study === 0, why: 'The deck and the display are empty.' },
    };
    const row = h('div', { class: 'actions' });
    ACTIONS.forEach((a, i) => {
      const off = info[a.k].off && this.env.hints;
      const b = h('button', { class: `act${off ? ' off' : ''}`, attrs: { 'data-act': a.k, 'aria-keyshortcuts': String(i + 1), 'aria-disabled': off ? 'true' : 'false' }, on: { click: () => (off ? this.say(`${a.name}: ${info[a.k].why}`) : this.start(a.k)) } },
        ACTION_ICON[a.k](), h('span', {}, a.name, h('i', { class: 'keyhint', text: String(i + 1), attrs: { 'aria-hidden': 'true' } })), h('small', { text: info[a.k].sub }));
      row.append(b);
    });
    return row;
  }

  private say(text: string): void {
    this.env.cue('nope');
    this.reason = text;
    this.update();
  }

  private tray(v: PubView): HTMLElement {
    const tray = h('div', { class: 'tray', attrs: { 'aria-label': 'Your hand' } });
    const hand = this.env.model.priv?.hand ?? [];
    if (hand.length === 0) tray.append(h('span', { class: 'empty', text: 'Your hand is empty. Study to draw cards.' }));
    const can = v.phase === 'turn' && this.env.hints;
    const sel = this.mode.k === 'welcome' ? this.mode.card : -1;
    const s = v.seats[this.me];
    for (const c of hand) {
      const el = handCard(c);
      const legal = legalHabs(v, s, c);
      if (can) {
        el.classList.add(legal.length ? 'ok' : 'no');
        if (!legal.length) el.append(h('span', { class: 'why ui-dim', text: this.why(v, c) }));
      }
      if (c === sel) el.classList.add('sel');
      previewable(el, c, BIRDS[c].habs[0], this.env.cards);
      el.addEventListener('click', () => this.pickCard(v, c));
      tray.append(el);
    }
    return tray;
  }

  private why(v: PubView, c: number): string {
    const s = v.seats[this.me];
    const def = BIRDS[c];
    const open = def.habs.filter((hab: Hab) => s.board[HABS.indexOf(hab)].length < 4);
    if (open.length === 0) return 'its row is full';
    const hab = open[0];
    const cost = welcomeCost(def, boardOf(s), v.mods, v.disc[this.me], hab);
    const need = FOODS.reduce((n, f, i) => n + Math.max(0, (cost[f] ?? 0) - s.food[i]), 0);
    return need > 0 ? `needs ${need} more food` : 'needs more food';
  }

  // Plays a batch of notes out one step at a time, so a chain can be followed.
  enqueue(notes: Note[], v: PubView): void {
    for (const n of notes) this.queue.push({ n, v });
    if (!this.playing) void this.drain();
  }

  private async drain(): Promise<void> {
    this.playing = true;
    while (this.queue.length) {
      const item = this.queue.shift();
      if (!item) break;
      const { line, float } = describeNote(item.n, item.v);
      if (line) this.lines.push(line);
      if (item.n[0] === 'g' && item.v.phase !== 'over') this.showRecap(item.n, item.v);
      if (item.n[0] === 't') this.flash(Number(item.n[1]), Number(item.n[2]), Number(item.n[3]));
      if (float) this.floatOn(float.seat, float.row, float.slot, float.text);
      const cue = { t: 'chain', w: 'land', e: 'egg', f: 'food' }[String(item.n[0])];
      if (cue) this.env.cue(cue);
      this.refreshLog();
      if (this.motion && !document.hidden) await new Promise((r) => setTimeout(r, stepMs(item.n)));
    }
    this.playing = false;
  }

  private refreshLog(): void {
    const v = this.v;
    if (!v) return;
    this.buildSide(v);
    this.refreshRecent();
  }

  private refreshRecent(): void {
    const box = recentEl(this.lines, this.me, (seat) => {
      this.viewSeat = seat;
      this.update();
    });
    this.recentBox.replaceChildren(...(box ? [box] : []));
  }

  private showRecap(n: Note, v: PubView): void {
    this.hideRecap();
    this.recapBox = recapEl(n, v, () => this.hideRecap());
    this.el.append(this.recapBox);
    this.recapTimer = window.setTimeout(() => this.hideRecap(), 12000);
  }

  private hideRecap(): void {
    clearTimeout(this.recapTimer);
    this.recapBox?.remove();
    this.recapBox = null;
  }

  private tileAt(seat: number, row: number, slot: number): HTMLElement | null {
    return this.boardWrap.querySelector<HTMLElement>(`.tile[data-seat="${seat}"][data-row="${row}"][data-slot="${slot}"]`);
  }

  private flash(seat: number, row: number, slot: number): void {
    const el = this.tileAt(seat, row, slot) ?? this.oppsBox.querySelector<HTMLElement>(`.opp[data-opp="${seat}"]`);
    if (!el) return;
    el.classList.remove('fx');
    void el.offsetWidth;
    el.classList.add('fx');
  }

  private floatOn(seat: number, row: number, slot: number, text: string): void {
    const el = this.tileAt(seat, row, slot);
    if (!el) return;
    el.append(h('span', { class: 'float', text }));
  }

  setActive(on: boolean): void {
    if (!on) this.hideRecap();
    toggle(this.el, 'on', on);
  }
}
