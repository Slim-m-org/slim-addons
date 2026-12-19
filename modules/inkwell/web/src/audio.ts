import type { Note } from '../../../../web-shared/src/sound.ts';

export const CUES: Record<string, Note[]> = {
  click: [{ f: 880, at: 0, len: 0.05, wave: 'triangle', vol: 0.5 }],
  pick: [{ f: 523, at: 0, len: 0.08 }, { f: 784, at: 0.07, len: 0.12 }],
  ding: [{ f: 988, at: 0, len: 0.12 }, { f: 1319, at: 0.09, len: 0.22 }],
  mine: [{ f: 523, at: 0, len: 0.12 }, { f: 659, at: 0.09, len: 0.12 }, { f: 784, at: 0.18, len: 0.12 }, { f: 1047, at: 0.27, len: 0.4 }],
  tick: [{ f: 1200, at: 0, len: 0.04, wave: 'square', vol: 0.25 }],
  hint: [{ f: 1568, at: 0, len: 0.08, wave: 'sine' }, { f: 2093, at: 0.07, len: 0.18, wave: 'sine' }],
  'phase-choose': [{ f: 392, at: 0, len: 0.15, wave: 'triangle' }, { f: 587, at: 0.12, len: 0.25, wave: 'triangle' }],
  'phase-draw': [{ f: 330, at: 0, len: 0.07, wave: 'triangle', vol: 0.6 }, { f: 494, at: 0.08, len: 0.15, wave: 'triangle', vol: 0.6 }],
  'phase-reveal': [{ f: 220, at: 0, len: 0.4, wave: 'sine', vol: 0.9 }, { f: 330, at: 0.05, len: 0.4, wave: 'sine', vol: 0.5 }],
  'phase-results': [{ f: 523, at: 0, len: 0.15 }, { f: 659, at: 0.14, len: 0.15 }, { f: 784, at: 0.28, len: 0.15 }, { f: 1047, at: 0.42, len: 0.15 }, { f: 784, at: 0.56, len: 0.1 }, { f: 1047, at: 0.66, len: 0.6 }],
  'phase-lobby': [],
  nope: [{ f: 196, at: 0, len: 0.12, wave: 'sawtooth', vol: 0.3 }],
};
