import { Sheet } from '../sound/synth.ts';
import type { SoundEntry } from './sounds.ts';

// The sounds of the 0.7 night: a Wailer's cry, a burst, a rush, steam, a thud from the roof, a card taken.
const vary = (r: () => number, v: number, by = 0.1): number => v * (1 + (r() - 0.5) * 2 * by);

const wail: SoundEntry['make'] = (rate, r) => {
  const s = new Sheet(rate, 1.6, r);
  s.tone({ gain: 0.9, fade: 1.1, from: vary(r, 420, 0.05), to: 880, bend: 0.8, rise: 0.4, shape: 'tri' });
  s.tone({ at: 0.05, gain: 0.5, fade: 1, from: 636, to: 1320, bend: 0.8, rise: 0.4 });
  s.noise({ gain: 0.35, fade: 0.9, from: 2400, to: 4200, q: 0.8, rise: 0.3 });
  return s.finish(0.8, 1.3);
};

const burst: SoundEntry['make'] = (rate, r) => {
  const s = new Sheet(rate, 0.9, r);
  s.tone({ gain: 1.3, fade: 0.25, from: vary(r, 90, 0.1), to: 36, bend: 0.2 });
  s.noise({ gain: 1, fade: 0.35, from: 1800, to: 300, q: 0.6 });
  s.grains(0.03, 0.4, 14, (at, k) => s.noise({ at, gain: 0.35 * (1 - k), fade: 0.02, from: 3000 + r() * 2000, q: 1.2 }));
  return s.finish(0.85, 1.4);
};

const rush: SoundEntry['make'] = (rate, r) => {
  const s = new Sheet(rate, 1.3, r);
  s.tone({ gain: 1, fade: 0.9, from: vary(r, 52, 0.08), to: 90, bend: 0.5, rise: 0.5, shape: 'tri' });
  s.noise({ gain: 0.8, fade: 0.8, from: 260, to: 900, q: 0.9, rise: 0.6 });
  return s.finish(0.85, 1.4);
};

const steam: SoundEntry['make'] = (rate, r) => {
  const s = new Sheet(rate, 2.4, r);
  s.noise({ gain: 1, fade: 1.6, hold: 0.7, from: 5200, to: 3000, q: 0.5, rise: 0.15, type: 'high' });
  s.struck(0, 0.8, [vary(r, 130, 0.05), 260], 0.1, 1);
  return s.finish(0.8);
};

const thud: SoundEntry['make'] = (rate, r) => {
  const s = new Sheet(rate, 0.7, r);
  s.tone({ gain: 1.2, fade: 0.2, from: vary(r, 110, 0.1), to: 42, bend: 0.15 });
  s.noise({ gain: 0.8, fade: 0.12, from: 1500, to: 400, q: 0.7 });
  return s.finish(0.85, 1.2);
};

const card: SoundEntry['make'] = (rate, r) => {
  const s = new Sheet(rate, 0.8, r);
  s.struck(0, 0.8, [880, 1320, 1760], 0.4, 0.5);
  s.struck(0.1, 0.7, [1320, 1980, 2640], 0.45, 0.5);
  return s.finish(0.7);
};

export const NIGHT_SOUNDS: Record<string, SoundEntry> = {
  'sv-wail': { takes: 1, make: wail },
  'sv-burst': { takes: 2, make: burst },
  'sv-rush': { takes: 1, make: rush },
  'sv-steam': { takes: 1, make: steam },
  'sv-thud': { takes: 2, make: thud },
  'sv-card': { takes: 1, make: card },
};
