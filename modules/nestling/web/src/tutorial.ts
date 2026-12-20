import { BIRD_INDEX } from './data/index.ts';
import type { Act } from './rules/game.ts';
import type { Note } from './rules/state.ts';
import { Table } from './table.ts';
import type { Model } from './ui/types.ts';
import { privateView, type PrivView, type PubView } from './view.ts';

export interface Step {
  text: string;
  // True for the one move this step is waiting for; a step with no move has a Next button.
  expect?: (a: Act) => boolean;
  glow?: (mode: string, view: PubView) => string[];
}

const id = (name: string): number => BIRD_INDEX.get(name) ?? 0;

function forageGlow(mode: string): string[] {
  if (mode === 'none') return ['[data-act=forage]'];
  return mode === 'forage' ? ['.tok', '[data-go=confirm]'] : [];
}

const FORAGE = (a: Act): boolean => a.t === 'f';
const WELCOME = (bird: string) => (a: Act): boolean => a.t === 'w' && a.c === id(bird);

export const STEPS: Step[] = [
  { text: 'Welcome to your valley. Each row is a habitat: Canopy, Reeds, Heath and Crag. Birds you welcome sit in their row, up to four. This short lesson takes about three minutes.', glow: () => ['.brow'] },
  { text: 'Each turn you pick one action. Start with Forage: it takes food tokens from the pantry. Tap Forage, tap two tokens, then Confirm. Food pays for birds.', expect: FORAGE, glow: (m) => forageGlow(m) },
  { text: 'Your friend Wren took a turn. Now Welcome a bird. Tap the Long-tailed Tit in your hand: it costs 2 grub, and you have them. It reacts when you welcome other birds, so it will be handy. Then tap its row and Welcome it.', expect: WELCOME('long-tailed-tit'), glow: (m) => (m === 'none' ? ['[data-act=welcome]', '[data-bird=long-tailed-tit]'] : ['.brow.legal', '[data-go=welcome]']) },
  { text: 'Now the Robin. When it arrives it lays an egg on itself. The Tit reacts to the Robin landing and asks where to lay an egg: tap a bird. That is a chain. Welcome the Robin (1 seed) into the Canopy.', expect: WELCOME('robin'), glow: (m) => (m === 'none' ? ['[data-bird=robin]'] : ['.brow.legal', '[data-go=welcome]']) },
  { text: 'Eggs are points, and they fill a bird\'s nest. Now try Nest: it lays 2 eggs on any birds with room. Tap Nest, tap birds, then Confirm.', expect: (a) => a.t === 'n', glow: (m) => (m === 'none' ? ['[data-act=nest]'] : ['.tile.pick', '[data-go=confirm]']) },
  { text: 'Study gets you more cards: take them from the three on display, or blind from the deck. Your two Canopy birds earn you a bonus card. Tap Study and take what the bar asks for.', expect: (a) => a.t === 's', glow: (m) => (m === 'none' ? ['[data-act=study]'] : ['[data-disp]', '[data-deck]', '[data-go=confirm]']) },
  { text: 'That is the whole turn. At dusk each round, the round goal is scored and the season changes, shown at the top. Your private goal stays secret until the end. Birds with a dot react, so look for chains. You are ready for a real game.' },
];

// A one-person table with a bot, a fixed hand and a script that waits for each move.
export class Tutorial implements Model {
  readonly table: Table;
  step = 0;
  rejected = '';
  private clock = 0;

  constructor(private readonly onChange: () => void, private readonly onNotes: (n: Note[], v: PubView) => void) {
    this.table = new Table(() => this.clock, () => 0.37, 'tutor1');
    this.table.rounds = 3;
    this.table.join('me', 'You');
    this.table.addBot();
    this.table.start();
    const g = this.table.g;
    if (!g) return;
    this.table.act('me', { t: 'k', s: 0, i: 0 });
    g.start = 0;
    g.active = 0;
    g.pend = { seat: 0, kind: 'act', opts: [] };
    g.seats[0].hand = ['long-tailed-tit', 'robin', 'great-tit', 'wren', 'quail'].map(id);
    g.seats[0].food = { seed: 1, berry: 0, grub: 2, fish: 0 };
    g.display = ['blackbird', 'kestrel', 'puffin'].map(id);
    g.weather = g.weather.map(() => 'settled');
    this.table.drainNotes();
  }

  get view(): PubView | null {
    return this.table.view();
  }

  get priv(): PrivView | null {
    return this.table.g ? privateView(this.table.g, 0) : null;
  }

  readonly seat = 0;
  get current(): Step {
    return STEPS[Math.min(this.step, STEPS.length - 1)];
  }

  get finished(): boolean {
    return this.step >= STEPS.length - 1;
  }

  next(): void {
    if (!this.current.expect && this.step < STEPS.length - 1) this.step++;
    this.onChange();
  }

  act(a: Act): boolean {
    const mine = this.view?.pend?.seat === 0 && this.view.pend.kind === 'act';
    const want = this.current.expect;
    if (mine && (!want || !want(a))) {
      this.rejected = want ? 'Not that one yet. Follow the highlighted steps.' : 'Press Next first.';
      this.onChange();
      return false;
    }
    this.rejected = '';
    const ok = this.table.act('me', a) === null;
    if (ok && mine) this.step++;
    this.afterMove();
    return ok;
  }

  private afterMove(): void {
    const v = this.view;
    const notes = this.table.drainNotes();
    if (v && notes.length) this.onNotes(notes, v);
    this.onChange();
  }

  undo(): void {
    this.rejected = 'Undo is switched off in the lesson.';
    this.onChange();
  }

  claim(): void {
    // The lesson has only one seat.
  }

  readonly name = '';

  nudge(): void {
    // Nobody to nudge in the lesson.
  }

  cover(): void {
    // Nobody is away in the lesson.
  }

  nudgeLine(): string {
    return '';
  }

  nudgeWait(): number {
    return 0;
  }

  nudgeNote(): string {
    return '';
  }

  tick(dt: number): void {
    this.clock += dt;
    if (this.table.tick()) this.afterMove();
  }
}

