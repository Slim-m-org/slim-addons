import type { HitInfo } from './session.ts';
import { HIT_GAIN } from './sound/mix.ts';
import type { HitShape } from './ui/hitmarker.ts';

// A guess is kept this long for the host to confirm; after that it is forgotten and never shown as a hit.
const GUESS_MS = 700;

export interface HitStage {
  marker(shape: HitShape, guess: boolean): void;
  cue(name: string, gain: number): void;
  burst(at: number[], hex: number, count: number): void;
  flinch(slot: number): void;
  // Where somebody is, so a confirmation with no guess behind it still has a place to burst.
  chest(victim: number): number[] | null;
  now(): number;
}

interface Guess { at: number[]; victim: number; foe: boolean; t: number }

const SHAPE_BURST: Record<HitShape, [number, number]> = {
  body: [0xff5a4d, 6], head: [0xffb02e, 10], armor: [0x8fd8ff, 10], foe: [0xe6f6ff, 8], kill: [0xff3b30, 18],
};

// What a hit looks and sounds like on the shooter's page.
// The page's own ray draws a thin marker the moment the shot leaves; only the host's word draws the full one.
export class HitFeel {
  private guess: Guess | null = null;

  constructor(private readonly stage: HitStage) {}

  // The shot's ray met somebody on this page's own screen; the host has not said so yet.
  predicted(at: number[], victim: number, foe: boolean): void {
    this.guess = { at, victim, foe, t: this.stage.now() };
    this.stage.marker('body', true);
  }

  confirmed(head: boolean, kill: boolean, info: HitInfo): void {
    const s = this.stage;
    const shape: HitShape = kill ? 'kill' : info.foe ? 'foe' : info.armored ? 'armor' : head ? 'head' : 'body';
    s.marker(shape, false);
    const cue = shape === 'body' ? 'hit' : shape;
    s.cue(cue, HIT_GAIN[cue]);
    const near = this.guess && s.now() - this.guess.t < GUESS_MS && this.guess.foe === info.foe && (info.foe || this.guess.victim === info.victim) ? this.guess : null;
    this.guess = null;
    const at = near?.at ?? (info.foe || info.post ? null : s.chest(info.victim));
    const [hex, count] = SHAPE_BURST[shape];
    if (at) s.burst(at, hex, count);
    if (!info.foe && !info.post) s.flinch(info.victim);
  }
}
