// Every level of the mix in one place, so a test can measure what the player hears at the default settings.

import { BLADE, MELEE, STAB } from '../combat.ts';
import { SPECS } from '../weapons/specs.ts';

export const DEFAULT_VOLUME = 0.7;
export const DEFAULT_AMBIENCE = 0.5;

export interface BedSpec { name: string; gain: number; stream?: boolean }

// Per map id: the loops that run under play. Far below every cue, and ducked further while there is action.
export const BEDS: BedSpec[][] = [
  [{ name: 'wind', gain: 0.035 }, { name: 'hum', gain: 0.03 }],
  [{ name: 'wind', gain: 0.06 }, { name: 'creek', gain: 0.14, stream: true }],
  [{ name: 'gust', gain: 0.05 }, { name: 'wind', gain: 0.03 }],
  [{ name: 'wind', gain: 0.08 }, { name: 'hum', gain: 0.03 }],
];

// How far the beds drop while something is going on, how fast, and how long they stay down.
export const DUCK = { depth: 0.3, attack: 0.04, hold: 0.7, release: 0.5 };

// Own weapons first, by weapon index: each lands near the same punch once rendered.
export const SHOT_GAIN: number[] = SPECS.map((s) => s.mix.gain);

// The sound a weapon's shot is made of: the quick strike is a swing of the arm.
export const shotName = (weapon: number): string => (weapon === MELEE ? 'swing' : weapon === STAB ? `shot${BLADE}` : `shot${weapon}`);

// The smack of a strike that lands.
export const THWACK_GAIN = 0.8;

export const STEP_OWN = 0.4;
export const STEP_OTHER = { gain: 1, near: 5 };

// What a hit confirmation plays: the base tick, then the part that says what was hit.
export const HIT_GAIN = { hit: 0.75, head: 0.62, kill: 0.75, armor: 0.75, foe: 0.75, hurt: 0.7 };

// The limiter only ever touches what would clip, so a quiet cue is never pushed down by a loud one.
export const LIMITER = { threshold: -2, knee: 2, ratio: 20, attack: 0.001, release: 0.09 };
