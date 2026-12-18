import { Sheet, type Rnd, type Wave } from './synth.ts';

type Maker = (rate: number, rnd: Rnd) => Wave;
interface Entry { make: Maker; takes: number }

const vary = (r: Rnd, v: number, by = 0.1): number => v * (1 + (r() - 0.5) * 2 * by);

// Each confirmation is its own shape: a dry tick, a bright ping, a heavy thump with a bell, a steel clank and an icy crunch.
const hit: Maker = (rate, r) => new Sheet(rate, 0.16, r)
  .noise({ gain: 1.6, fade: 0.006, from: 5200, type: 'high', rise: 0.0003 })
  .tone({ gain: 1.4, fade: 0.04, from: vary(r, 250, 0.05), to: 110, bend: 0.02 })
  .struck(0, 0.5, [vary(r, 1500, 0.05), 2250], 0.02, 0.6)
  .finish(0.9, 1.8);

const head: Maker = (rate, r) => new Sheet(rate, 0.5, r)
  .noise({ gain: 1.2, fade: 0.005, from: 6200, type: 'high', rise: 0.0003 })
  .struck(0, 1, [vary(r, 2637, 0.01), 3951, 5300], 0.16, 0.4)
  .tone({ gain: 0.9, fade: 0.03, from: 320, to: 140, bend: 0.015 })
  .finish(0.92, 1.4);

const kill: Maker = (rate, r) => new Sheet(rate, 0.75, r)
  .tone({ gain: 1.8, fade: 0.1, from: vary(r, 150, 0.04), to: 46, bend: 0.05 })
  .noise({ gain: 1.2, fade: 0.012, from: 4800, type: 'high', rise: 0.0003 })
  .struck(0.02, 0.8, [880, 1320, 1760], 0.28, 0.5)
  .struck(0.1, 0.6, [1320, 1980, 2640], 0.3, 0.4)
  .finish(0.95, 1.5);

const armor: Maker = (rate, r) => new Sheet(rate, 0.4, r)
  .struck(0, 1, [vary(r, 1180, 0.03), 1930, 3100, 4400], 0.075, 1.2)
  .tone({ gain: 1, fade: 0.04, from: 190, to: 95, bend: 0.02 })
  .finish(0.9, 1.5);

const foe: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.3, r);
  s.tone({ gain: 1.3, fade: 0.06, from: vary(r, 135, 0.05), to: 66, bend: 0.03 });
  s.noise({ gain: 0.9, fade: 0.05, from: 1000, to: 380, q: 0.8 });
  s.grains(0, 0.12, 12, (at) => s.struck(at, 0.3, [3000 + r() * 3000, 6200], 0.012, 1));
  return s.finish(0.9, 1.5);
};

// An arm swung through the air, and the flat smack of it landing.
const swing: Maker = (rate, r) => new Sheet(rate, 0.34, r)
  .noise({ gain: 1, fade: 0.09, rise: 0.06, from: vary(r, 600), to: 2400, q: 0.9 })
  .noise({ gain: 0.5, fade: 0.05, rise: 0.04, at: 0.04, from: 3600, q: 1.1 })
  .finish(0.75);

const thwack: Maker = (rate, r) => new Sheet(rate, 0.28, r)
  .noise({ gain: 1.4, fade: 0.012, from: 3200, to: 900, rise: 0.0004 })
  .tone({ gain: 1.8, fade: 0.07, from: vary(r, 170, 0.06), to: 58, bend: 0.03 })
  .struck(0, 0.4, [vary(r, 820, 0.1), 1500], 0.03, 1)
  .finish(0.92, 1.8);

export const FIGHT_SOUNDS: Record<string, Entry> = {
  hit: { takes: 2, make: hit },
  head: { takes: 2, make: head },
  kill: { takes: 1, make: kill },
  armor: { takes: 2, make: armor },
  foe: { takes: 3, make: foe },
  swing: { takes: 3, make: swing },
  thwack: { takes: 3, make: thwack },
};
