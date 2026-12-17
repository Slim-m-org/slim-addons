import { Sheet, type Rnd, type Wave } from '../sound/synth.ts';

type Maker = (rate: number, rnd: Rnd) => Wave;
export interface SoundEntry { make: Maker; takes: number }

const vary = (r: Rnd, v: number, by = 0.1): number => v * (1 + (r() - 0.5) * 2 * by);

const rip: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.5, r);
  s.noise({ gain: 1, fade: 0.05, from: vary(r, 1400, 0.2), to: 500, q: 0.8 });
  s.struck(0, 0.8, [vary(r, 180, 0.1), 310, 520], 0.05, 1.1);
  s.grains(0.02, 0.2, 7, (at, k) => s.noise({ at, gain: 0.3 * (1 - k), fade: 0.006, from: 2200 + r() * 1800, q: 1.5 }));
  return s.finish(0.8, 1.2);
};

const set: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.4, r);
  s.tone({ gain: 1, fade: 0.05, from: vary(r, 140), to: 80, bend: 0.02 });
  s.struck(0, 0.5, [vary(r, 240, 0.08), 420], 0.04, 1.2);
  s.noise({ at: 0.09, gain: 0.5, fade: 0.01, from: 2600, q: 1.4 });
  return s.finish(0.8);
};

const growl: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.9, r);
  s.tone({ gain: 1, fade: 0.5, from: vary(r, 70, 0.15), to: 46, bend: 0.4, rise: 0.08, shape: 'tri' });
  s.noise({ gain: 0.9, fade: 0.4, from: 380, to: 150, q: 1.2, rise: 0.1 });
  s.struck(0.1, 0.2, [vary(r, 910, 0.1), 1370], 0.3, 0.9);
  return s.finish(0.8, 1.6);
};

const strike: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.5, r);
  s.noise({ gain: 1, fade: 0.14, from: 3000, to: 700, q: 0.7, rise: 0.04 });
  s.tone({ at: 0.08, gain: 1.2, fade: 0.12, from: vary(r, 95), to: 45, bend: 0.06 });
  return s.finish(0.85, 1.3);
};

const shatter: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.8, r);
  s.noise({ gain: 0.8, fade: 0.01, from: 7000, type: 'high' });
  s.grains(0, 0.45, 26, (at, k) => s.struck(at, 0.28 * (1 - k * 0.6), [3000 + r() * 4500, 5200 + r() * 3000], 0.05 + r() * 0.05, 1));
  s.tone({ gain: 0.6, fade: 0.15, from: 240, to: 90, bend: 0.1 });
  return s.finish(0.8);
};

const horn: Maker = (rate, r) => {
  const s = new Sheet(rate, 1.8, r);
  for (const f of [vary(r, 98, 0.01), 147, 196]) s.tone({ gain: 0.7, fade: 1.2, from: f, to: f * 0.98, bend: 0.8, rise: 0.25, shape: 'tri' });
  s.noise({ gain: 0.3, fade: 1, from: 500, to: 300, q: 0.6, rise: 0.3 });
  return s.finish(0.85, 1.5);
};

const buy: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.6, r);
  s.struck(0, 0.8, [1568, 2349, 3136], 0.25, 0.9);
  s.struck(0.07, 0.6, [2093, 3136], 0.3, 0.9);
  return s.finish(0.7);
};

const deny: Maker = (rate) => {
  const s = new Sheet(rate, 0.3, () => 0.5);
  s.tone({ gain: 1, fade: 0.14, from: 150, to: 110, bend: 0.1, shape: 'tri' });
  s.tone({ at: 0.1, gain: 1, fade: 0.14, from: 130, to: 90, bend: 0.1, shape: 'tri' });
  return s.finish(0.6, 1.4);
};

const down: Maker = (rate, r) => {
  const s = new Sheet(rate, 1, r);
  s.tone({ gain: 1.2, fade: 0.6, from: 110, to: 38, bend: 0.5 });
  s.noise({ gain: 0.6, fade: 0.3, from: 900, to: 200, q: 0.7 });
  return s.finish(0.85, 1.4);
};

const up: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.9, r);
  s.tone({ gain: 0.8, fade: 0.5, from: 220, to: 440, bend: 0.3, rise: 0.05 });
  s.struck(0.25, 0.5, [660, 990, 1320], 0.4, 0.9);
  return s.finish(0.7);
};

const door: Maker = (rate, r) => {
  const s = new Sheet(rate, 1, r);
  s.struck(0, 1, [vary(r, 120, 0.05), 260, 410, 880], 0.5, 0.8);
  s.noise({ at: 0.05, gain: 0.7, fade: 0.5, from: 600, to: 240, q: 0.8, rise: 0.1 });
  return s.finish(0.85, 1.3);
};

const climb: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.5, r);
  s.noise({ gain: 0.8, fade: 0.25, from: 1800, to: 900, q: 0.9, rise: 0.05 });
  s.struck(0.05, 0.4, [vary(r, 330, 0.1), 700], 0.08, 1.2);
  return s.finish(0.7);
};

export const STATION_SOUNDS: Record<string, SoundEntry> = {
  'sv-rip': { takes: 3, make: rip },
  'sv-set': { takes: 3, make: set },
  'sv-growl': { takes: 3, make: growl },
  'sv-strike': { takes: 3, make: strike },
  'sv-shatter': { takes: 3, make: shatter },
  'sv-horn': { takes: 1, make: horn },
  'sv-buy': { takes: 1, make: buy },
  'sv-deny': { takes: 1, make: deny },
  'sv-down': { takes: 1, make: down },
  'sv-up': { takes: 1, make: up },
  'sv-door': { takes: 1, make: door },
  'sv-climb': { takes: 2, make: climb },
};
