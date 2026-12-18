import type { Board } from '../board.ts';
import { BRUSH_WIDTHS, CHOOSE_MS, COLORS, HINT_COST, MAX_HINTS, REVEAL_MS } from '../consts.ts';
import type { Session } from '../session.ts';
import { WORDS } from '../words.ts';
import { CanvasView } from './canvasview.ts';
import { avatar, h, ICONS, setText, svg, syncList, toggle } from './dom.ts';
import type { Actions, View } from './types.ts';

const difficulty = (w: string): string => (WORDS.easy.includes(w) ? 'easy' : WORDS.hard.includes(w) ? 'hard' : 'medium');

export interface Brush { color: number; width: number }

export class PlayScreen {
  readonly el = h('section', { class: 'play' });
  readonly canvas: CanvasView;
  readonly brush: Brush = { color: 0, width: 1 };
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
  private readonly overReveal = h('div', { class: 'over reveal' });
  private readonly watch = h('div', { class: 'watch', text: 'Watching - you join next turn' });
  private readonly toolbar = h('div', { class: 'ui-panel toolbar' });
  private readonly swatches = h('div', { class: 'swatches' });
  private readonly brushes = h('div', { class: 'brushes' });
  private readonly inkFill = h('i');
  private readonly inkBar = h('div', { class: 'bar' }, this.inkFill);
  private readonly inkLabel = h('span', { text: 'Ink' });
  private readonly inkPct = h('span');
  private readonly undoBtn: HTMLButtonElement;
  private readonly clearBtn: HTMLButtonElement;
  private readonly feed = h('div', { class: 'feed' });
  private readonly input = h('input', { attrs: { type: 'text', maxlength: '100', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Guess or chat' } });
  private readonly hintBtn = h('button', { class: 'ui-btn ui-btn--sm hintbtn' });
  private fed = 0;
  private overKey = '';
  private swatchEls: HTMLButtonElement[] = [];
  private brushEls: HTMLButtonElement[] = [];

  constructor(private readonly a: Actions, board: Board, session: () => Session) {
    this.canvas = new CanvasView(board, {
      canDraw: () => session().canDraw(),
      color: () => this.brush.color,
      width: () => this.brush.width,
      send: (c) => session().draw(c) && board.inkLeft > 0,
      refused: () => {
        a.click();
        this.flashInk();
      },
    });
    this.undoBtn = h('button', { class: 'ui-btn ui-btn--icon', title: 'Undo (Ctrl+Z), refunds half the ink', attrs: { 'aria-label': 'Undo' }, on: { click: () => a.undo() } }, svg(ICONS.undo));
    this.clearBtn = h('button', { class: 'ui-btn ui-btn--icon', title: 'Clear the sheet (the ink stays spent)', attrs: { 'aria-label': 'Clear' }, on: { click: () => a.clear() } }, svg(ICONS.trash));
    COLORS.forEach((c, i) => {
      const b = h('button', { class: 'sw', title: `Colour ${i + 1}`, attrs: { 'aria-label': `Colour ${i + 1}` }, style: { background: c }, on: { click: () => this.pickColor(i) } });
      this.swatchEls.push(b);
      this.swatches.append(b);
    });
    BRUSH_WIDTHS.forEach((w, i) => {
      const dot = h('i', { style: { width: `${6 + i * 5}px`, height: `${6 + i * 5}px` } });
      const b = h('button', { class: 'br', title: `Brush ${i + 1}`, attrs: { 'aria-label': `Brush size ${i + 1}` }, on: { click: () => this.pickWidth(i) } }, dot);
      this.brushEls.push(b);
      this.brushes.append(b);
    });
    this.toolbar.append(this.swatches, this.brushes, this.undoBtn, this.clearBtn,
      h('div', { class: 'ink' }, h('div', { class: 'lab' }, this.inkLabel, this.inkPct), this.inkBar));
    this.canvas.paper.append(this.overChoose, this.overReveal, this.watch);
    this.buildChat();
    const gear = h('button', { class: 'ui-btn ui-btn--icon', title: 'Settings', attrs: { 'aria-label': 'Settings' }, on: { click: () => a.settings() } }, svg(ICONS.gear));
    const top = h('div', { class: 'ui-panel top' }, this.round, h('div', { class: 'wordbox' }, this.wordLabel, this.word), this.timer, gear);
    const scores = h('div', { class: 'ui-panel panel scores' }, h('h2', { class: 'ui-label', text: 'Scores' }), this.scoreList);
    const stage = h('div', { class: 'stage' }, this.canvas.root, this.toolbar);
    const chat = h('div', { class: 'ui-panel panel chat' }, h('h2', { class: 'ui-label', text: 'Guesses' }), this.feed, this.hintBtn, h('div', { class: 'compose' }, this.input,
      h('button', { class: 'ui-btn ui-btn--icon', title: 'Send', attrs: { 'aria-label': 'Send' }, on: { click: () => this.submit() } }, svg(ICONS.send))));
    top.style.gridArea = 'top';
    this.el.append(top, scores, stage, chat);
    this.pickColor(0, false);
    this.pickWidth(1, false);
  }

  private buildChat(): void {
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') this.submit();
    });
    this.hintBtn.addEventListener('click', () => this.a.hint());
  }

  private submit(): void {
    const t = this.input.value.trim();
    if (!t) return;
    if (this.a.guess(t)) this.input.value = '';
  }

  focusInput(): void {
    this.input.focus();
  }

  pickColor(i: number, notify = true): void {
    this.brush.color = i;
    this.swatchEls.forEach((b, k) => toggle(b, 'on', k === i));
    if (notify) this.onBrush();
  }

  pickWidth(i: number, notify = true): void {
    this.brush.width = i;
    this.brushEls.forEach((b, k) => toggle(b, 'on', k === i));
    if (notify) this.onBrush();
  }

  private flashInk(): void {
    this.inkBar.classList.add('low');
  }

  update(v: View): void {
    const s = v.s;
    const st = s.state;
    if (!st || st.phase === 'lobby' || st.phase === 'results') return;
    const drawing = s.isDrawer && st.phase === 'draw';
    this.canvas.setDrawing(drawing);
    this.header(s);
    this.scores(s);
    this.overlays(s);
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
    const total = phase === 'choose' ? CHOOSE_MS : phase === 'reveal' ? REVEAL_MS : st.settings.drawSec * 1000;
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

  private overlays(s: Session): void {
    const st = s.state;
    if (!st) return;
    const choosing = st.phase === 'choose';
    const key = `${st.turn}|${st.phase}|${s.choices.join(',')}|${st.players.map((p) => p.gain).join(',')}|${s.isDrawer}`;
    toggle(this.overChoose, 'on', choosing);
    toggle(this.overReveal, 'on', st.phase === 'reveal');
    toggle(this.watch, 'on', st.phase === 'draw' && !!s.me?.watching);
    if (key === this.overKey) return;
    this.overKey = key;
    if (choosing) {
      if (s.isDrawer) {
        this.overChoose.replaceChildren(h('h3', { text: 'Pick a word to draw' }),
          h('div', { class: 'choices' }, ...s.choices.map((w, i) => h('button', { class: 'ui-choice choice', on: { click: () => this.a.pick(i) } }, h('small', { text: difficulty(w) }), w))),
          h('div', { class: 'ui-muted', text: 'Ink is limited, so keep it simple.' }));
      } else {
        this.overChoose.replaceChildren(avatar(st.drawer, s.nameOf(st.drawer), 48), h('h3', { text: `${s.nameOf(st.drawer)} is choosing a word` }));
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

  private tools(s: Session, drawing: boolean): void {
    const st = s.state;
    if (!st) return;
    const frac = s.board.inkFraction;
    this.inkFill.style.width = `${Math.round(frac * 100)}%`;
    toggle(this.inkBar, 'low', frac < 0.2);
    setText(this.inkPct, `${Math.round(frac * 100)}%`);
    setText(this.inkLabel, drawing ? (s.board.inkLeft <= 0 ? 'Out of ink' : `Ink +${Math.round(140 * frac)} bonus`) : 'Ink left');
    const showTools = drawing;
    for (const el of [this.swatches, this.brushes, this.undoBtn, this.clearBtn]) el.style.display = showTools ? '' : 'none';
    this.toolbar.style.display = st.phase === 'draw' || st.phase === 'reveal' ? '' : 'none';
    this.undoBtn.disabled = s.board.strokes.length === 0;
    this.clearBtn.disabled = s.board.strokes.length === 0;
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
    const fresh = s.chatSeq - this.fed;
    if (fresh <= 0) return;
    const lines = s.chat.slice(Math.max(0, s.chat.length - fresh));
    this.fed = s.chatSeq;
    const stick = this.feed.scrollHeight - this.feed.scrollTop - this.feed.clientHeight < 40;
    for (const l of lines) {
      const who = s.nameOf(l.from);
      const mine = l.from === s.selfId;
      const row = h('div', { class: l.kind === 'say' ? '' : l.kind });
      if (l.kind === 'ok') row.textContent = mine ? `You got it. +${l.text}` : `${who} guessed the word`;
      else if (l.kind === 'say' || l.kind === 'secret') row.append(h('b', { text: `${who} ` }), l.text);
      else row.textContent = l.text;
      this.feed.append(row);
    }
    while (this.feed.children.length > 120) this.feed.firstElementChild?.remove();
    if (stick) this.feed.scrollTop = this.feed.scrollHeight;
  }
}
