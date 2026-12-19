import type { Note } from '../rules/state.ts';
import type { PubView } from '../view.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { describeNote, stepMs, type Line } from './log.ts';
import { recapDue, recapEl } from './recent.ts';

export interface StepHost {
  screen: HTMLElement;
  board: HTMLElement;
  opponents: HTMLElement;
  cue(name: string): void;
  refresh(): void;
}

const RECAP_MS = 12000;

// Plays a batch of notes out one step at a time, so a chain can be followed.
export class StepPlayer {
  lines: Line[] = [];
  motion = true;
  private queue: Array<{ n: Note; v: PubView }> = [];
  private playing = false;
  private recapBox: HTMLElement | null = null;
  private recapTimer = 0;

  constructor(private readonly host: StepHost) {}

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
      if (line) this.lines.push({ ...line, ver: item.v.v });
      if (recapDue(item.n, item.v)) this.showRecap(item.n, item.v);
      if (item.n[0] === 't') this.flash(Number(item.n[1]), Number(item.n[2]), Number(item.n[3]));
      if (float) this.floatOn(float.seat, float.row, float.slot, float.text);
      const cue = { t: 'chain', w: 'land', e: 'egg', f: 'food' }[String(item.n[0])];
      if (cue) this.host.cue(cue);
      this.host.refresh();
      if (this.motion && !document.hidden) await new Promise((r) => setTimeout(r, stepMs(item.n)));
    }
    this.playing = false;
  }

  private showRecap(n: Note, v: PubView): void {
    this.hideRecap();
    this.recapBox = recapEl(n, v, () => this.hideRecap());
    this.host.screen.append(this.recapBox);
    this.recapTimer = window.setTimeout(() => this.hideRecap(), RECAP_MS);
  }

  reset(): void {
    this.lines = [];
    this.queue = [];
    this.hideRecap();
  }

  // Lines from moves that were undone are gone from the table, so they go from the feed too.
  dropAfter(ver: number): void {
    if (this.lines.some((l) => (l.ver ?? 0) > ver)) this.lines = this.lines.filter((l) => (l.ver ?? 0) <= ver);
  }

  hideRecap(): void {
    clearTimeout(this.recapTimer);
    this.recapBox?.remove();
    this.recapBox = null;
  }

  private tileAt(seat: number, row: number, slot: number): HTMLElement | null {
    return this.host.board.querySelector<HTMLElement>(`.tile[data-seat="${seat}"][data-row="${row}"][data-slot="${slot}"]`);
  }

  private flash(seat: number, row: number, slot: number): void {
    const el = this.tileAt(seat, row, slot) ?? this.host.opponents.querySelector<HTMLElement>(`.opp[data-opp="${seat}"]`);
    if (!el) return;
    el.classList.remove('fx');
    void el.offsetWidth;
    el.classList.add('fx');
  }

  private floatOn(seat: number, row: number, slot: number, text: string): void {
    this.tileAt(seat, row, slot)?.append(h('span', { class: 'float', text }));
  }
}
