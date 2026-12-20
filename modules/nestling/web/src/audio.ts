import type { Note } from '../../../../web-shared/src/sound.ts';

export const CUES: Record<string, Note[]> = {
  click: [{ f: 880, at: 0, len: 0.05, wave: 'triangle', vol: 0.5 }],
  turn: [{ f: 523, at: 0, len: 0.1, wave: 'triangle' }, { f: 784, at: 0.1, len: 0.22, wave: 'triangle' }],
  land: [{ f: 392, at: 0, len: 0.09, wave: 'triangle' }, { f: 659, at: 0.08, len: 0.16, wave: 'triangle' }],
  chain: [{ f: 1047, at: 0, len: 0.07, wave: 'sine', vol: 0.45 }, { f: 1319, at: 0.06, len: 0.12, wave: 'sine', vol: 0.45 }],
  egg: [{ f: 1568, at: 0, len: 0.1, wave: 'sine', vol: 0.5 }],
  food: [{ f: 659, at: 0, len: 0.06, wave: 'triangle', vol: 0.4 }],
  end: [{ f: 523, at: 0, len: 0.15 }, { f: 659, at: 0.14, len: 0.15 }, { f: 784, at: 0.28, len: 0.15 }, { f: 1047, at: 0.42, len: 0.5 }],
  nudge: [{ f: 988, at: 0, len: 0.1, wave: 'square', vol: 0.35 }, { f: 988, at: 0.16, len: 0.1, wave: 'square', vol: 0.35 }, { f: 1319, at: 0.32, len: 0.22, wave: 'square', vol: 0.35 }],
  nope: [{ f: 196, at: 0, len: 0.12, wave: 'sawtooth', vol: 0.3 }],
};
