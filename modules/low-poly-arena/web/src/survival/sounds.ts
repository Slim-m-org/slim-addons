import { Sheet, type Rnd, type Wave } from '../sound/synth.ts';
import { NIGHT_SOUNDS } from './sounds2.ts';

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

// A caster gathering a shot: a thin whistle that climbs for as long as the warning lasts.
const warn: Maker = (rate, r) => {
  const s = new Sheet(rate, 1.3, r);
  s.tone({ gain: 0.9, fade: 0.55, from: vary(r, 520, 0.05), to: 1500, bend: 0.7, rise: 0.12 });
  s.tone({ gain: 0.45, fade: 0.5, from: 780, to: 2250, bend: 0.7, rise: 0.2 });
  s.noise({ gain: 0.25, fade: 0.4, from: 3200, to: 5200, type: 'high', rise: 0.3 });
  return s.finish(0.7);
};

const zap: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.45, r);
  s.noise({ gain: 1, fade: 0.05, from: 6500, to: 900, type: 'high', q: 0.7 });
  s.struck(0, 0.7, [vary(r, 1800, 0.05), 2700, 4100], 0.1, 1.1);
  s.tone({ gain: 0.9, fade: 0.1, from: 160, to: 60, bend: 0.06 });
  return s.finish(0.85, 1.3);
};

const slam: Maker = (rate, r) => {
  const s = new Sheet(rate, 1.4, r);
  s.tone({ gain: 1.3, fade: 0.55, from: vary(r, 95, 0.05), to: 32, bend: 0.3 });
  s.noise({ gain: 1, fade: 0.3, from: 420, to: 120, type: 'low', q: 0.8 });
  s.grains(0.03, 0.5, 16, (at, k) => s.struck(at, 0.25 * (1 - k * 0.6), [900 + r() * 2200, 1700 + r() * 2000], 0.05, 1));
  return s.finish(0.9, 1.6);
};

const call: Maker = (rate, r) => {
  const s = new Sheet(rate, 2, r);
  for (const f of [vary(r, 55, 0.01), 82.5, 110]) s.tone({ gain: 0.8, fade: 1.1, from: f, to: f * 1.04, bend: 0.9, rise: 0.4, shape: 'tri' });
  s.struck(0.5, 0.35, [2093, 3136, 4186], 0.7, 0.3);
  s.noise({ gain: 0.25, fade: 0.9, from: 700, to: 1800, q: 0.6, rise: 0.5 });
  return s.finish(0.8, 1.3);
};

const boss: Maker = (rate, r) => {
  const s = new Sheet(rate, 2.8, r);
  s.tone({ gain: 1.2, fade: 1.3, from: vary(r, 52, 0.02), to: 31, bend: 1.2, rise: 0.25, shape: 'tri' });
  s.tone({ gain: 0.6, fade: 1.1, from: 104, to: 62, bend: 1, rise: 0.3, shape: 'tri' });
  s.noise({ gain: 0.8, fade: 1.2, from: 260, to: 90, q: 1, rise: 0.35 });
  s.struck(0.1, 0.5, [vary(r, 700, 0.05), 1030], 0.9, 0.4);
  return s.finish(0.9, 1.5);
};

const gift: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.9, r);
  [[880, 1320], [1175, 1760], [1568, 2349]].forEach((n, i) => s.struck(i * 0.09, 0.8, n.map((f) => f * (1 + (r() - 0.5) * 0.004)), 0.35, 0.3));
  return s.finish(0.75);
};

const drop: Maker = (rate, r) => {
  const s = new Sheet(rate, 0.5, r);
  s.struck(0, 0.8, [vary(r, 2637, 0.02), 3951, 5300], 0.14, 0.4);
  return s.finish(0.6);
};

const wind: Maker = (rate, r) => {
  const s = new Sheet(rate, 1.3, r);
  s.tone({ gain: 0.9, fade: 0.6, from: 130, to: 520, bend: 0.4, rise: 0.1 });
  s.struck(0.3, 0.6, [660, 990, 1320], 0.6, 0.3);
  s.noise({ gain: 0.3, fade: 0.4, from: 2500, to: 900, q: 0.8, rise: 0.15 });
  return s.finish(0.8);
};

const forge: Maker = (rate, r) => {
  const s = new Sheet(rate, 1.1, r);
  s.struck(0, 1, [vary(r, 220, 0.02), 441, 663, 1320], 0.6, 1.2);
  s.noise({ at: 0.01, gain: 0.7, fade: 0.08, from: 2600, to: 1200, q: 1 });
  s.struck(0.34, 0.6, [1760, 2640], 0.4, 0.5);
  return s.finish(0.85, 1.2);
};

const whiteout: Maker = (rate, r) => {
  const s = new Sheet(rate, 3, r);
  s.noise({ gain: 1, fade: 1.2, hold: 0.8, from: 500, to: 1400, q: 0.5, rise: 0.9, type: 'band' });
  s.noise({ gain: 0.5, fade: 1.2, hold: 0.6, from: 2200, to: 3200, q: 0.7, rise: 0.8 });
  return s.finish(0.8);
};

const blackout: Maker = (rate, r) => {
  const s = new Sheet(rate, 2, r);
  s.tone({ gain: 1, fade: 0.9, from: 220, to: 28, bend: 0.5 });
  s.tone({ at: 0.05, gain: 0.5, fade: 0.8, from: 110, to: 30, bend: 0.6, shape: 'tri' });
  s.noise({ gain: 0.6, fade: 0.25, from: 1800, to: 200, q: 0.7 });
  s.struck(0.02, 0.6, [vary(r, 150, 0.05), 310], 0.3, 1);
  return s.finish(0.85, 1.4);
};

export const STATION_SOUNDS: Record<string, SoundEntry> = {
  ...NIGHT_SOUNDS,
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
  'sv-warn': { takes: 2, make: warn },
  'sv-zap': { takes: 2, make: zap },
  'sv-slam': { takes: 2, make: slam },
  'sv-call': { takes: 1, make: call },
  'sv-boss': { takes: 1, make: boss },
  'sv-gift': { takes: 1, make: gift },
  'sv-drop': { takes: 2, make: drop },
  'sv-wind': { takes: 1, make: wind },
  'sv-forge': { takes: 1, make: forge },
  'sv-whiteout': { takes: 1, make: whiteout },
  'sv-blackout': { takes: 1, make: blackout },
};
