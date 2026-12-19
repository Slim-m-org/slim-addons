import type { HitInfo } from './session.ts';
import { HIT_GAIN } from './sound/mix.ts';
import type { HitShape } from './ui/hitmarker.ts';

// A blow this big, a blast or a heavy round, adds a low thud under the tick so it lands with weight.
export const HEAVY_HIT = 50;
const HEAVY_GAIN = 0.5;

// A guess is kept this long for the host to confirm; after that it is forgotten and never shown as a hit.
const GUESS_MS = 700;

export interface HitStage {
  marker(shape: HitShape, guess: boolean, power: number): void;
  cue(name: string, gain: number, rate: number): void;
  // A damage figure where the hit landed; the page decides whether the player wants to see it.
  figure(at: number[], dmg: number, shape: HitShape): void;
  burst(at: number[], hex: number, count: number): void;
  flinch(slot: number): void;
  // Where somebody is, so a confirmation with no guess behind it still has a place to burst.
  chest(victim: number): number[] | null;
  now(): number;
}

interface Guess { at: number[]; victim: number; foe: boolean; t: number }

// The mark grows with the damage a hit did: a graze is small, a heavy blow or a kill is big.
export const markerPower = (dmg: number, kill: boolean): number => Math.min(1.6, Math.max(kill ? 1.35 : 0.8, 0.75 + dmg / 80));

// The sound rises a little as the target runs low. It is kept to a few percent so it never reads as a health bar.
export const cueRate = (left: number | undefined): number => (left === undefined ? 1 : 1 + 0.06 * Math.min(1, Math.max(0, 1 - left / 100)));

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
    this.stage.marker('body', true, 1);
  }

  confirmed(head: boolean, kill: boolean, info: HitInfo): void {
    const s = this.stage;
    const shape: HitShape = kill ? 'kill' : info.foe ? 'foe' : info.armored ? 'armor' : head ? 'head' : 'body';
    s.marker(shape, false, markerPower(info.dmg ?? 25, kill));
    const cue = shape === 'body' ? 'hit' : shape;
    s.cue(cue, HIT_GAIN[cue], info.foe || kill ? 1 : cueRate(info.left));
    if (!kill && !info.foe && (info.dmg ?? 0) >= HEAVY_HIT) s.cue('thwack', HEAVY_GAIN, 1);
    const near = this.guess && s.now() - this.guess.t < GUESS_MS && this.guess.foe === info.foe && (info.foe || this.guess.victim === info.victim) ? this.guess : null;
    this.guess = null;
    const at = near?.at ?? (info.foe || info.post ? null : s.chest(info.victim));
    const [hex, count] = SHAPE_BURST[shape];
    if (at) {
      s.burst(at, hex, count);
      if (info.dmg !== undefined) s.figure(at, info.dmg, shape);
    }
    if (!info.foe && !info.post) s.flinch(info.victim);
  }
}
