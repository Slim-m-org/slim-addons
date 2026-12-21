import type { Board } from '../board.ts';
import { CHOOSE_MS, HINT_COST, MAX_HINTS, REVEAL_MS } from '../consts.ts';
import type { Session } from '../session.ts';
import type { PublicState } from '../wire.ts';
import { drawMsFor } from '../pick.ts';
import { levelOf } from '../words.ts';
import { CanvasView } from './canvasview.ts';
import { avatar, paintSeat, ICONS } from './dom.ts';
import { thumbOf, type Shot } from './gallery.ts';
import { h, setText, svg, syncList, toggle } from '../../../../../web-shared/src/dom.ts';
import { newBrush, Toolbar, type Brush } from './toolbar.ts';
import type { Actions, View } from './types.ts';

// A host that sends no total runs the base time, so the label says so.
const difficulty = (w: string, st: PublicState): string => {
  const custom = st.settings.custom.includes(w);
  const ms = st.total === undefined ? st.settings.drawSec * 1000 : drawMsFor(st.settings.drawSec, w, st.settings.custom);
  return `${custom ? 'your word' : levelOf(w) ?? 'your word'}, ${Math.round(ms / 1000)}s`;
};

export type { Brush };

export class PlayScreen {
  readonly el = h('section', { class: 'play' });
  readonly canvas: CanvasView;
  readonly brush: Brush = newBrush();
  readonly toolbar: Toolbar;
  onBrush: () => void = () => undefined;
  private readonly round = h('div', { class: 'round' });
  private readonly wordLabel = h('div', { class: 'hint' });
  private readonly word = h('div', { class: 'word' });
  private readonly timerNum = h('span');
  private readonly timer = h('div', { class: 'timer' }, h('div', { class: 'ring' }), this.timerNum);
  private readonly scoreList = h('div');
  private readonly scoreRows = new Map<string, HTMLElement>();
  private readonly gains = new Map<string, number>();
  private readonly overChoose = h('div', { class: 'over' });
  private trimKey = '';
  private readonly overReveal = h('div', { class: 'over reveal' });
  private readonly watch = h('div', { class: 'watch', text: 'Watching - you join next turn' });
  private readonly feed = h('div', { class: 'feed' });
  private readonly input = h('input', { attrs: { type: 'text', maxlength: '100', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Guess or chat' } });
  private readonly hintBtn = h('button', { class: 'ui-btn ui-btn--sm hintbtn' });
  private fed = 0;
  private pinned = true;
  private feedH = 0;
  private overKey = '';

  constructor(private readonly a: Actions, board: Board, session: () => Session) {
    this.canvas = new CanvasView(board, {
      canDraw: () => session().canDraw(),
      tool: () => this.brush.tool,
      color: () => this.brush.color,
      width: () => this.brush.width,
      solid: () => this.brush.solid,
      send: (c) => session().draw(c),
      erase: (ids) => session().erase(ids),
      rub: (g, r, p) => session().rub(g, r, p),
      refused: (at) => {
        a.click();
        this.canvas.flash(at, 'Out of ink');
        this.toolbar.refresh(board);
      },
    });
    this.toolbar = new Toolbar(this.brush, { undo: () => a.undo(), redo: () => a.redo(), clear: () => a.clear(), changed: () => this.onBrush() });
    this.canvas.paper.append(this.overChoose, this.watch);
    this.buildChat();
    const gear = h('button', { class: 'ui-btn ui-btn--icon', title: 'Settings', attrs: { 'aria-label': 'Settings' }, on: { click: () => a.settings() } }, svg(ICONS.gear));
    const top = h('div', { class: 'ui-panel top' }, this.round, h('div', { class: 'wordbox' }, this.wordLabel, this.word), this.timer, gear);
    const scores = h('div', { class: 'ui-panel panel scores' }, h('h2', { class: 'ui-label', text: 'Scores' }), this.scoreList);
    const stage = h('div', { class: 'stage' }, this.canvas.root, this.toolbar.el);
    const chat = h('div', { class: 'ui-panel panel chat' }, h('h2', { class: 'ui-label', text: 'Guesses' }), this.feed, this.overReveal, this.hintBtn, h('div', { class: 'compose' }, this.input,
      h('button', { class: 'ui-btn ui-btn--icon', title: 'Send', attrs: { 'aria-label': 'Send' }, on: { click: () => this.submit() } }, svg(ICONS.send))));
    top.style.gridArea = 'top';
    this.el.append(top, scores, stage, chat);
  }

  private buildChat(): void {
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') this.submit();
    });
    this.hintBtn.addEventListener('click', () => this.a.hint());
    const unpin = (): void => {
      this.pinned = false;
    };
    this.feed.addEventListener('wheel', (e) => e.deltaY < 0 && unpin(), { passive: true });
    this.feed.addEventListener('keydown', (e) => ['ArrowUp', 'PageUp', 'Home'].includes(e.key) && unpin());
    let touchY = 0;
    this.feed.addEventListener('touchstart', (e) => { touchY = e.touches[0]?.clientY ?? 0; }, { passive: true });
    this.feed.addEventListener('touchmove', (e) => (e.touches[0]?.clientY ?? 0) > touchY && unpin(), { passive: true });
    this.feed.addEventListener('scroll', () => {
      if (this.feed.clientHeight > 0) this.pinned = this.feed.scrollHeight - this.feed.scrollTop - this.feed.clientHeight < 2;
    });
  }

  private submit(): void {
    const t = this.input.value.trim();
    if (!t) return;
    if (this.a.guess(t)) this.input.value = '';
  }

  // Every turn starts on the plain pen; colour and size are saved choices and stay.
  resetTool(): void {
    Object.assign(this.brush, { tool: 'pen', solid: false });
    this.toolbar.refresh();
  }

  focusInput(): void {
    this.input.focus();
  }

  update(v: View): void {
    const s = v.s;
    const st = s.state;
    if (!st || st.phase === 'lobby' || st.phase === 'results') return;
    const drawing = s.isDrawer && st.phase === 'draw';
    this.canvas.setDrawing(drawing);
    this.header(s);
    this.scores(s);
    this.overlays(s, v.gallery);
    this.tools(s, drawing);
    this.chatPane(s);
    this.canvas.update();
  }

  private header(s: Session): void {
    const st = s.state;
    if (!st) return;
    setText(this.round, '');
    this.round.replaceChildren(`Round`, h('b', { text: `${Math.min(st.round, st.settings.rounds)} of ${st.settings.rounds}` }));
    const me = s.selfId;
    const phase = st.phase;
    this.word.className = 'word';
    if (phase === 'draw') {
      if (st.drawer === me) {
        setText(this.wordLabel, 'Draw this');
        this.word.classList.add('mine');
        setText(this.word, s.myWord || '...');
      } else {
        const n = st.pattern.replace(/ /g, '').length;
        const solved = s.me?.guessed && s.myWord;
        setText(this.wordLabel, solved ? 'You got' : st.pattern ? `${n} letters` : 'Guess the word');
        if (solved) this.word.classList.add('mine');
        this.word.replaceChildren(...(solved ? [document.createTextNode(s.myWord)] : this.patternNodes(st.pattern, s)));
      }
    } else if (phase === 'choose') {
      setText(this.wordLabel, '');
      setText(this.word, st.drawer === me ? 'Pick a word' : `${s.nameOf(st.drawer)} is choosing`);
      this.word.style.letterSpacing = '0.04em';
    } else {
      setText(this.wordLabel, 'The word was');
      setText(this.word, st.pattern);
    }
    if (phase !== 'choose') this.word.style.letterSpacing = '';
    const total = phase === 'choose' ? CHOOSE_MS : phase === 'reveal' ? REVEAL_MS : st.total ?? st.settings.drawSec * 1000;
    const left = s.left();
    setText(this.timerNum, String(Math.ceil(left / 1000)));
    this.timer.style.setProperty('--p', `${Math.max(0, Math.min(100, (left / total) * 100))}%`);
    toggle(this.timer, 'low', phase === 'draw' && left <= 10000);
  }

  private patternNodes(pattern: string, s: Session): Node[] {
    return [...pattern].map((ch, i) => {
      const hint = s.myHints.get(i);
      return hint ? h('i', { text: hint }) : document.createTextNode(ch === '_' ? '_' : ch);
    });
  }

  private scores(s: Session): void {
    const st = s.state;
    if (!st) return;
    const sorted = st.players.filter((p) => p.here || p.score > 0).sort((a, b) => b.score - a.score);
    this.scoreList.classList.toggle('many', sorted.length > 4);
    syncList(this.scoreList, this.scoreRows, sorted.map((p) => p.id), (id) => {
      const p = sorted.find((x) => x.id === id);
      const row = h('div', { class: 'sc' }, avatar(id, p?.name ?? '?', 32),
        h('div', { class: 'meta' }, h('div', { class: 'nm' }), h('div', { class: 'pts' })), h('div', { class: 'mark' }));
      row.addEventListener('click', () => {
        for (const o of this.scoreList.querySelectorAll('.peek')) if (o !== row) o.classList.remove('peek');
        row.classList.toggle('peek');
      });
      return row;
    });
    for (const p of sorted) {
      const row = this.scoreRows.get(p.id);
      if (!row) continue;
      paintSeat(row, p.id);
      const isDrawer = p.id === st.drawer && (st.phase === 'draw' || st.phase === 'choose');
      toggle(row, 'drawing', isDrawer);
      toggle(row, 'guessed', p.guessed && st.phase === 'draw');
      toggle(row, 'gone', !p.here);
      const label = p.id === s.selfId ? `${p.name} (you)` : p.name;
      setText(row.querySelector('.nm') as HTMLElement, label);
      row.title = label;
      setText(row.querySelector('.pts') as HTMLElement, p.here ? `${p.score} pts` : `${p.score} pts - left`);
      const mark = row.querySelector('.mark') as HTMLElement;
      const want = isDrawer ? 'd' : p.guessed && st.phase === 'draw' ? 'g' : '';
      if (mark.dataset.k !== want) {
        mark.dataset.k = want;
        mark.replaceChildren(...(want === 'd' ? [svg(ICONS.pencil)] : want === 'g' ? [svg(ICONS.check)] : []));
      }
      const before = this.gains.get(p.id) ?? 0;
      if (p.gain > 0 && p.gain !== before) {
        const g = h('span', { class: 'gain', text: `+${p.gain}` });
        row.append(g);
        setTimeout(() => g.remove(), 1700);
      }
      this.gains.set(p.id, p.gain);
    }
  }

  private overlays(s: Session, gallery: readonly Shot[]): void {
    const st = s.state;
    if (!st) return;
    const choosing = st.phase === 'choose';
    const key = `${st.turn}|${st.phase}|${s.choices.join(',')}|${st.players.map((p) => p.gain).join(',')}|${s.isDrawer}|${gallery.length}|${st.queue.join(',')}`;
    toggle(this.overChoose, 'on', choosing);
    toggle(this.overReveal, 'on', st.phase === 'reveal');
    toggle(this.watch, 'on', st.phase === 'draw' && !!s.me?.watching);
    if (key === this.overKey) return;
    this.overKey = key;
    if (choosing) {
      if (s.isDrawer) {
        this.overChoose.replaceChildren(h('h3', { text: 'Pick a word to draw' }),
          h('div', { class: 'choices' }, ...s.choices.map((w, i) => h('button', { class: 'ui-choice choice', on: { click: () => this.a.pick(i) } }, h('small', { text: difficulty(w, st) }), w))),
          h('div', { class: 'ui-muted', text: s.board.limit === Infinity ? 'Draw it any way you like.' : 'Erasing and undo give your ink back.' }));
      } else {
        this.overChoose.replaceChildren(avatar(st.drawer, s.nameOf(st.drawer), 48), h('h3', { text: `${s.nameOf(st.drawer)} is choosing a word` }), ...this.whileWaiting(s, gallery));
      }
    }
    if (st.phase === 'reveal') {
      const rows = st.players.filter((p) => p.gain > 0).sort((a, b) => b.gain - a.gain);
      this.overReveal.replaceChildren(h('div', { class: 'rcard' }, h('div', { class: 'ui-muted', text: 'The word was' }), h('div', { class: 'bigword', text: st.pattern }),
        rows.length
          ? h('div', { class: 'gains' }, ...rows.map((p) => h('div', {}, h('span', { text: p.id === st.drawer ? `${p.name} (drew it)` : p.name }), h('small', { class: 'why', text: p.why }), h('b', { text: `+${p.gain}` }))))
          : h('div', { class: 'ui-muted', text: 'Nobody got it this time.' })));
    }
  }

  // Something to look at while the drawer picks: who draws after them, and the last drawing with its word.
  private whileWaiting(s: Session, gallery: readonly Shot[]): HTMLElement[] {
    const st = s.state;
    if (!st) return [];
    const out: HTMLElement[] = [];
    const next = st.queue.find((id) => id !== st.drawer && st.players.some((p) => p.id === id && p.here));
    if (next) out.push(h('div', { class: 'ui-muted', text: next === s.selfId ? 'You draw next' : `${s.nameOf(next)} draws next` }));
    const last = gallery.at(-1);
    if (last) {
      out.push(h('div', { class: 'lastshot' }, h('img', { attrs: { src: thumbOf(last), alt: `The last drawing: ${last.word}` } }),
        h('div', { class: 'ui-muted', text: `${last.by} drew ${last.word}` })));
    }
    return out;
  }

  private tools(s: Session, drawing: boolean): void {
    const st = s.state;
    if (!st) return;
    const tools = st.drawer === s.selfId && (st.phase === 'choose' || st.phase === 'draw');
    this.toolbar.el.style.display = tools ? '' : 'none';
    toggle(this.el, 'mine', tools);
    this.toolbar.refresh(s.board, drawing);
    this.canvas.refit();
  }

  // A line cut by the top edge of the feed is hidden, so every line shown is whole.
  private trimFeed(): void {
    const h0 = this.feed.clientHeight;
    const key = `${h0}|${this.feed.children.length}|${Math.round(this.feed.scrollTop)}`;
    if (key === this.trimKey) return;
    this.trimKey = key;
    for (const c of this.feed.children) (c as HTMLElement).style.visibility = (c as HTMLElement).offsetTop - this.feed.offsetTop - this.feed.scrollTop < -0.5 ? 'hidden' : '';
  }

  private chatPane(s: Session): void {
    const st = s.state;
    if (!st) return;
    const me = s.me;
    const guessing = st.phase === 'draw' && !s.isDrawer && !me?.guessed && !me?.watching;
    const ph = st.phase === 'draw'
      ? (s.isDrawer ? 'Chat with players who got it' : me?.watching ? 'Chat - you can guess next turn' : me?.guessed ? 'You got it! Chat with the others' : 'Type your guess')
      : 'Chat';
    if (this.input.placeholder !== ph) this.input.placeholder = ph;
    const showHint = guessing && st.settings.hints;
    this.hintBtn.style.display = showHint ? '' : 'none';
    if (showHint) {
      const used = s.myHints.size;
      this.hintBtn.disabled = used >= MAX_HINTS;
      this.hintBtn.replaceChildren(svg(ICONS.bulb), used >= MAX_HINTS ? 'No more hints' : `Buy a letter (-${HINT_COST} if you solve it)`);
    }
    this.feed.style.visibility = this.feed.clientHeight < 44 ? 'hidden' : '';
    this.trimFeed();
    const fresh = s.chatSeq - this.fed;
    if (fresh <= 0) {
      if (this.feed.clientHeight !== this.feedH) this.followFeed();
      return;
    }
    const lines = s.chat.slice(Math.max(0, s.chat.length - fresh));
    this.fed = s.chatSeq;
    for (const l of lines) {
      const who = s.nameOf(l.from);
      const mine = l.from === s.selfId;
      const row = h('div', { class: l.kind === 'say' ? '' : l.kind });
      if (l.kind === 'ok') row.textContent = mine ? `You got it. +${l.text}` : `${who} guessed the word`;
      else if (l.kind === 'say' || l.kind === 'secret') row.append(h('b', { text: `${who} ` }), l.text);
      else row.textContent = l.text;
      this.feed.append(row);
      if (s.isDrawer && l.kind === 'say' && this.el.classList.contains('nofeed') && st.phase === 'draw') this.canvas.note(`${who}: ${l.text}`);
    }
    while (this.feed.children.length > 120) this.feed.firstElementChild?.remove();
    this.followFeed();
  }

  // A reader at the bottom stays there through new lines, a hidden chat, and a resize; one who scrolled up keeps their place.
  private followFeed(): void {
    this.feedH = this.feed.clientHeight;
    if (this.pinned && this.feed.clientHeight > 0) this.feed.scrollTop = this.feed.scrollHeight;
  }
}
