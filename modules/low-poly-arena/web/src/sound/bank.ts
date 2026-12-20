import type { Surface } from '../surfaces.ts';
import { STATION_SOUNDS } from '../survival/sounds.ts';
import { FIGHT_SOUNDS } from './fightbank.ts';
import { Sheet, type Rnd, type Wave } from './synth.ts';

type Maker = (rate: number, rnd: Rnd) => Wave;
interface Entry { make: Maker; takes: number }

const vary = (r: Rnd, v: number, by = 0.1): number => v * (1 + (r() - 0.5) * 2 * by);

interface GunSound { crack: number; body: [number, number, number]; thump: [number, number, number]; tail: [number, number, number]; drive: number; peak: number; action: boolean; more?: (s: Sheet, r: Rnd) => void }

const gun = (secs: number, o: GunSound): Maker => (rate, r) => {
  const s = new Sheet(rate, secs, r);
  s.noise({ gain: 2.6, fade: 0.0035, from: 6500, type: 'high', rise: 0.0002 });
  s.noise({ gain: o.crack, fade: 0.014, from: vary(r, 3400), to: 1500, q: 0.7 });
  s.noise({ gain: o.body[0], fade: o.body[2], from: vary(r, o.body[1]), to: o.body[1] * 0.3, q: 0.8, at: 0.001 });
  s.tone({ gain: o.thump[0], fade: o.thump[2], from: vary(r, o.thump[1], 0.05), to: o.thump[1] * 0.3, bend: 0.03 });
  s.noise({ gain: o.tail[0], fade: o.tail[2], from: o.tail[1], to: o.tail[1] * 0.35, type: 'low', at: 0.012, rise: 0.02 });
  if (o.action) s.struck(0.045, 0.22, [vary(r, 2300), 3650, 5100], 0.012, 1.4);
  o.more?.(s, r);
  return s.finish(o.peak, o.drive);
};

// The spread of a blast: pellets tearing the air in front of the muzzle, and the room taking it back.
const scatter = (s: Sheet, r: Rnd): void => {
  s.noise({ gain: 1.4, fade: 0.09, from: vary(r, 3000), to: 900, q: 0.5, at: 0.004 });
  s.grains(0.03, 0.4, 16, (at, k) => s.noise({ at, gain: 0.4 * (1 - k) * r(), fade: 0.006 + r() * 0.01, from: 1400 + r() * 2600, q: 1.2 }));
};

// A heavy round leaves a short metallic ring behind it.
const ring = (s: Sheet, r: Rnd): void => void s.struck(0.03, 0.4, [vary(r, 640, 0.05), 1290, 2110], 0.28, 0.6);

// A string let go, a bolt through the air and almost nothing else.
const crossbow: Maker = (rate, r) => new Sheet(rate, 0.5, r)
  .tone({ gain: 1.1, fade: 0.07, from: vary(r, 210, 0.06), to: 95, bend: 0.03 })
  .struck(0, 0.5, [vary(r, 430, 0.05), 790, 1160], 0.12, 0.8)
  .noise({ gain: 0.5, fade: 0.14, rise: 0.02, at: 0.01, from: vary(r, 3200), to: 1400, q: 1.2 })
  .finish(0.85, 1.7);

const step = (kind: Surface): Maker => (rate, r) => {
  const s = new Sheet(rate, kind === 'water' ? 0.42 : 0.3, r);
  const toe = 0.05 + r() * 0.025;
  const thud = (at: number, g: number, f: number, fade = 0.028): void => void s.tone({ at, gain: g, fade, from: vary(r, f), to: f * 0.5, bend: 0.015 });
  const scuff = (at: number, g: number, f: number, fade: number): void => void s.noise({ at, gain: g, fade, from: vary(r, f, 0.2), q: 0.7, rise: 0.003 });
  if (kind === 'stone') {
    thud(0, 0.9, 150);
    scuff(0, 0.55, 1900, 0.012);
    scuff(toe, 0.5, 2900, 0.022);
    s.grains(0.01, 0.12, 5, (at) => s.noise({ at, gain: 0.16 * r(), fade: 0.002, from: 4500 }));
  } else if (kind === 'metal') {
    thud(0, 0.7, 170);
    s.struck(0, 0.34, [vary(r, 318, 0.06), 742, 1190, 1876], 0.07, 1.2);
    s.struck(toe, 0.2, [vary(r, 402, 0.06), 905, 1520], 0.05, 1.4);
  } else if (kind === 'wood') {
    thud(0, 1, 128, 0.04);
    s.struck(0, 0.4, [vary(r, 205, 0.08), 338, 561], 0.035, 1);
    scuff(toe, 0.3, 1500, 0.018);
  } else if (kind === 'water') {
    thud(0, 0.5, 120);
    s.noise({ gain: 0.6, fade: 0.06, from: 1500, to: 3200, q: 0.6, rise: 0.012 });
    s.grains(0.02, 0.26, 12, (at, k) => s.tone({ at, gain: 0.22 * (1 - k), fade: 0.012, from: 420 + r() * 500, to: 1100 + r() * 900, bend: 0.02, rise: 0.003 }));
  } else {
    thud(0, kind === 'earth' ? 0.95 : 0.6, 105, 0.03);
    const n = kind === 'earth' ? 14 : 26;
    const pitch = kind === 'earth' ? 1700 : 3900;
    s.grains(0, 0.15, n, (at, k) => s.noise({ at, gain: 0.34 * (1 - k * 0.7) * (0.4 + r()), fade: 0.0035 + r() * 0.004, from: vary(r, pitch, 0.4), q: 0.9 }));
    s.noise({ gain: 0.2, fade: 0.045, from: pitch * 0.8, q: 0.5, rise: 0.015 });
  }
  return s.finish(0.8);
};

const impact = (kind: 'stone' | 'metal' | 'wood' | 'earth' | 'body'): Maker => (rate, r) => {
  const s = new Sheet(rate, 0.45, r);
  s.noise({ gain: 1, fade: 0.005, from: vary(r, kind === 'earth' || kind === 'body' ? 900 : 4200), q: 0.7 });
  if (kind === 'stone') {
    s.noise({ gain: 0.6, fade: 0.03, from: 1700, to: 700 });
    s.grains(0.03, 0.3, 9, (at, k) => s.noise({ at, gain: 0.25 * (1 - k), fade: 0.003, from: 3000 + r() * 3500, q: 2 }));
  } else if (kind === 'metal') s.struck(0, 0.7, [vary(r, 1380, 0.2), 2240, 3610, 5120], 0.11, 0.8);
  else if (kind === 'wood') s.struck(0, 0.9, [vary(r, 420, 0.15), 730, 1180], 0.026, 1.2);
  else s.tone({ gain: 0.9, fade: 0.035, from: kind === 'body' ? 210 : 130, to: 60, bend: 0.02 }).noise({ gain: 0.6, fade: 0.03, from: 500, to: 250 });
  return s.finish(0.8, 1.4);
};

// A sweep of cloth and air as the body moves.
const rustle = (secs: number, pitch: number, thud: number): Maker => (rate, r) => {
  const s = new Sheet(rate, secs, r);
  s.noise({ gain: 0.5, fade: secs * 0.2, rise: secs * 0.12, from: vary(r, pitch), to: pitch * 0.5, q: 0.6 });
  s.grains(0, secs * 0.5, 7, (at) => s.noise({ at, gain: 0.16, fade: 0.006, from: 2600 + r() * 1800 }));
  if (thud > 0) s.tone({ gain: thud, fade: 0.05, from: 118, to: 48, bend: 0.03 }).noise({ gain: thud * 0.5, fade: 0.03, from: 420, to: 180, type: 'low' });
  return s.finish(0.8);
};

const clack = (notes: number[], opts: { slide?: number; second?: number; weight?: number } = {}): Maker => (rate, r) => {
  const { slide = 0, second = 0, weight = 0 } = opts;
  const s = new Sheet(rate, 0.16 + slide + second, r);
  if (slide > 0) s.noise({ gain: 0.2, fade: slide * 0.7, rise: slide * 0.3, from: 2600, to: 3600, q: 1.1 });
  s.struck(slide, 0.6, notes.map((n) => vary(r, n, 0.03)), 0.016, 1.5);
  if (weight > 0) s.tone({ at: slide, gain: weight, fade: 0.022, from: 190, to: 90 });
  if (second > 0) s.struck(slide + second, 0.5, notes.map((n) => n * 0.84), 0.014, 1.6);
  return s.finish(0.75, 1.3);
};

const bells = (notes: Array<[number, number]>, secs: number, fade: number): Maker => (rate, r) => {
  const s = new Sheet(rate, secs, r);
  for (const [at, f] of notes) {
    s.tone({ at, gain: 0.5, fade, from: f, rise: 0.003 }).tone({ at, gain: 0.18, fade: fade * 0.5, from: f * 2.003, rise: 0.002 }).tone({ at, gain: 0.07, fade: fade * 0.25, from: f * 4.01 });
  }
  return s.finish(0.7);
};

// Brass-like chords with a drum under them, for the end of a round.
const fanfare = (chords: number[][], gap: number): Maker => (rate, r) => {
  const s = new Sheet(rate, chords.length * gap + 1.9, r);
  chords.forEach((notes, i) => {
    const at = i * gap;
    const long = i === chords.length - 1;
    s.tone({ at, gain: 0.8, fade: 0.14, from: 95, to: 42, bend: 0.05 }).noise({ at, gain: 0.25, fade: 0.04, from: 800, to: 300 });
    for (const f of notes) for (const [mul, g] of [[1, 0.3], [1.004, 0.22], [2, 0.12], [3, 0.05]]) s.tone({ at, gain: g, fade: long ? 0.62 : 0.16, from: f * mul, rise: 0.018, shape: mul === 1 ? 'tri' : 'sine' });
  });
  return s.finish(0.75, 1.2);
};

const chirp = (rate: number, r: Rnd): Wave => {
  const s = new Sheet(rate, 1, r);
  const base = 2300 + r() * 2100;
  const n = 2 + Math.floor(r() * 5);
  const gap = 0.07 + r() * 0.1;
  const up = r() < 0.5 ? 1.35 : 0.72;
  for (let i = 0; i < n; i++) s.tone({ at: i * gap * (1 + r() * 0.2), gain: 0.5 + r() * 0.4, fade: 0.022 + r() * 0.02, from: base * (1 + (r() - 0.5) * 0.2), to: base * up, bend: 0.03, rise: 0.008 });
  return s.finish(0.6);
};

const windLoop: Maker = (rate, r) => {
  const s = new Sheet(rate, 11, r);
  s.noise({ gain: 0.5, fade: 1e6, from: 260, type: 'low', q: 0.6 }).noise({ gain: 0.09, fade: 1e6, from: 2600, q: 0.4 });
  for (let i = 0; i < s.d.length; i++) {
    const t = (i / rate / 10) * Math.PI * 2;
    s.d[i] *= 0.6 + 0.25 * Math.sin(t) + 0.2 * Math.sin(t * 3 + 1.2);
  }
  return s.loop(0.6, 1);
};

const creekLoop: Maker = (rate, r) => {
  const s = new Sheet(rate, 6, r);
  s.noise({ gain: 0.1, fade: 1e6, from: 1300, q: 0.4 }).noise({ gain: 0.06, fade: 1e6, from: 420, q: 0.7 });
  s.grains(0, 5.95, 520, (at) => s.tone({ at, gain: 0.05 + r() * 0.09, fade: 0.01 + r() * 0.018, from: 380 + r() * 700, to: 800 + r() * 1300, bend: 0.03, rise: 0.004 }));
  return s.loop(0.6, 0.8);
};

// The plant room of the arena: a low hum, its overtones, and a fan somewhere.
const humLoop: Maker = (rate, r) => {
  const s = new Sheet(rate, 9, r);
  for (const [f, g] of [[50, 0.4], [100, 0.28], [150, 0.07], [200, 0.06]]) s.tone({ gain: g, fade: 1e6, from: f });
  s.noise({ gain: 0.2, fade: 1e6, from: 480, type: 'low', q: 0.5 }).noise({ gain: 0.025, fade: 1e6, from: 2200, q: 0.5 });
  return s.loop(0.6, 1);
};

// A blast: a hit of air, a crack, the low body of it and then the walls giving it back.
const boom: Maker = (rate, r) => {
  const s = new Sheet(rate, 3.2, r);
  s.noise({ gain: 3, fade: 0.012, from: 7000, type: 'high', rise: 0.0002 });
  s.noise({ gain: 2.4, fade: 0.05, from: vary(r, 2600), to: 500, q: 0.6 });
  s.tone({ gain: 3, fade: 0.28, from: vary(r, 78, 0.06), to: 26, bend: 0.2 });
  s.noise({ gain: 1.6, fade: 0.5, from: 240, to: 90, type: 'low', rise: 0.01 });
  s.noise({ gain: 0.7, fade: 0.9, from: 900, to: 220, q: 0.5, at: 0.08, rise: 0.05 });
  s.grains(0.25, 2.2, 38, (at, k) => s.noise({ at, gain: 0.3 * (1 - k * 0.8) * r(), fade: 0.004 + r() * 0.01, from: 1200 + r() * 3800, q: 1.3 }));
  return s.finish(0.98, 2.4);
};

// The pin leaving and the lever springing: two small steel sounds.
const pin: Maker = (rate, r) => new Sheet(rate, 0.3, r).struck(0, 0.7, [vary(r, 2400, 0.04), 3700, 5200], 0.04, 1.4).struck(0.07, 0.5, [vary(r, 1500, 0.05), 2300], 0.03, 1.3).finish(0.7, 1.3);

// An arm going through the air with something in it.
const toss: Maker = (rate, r) => new Sheet(rate, 0.45, r).noise({ gain: 1, fade: 0.1, rise: 0.07, from: vary(r, 700), to: 2200, q: 0.8 }).noise({ gain: 0.5, fade: 0.05, rise: 0.05, at: 0.05, from: 3400, q: 1.2 }).finish(0.6);

const bounce: Maker = (rate, r) => new Sheet(rate, 0.35, r).struck(0, 0.7, [vary(r, 760, 0.12), 1330, 2150], 0.045, 1.2).tone({ gain: 0.7, fade: 0.04, from: vary(r, 170, 0.1), to: 80, bend: 0.02 }).finish(0.7, 1.3);

// A pulley wheel on a taut cable: a steady whine over the roll of the wheel, which repeats without a seam.
const zipLoop: Maker = (rate, r) => {
  const s = new Sheet(rate, 3, r);
  s.noise({ gain: 0.5, fade: 1e6, from: 2300, q: 2.6 }).noise({ gain: 0.35, fade: 1e6, from: 520, q: 0.7 });
  s.tone({ gain: 0.18, fade: 1e6, from: 610 }).tone({ gain: 0.08, fade: 1e6, from: 1230 });
  for (let i = 0; i < s.d.length; i++) {
    const t = i / rate;
    s.d[i] *= 0.72 + 0.28 * Math.sin(t * Math.PI * 2 * 22) * Math.sin(t * Math.PI * 2 * 1.667);
  }
  return s.loop(0.7, 0.4);
};

// A gust that rises and falls in the desert, with grit on top and a hollow tone where it passes a pipe.
const gustLoop: Maker = (rate, r) => {
  const s = new Sheet(rate, 13, r);
  s.noise({ gain: 0.5, fade: 1e6, from: 340, type: 'low', q: 0.7 }).noise({ gain: 0.12, fade: 1e6, from: 3100, q: 0.5 }).tone({ gain: 0.05, fade: 1e6, from: 118 });
  for (let i = 0; i < s.d.length; i++) {
    const t = (i / rate / 13) * Math.PI * 2;
    s.d[i] *= 0.5 + 0.3 * Math.sin(t * 2 + 0.6) + 0.22 * Math.sin(t * 5 + 2.1);
  }
  return s.loop(0.6, 1);
};

// Sheet metal groaning as it warms and shifts: a slow bent tone with rattling overtones.
const creak: Maker = (rate, r) => {
  const s = new Sheet(rate, 1.9, r);
  const base = 90 + r() * 90;
  const to = base * (r() < 0.5 ? 0.78 : 1.3);
  for (const [m, g] of [[1, 0.5], [2.03, 0.3], [3.1, 0.2], [4.9, 0.1]] as const) s.tone({ gain: g, fade: 0.55, from: base * m, to: to * m, bend: 0.5, rise: 0.18, shape: 'tri' });
  s.noise({ gain: 0.22, fade: 0.5, from: 700 + r() * 500, to: 300, q: 2.5, rise: 0.12 });
  s.grains(0.1, 1.2, 14, (at) => s.tone({ at, gain: 0.05 + r() * 0.06, fade: 0.012, from: 1500 + r() * 2200, rise: 0.002 }));
  return s.finish(0.7, 1.4);
};

const ENTRIES: Record<string, Entry> = {
  boom: { takes: 2, make: boom },
  pin: { takes: 2, make: pin },
  toss: { takes: 2, make: toss },
  bounce: { takes: 3, make: bounce },
  zipOn: { takes: 2, make: clack([1100, 1900, 3100], { slide: 0.05, second: 0.09, weight: 0.8 }) },
  zipOff: { takes: 2, make: clack([900, 1500, 2600], { slide: 0.02, weight: 0.6 }) },
  zipLoop: { takes: 1, make: zipLoop },
  zipPass: { takes: 3, make: (rate, r) => new Sheet(rate, 0.5, r).noise({ gain: 0.8, fade: 0.14, rise: 0.08, from: vary(r, 2100), to: 1500, q: 2.4 }).tone({ gain: 0.2, fade: 0.14, from: vary(r, 640, 0.06), rise: 0.06 }).finish(0.5) },
  shot0: { takes: 4, make: gun(0.42, { crack: 1.5, body: [1.7, 1150, 0.04], thump: [1.5, 175, 0.055], tail: [0.5, 1900, 0.075], drive: 1.7, peak: 0.85, action: true }) },
  shot1: { takes: 3, make: gun(1.3, { crack: 2.4, body: [3.4, 700, 0.11], thump: [4.6, 88, 0.24], tail: [2.2, 850, 0.4], drive: 2.8, peak: 1, action: false, more: scatter }) },
  shot2: { takes: 3, make: gun(1.6, { crack: 2.6, body: [2.4, 950, 0.09], thump: [2.5, 112, 0.16], tail: [1.2, 1500, 0.34], drive: 2.2, peak: 0.98, action: false }) },
  shot3: { takes: 3, make: gun(0.5, { crack: 1.9, body: [1.9, 1500, 0.035], thump: [1.3, 210, 0.045], tail: [0.5, 2300, 0.07], drive: 1.8, peak: 0.85, action: true }) },
  shot4: { takes: 4, make: gun(0.32, { crack: 1.2, body: [1.3, 1800, 0.026], thump: [0.9, 240, 0.03], tail: [0.35, 2600, 0.05], drive: 1.6, peak: 0.8, action: false }) },
  shot5: { takes: 3, make: gun(1.1, { crack: 2.2, body: [2.2, 1000, 0.07], thump: [2.1, 130, 0.12], tail: [0.9, 1700, 0.24], drive: 2.1, peak: 0.95, action: false }) },
  shot6: { takes: 3, make: gun(0.7, { crack: 1.7, body: [2.4, 700, 0.07], thump: [2.6, 98, 0.1], tail: [1, 1200, 0.15], drive: 2, peak: 0.95, action: false }) },
  shot7: { takes: 3, make: (rate, r) => new Sheet(rate, 0.34, r).noise({ gain: 0.9, fade: 0.1, rise: 0.045, from: vary(r, 2600), to: 6200, q: 1.4 }).struck(0.05, 0.3, [vary(r, 3100, 0.1), 4700], 0.04, 0.5).finish(0.7) },
  shot8: { takes: 3, make: gun(0.26, { crack: 1, body: [1, 2300, 0.02], thump: [0.7, 300, 0.022], tail: [0.2, 3000, 0.04], drive: 1.5, peak: 0.7, action: false }) },
  shot11: { takes: 4, make: gun(0.34, { crack: 1.7, body: [1.5, 1450, 0.03], thump: [1.2, 205, 0.04], tail: [0.5, 2200, 0.07], drive: 1.7, peak: 0.82, action: false }) },
  shot12: { takes: 3, make: gun(1.5, { crack: 2.8, body: [3, 600, 0.12], thump: [4, 82, 0.26], tail: [1.9, 780, 0.46], drive: 2.6, peak: 1, action: false, more: ring }) },
  shot13: { takes: 3, make: crossbow },
  shot14: { takes: 4, make: gun(0.2, { crack: 1.1, body: [1.2, 1300, 0.02], thump: [0.8, 175, 0.026], tail: [0.25, 2000, 0.04], drive: 1.7, peak: 0.85, action: false }) },
  shot15: { takes: 3, make: gun(0.9, { crack: 2, body: [2.6, 800, 0.08], thump: [2.8, 105, 0.12], tail: [1.1, 1300, 0.16], drive: 2.2, peak: 0.95, action: false }) },
  shot16: { takes: 3, make: gun(1.4, { crack: 2.6, body: [2, 1900, 0.07], thump: [3, 92, 0.2], tail: [1.6, 2600, 0.36], drive: 2.3, peak: 1, action: false, more: ring }) },
  shot17: { takes: 4, make: gun(0.26, { crack: 1.5, body: [1.2, 2200, 0.026], thump: [1.2, 190, 0.034], tail: [0.4, 3000, 0.05], drive: 1.7, peak: 0.84, action: false }) },
  radar: { takes: 1, make: (rate, r) => new Sheet(rate, 1.3, r).tone({ gain: 0.7, fade: 0.5, from: 1320, rise: 0.01 }).tone({ at: 0.32, gain: 0.5, fade: 0.5, from: 1760, rise: 0.01 }).tone({ at: 0.64, gain: 0.35, fade: 0.55, from: 2200, rise: 0.01 }).finish(0.7) },
  crate: { takes: 1, make: (rate, r) => new Sheet(rate, 0.8, r).tone({ gain: 1, fade: 0.14, from: 110, to: 38, bend: 0.08 }).noise({ gain: 0.8, fade: 0.1, from: 700, to: 200, type: 'low' }).struck(0.01, 0.3, [vary(r, 420, 0.1), 700], 0.05, 1).finish(0.85, 1.4) },
  servo: { takes: 1, make: (rate, r) => new Sheet(rate, 0.7, r).tone({ gain: 0.6, fade: 0.25, from: 260, to: 620, bend: 0.2, shape: 'tri' }).tone({ at: 0.22, gain: 0.5, fade: 0.3, from: 620, to: 340, bend: 0.2, shape: 'tri' }).struck(0.4, 0.4, [1800, 2900], 0.03, 1.2).finish(0.7) },
  magOut: { takes: 2, make: clack([1750, 2900, 4300], { slide: 0.07 }) },
  magIn: { takes: 2, make: clack([1250, 2250, 3700], { slide: 0.05, weight: 0.8 }) },
  rack: { takes: 2, make: clack([1600, 2750, 4100], { slide: 0.06, second: 0.11, weight: 0.4 }) },
  shell: { takes: 3, make: clack([2100, 3300], { slide: 0.04, weight: 0.3 }) },
  pump: { takes: 2, make: clack([980, 1750, 2900], { slide: 0.06, second: 0.16, weight: 0.8 }) },
  bolt: { takes: 2, make: clack([1500, 2600, 4400], { slide: 0.08, second: 0.2, weight: 0.5 }) },
  dry: { takes: 1, make: clack([2600, 3900]) },
  swap: { takes: 2, make: rustle(0.26, 1300, 0.2) },
  brass: { takes: 3, make: (rate, r) => new Sheet(rate, 0.35, r).struck(0, 0.6, [vary(r, 4100, 0.12), 6250, 7900], 0.035, 0.3).struck(0.11 + r() * 0.04, 0.25, [vary(r, 4300, 0.12), 6400], 0.03, 0.2).finish(0.6) },
  whiz: { takes: 3, make: (rate, r) => new Sheet(rate, 0.24, r).noise({ gain: 1, fade: 0.04, rise: 0.035, from: vary(r, 4200), to: 1100, q: 3.5 }).noise({ gain: 0.5, fade: 0.004, at: 0.03, from: 5000, type: 'high' }).finish(0.8) },
  jump: { takes: 2, make: rustle(0.2, 900, 0) },
  land: { takes: 3, make: rustle(0.3, 700, 1) },
  climb: { takes: 2, make: rustle(0.42, 1200, 0.35) },
  slide: { takes: 2, make: (rate, r) => new Sheet(rate, 0.95, r).noise({ gain: 0.8, fade: 0.24, rise: 0.04, hold: 0.2, from: 1500, to: 600, q: 0.6 }).noise({ gain: 0.5, fade: 0.2, rise: 0.03, hold: 0.2, from: 320, type: 'low' }).finish(0.7) },
  hurt: { takes: 3, make: (rate, r) => new Sheet(rate, 0.32, r).tone({ gain: 1, fade: 0.05, from: 190, to: 62, bend: 0.03 }).noise({ gain: 0.9, fade: 0.028, from: vary(r, 900), to: 350 }).finish(0.85, 1.5) },
  death: { takes: 1, make: (rate, r) => new Sheet(rate, 1.5, r).tone({ gain: 1, fade: 0.35, from: 150, to: 34, bend: 0.25 }).noise({ gain: 0.7, fade: 0.2, from: 900, to: 140, type: 'low' }).finish(0.85, 1.4) },
  heart: { takes: 1, make: (rate, r) => new Sheet(rate, 0.5, r).tone({ gain: 1, fade: 0.06, from: 68, to: 42, rise: 0.012 }).tone({ at: 0.19, gain: 0.7, fade: 0.06, from: 60, to: 40, rise: 0.012 }).finish(0.9) },
  health: { takes: 1, make: bells([[0, 587.3], [0.07, 880], [0.14, 1174.7]], 0.8, 0.14) },
  ammo: { takes: 1, make: (rate, r) => new Sheet(rate, 0.4, r).struck(0, 0.6, [1500, 2500], 0.02, 1.4).struck(0.09, 0.6, [1150, 2100, 3300], 0.02, 1.5).tone({ at: 0.09, gain: 0.5, fade: 0.03, from: 180 }).finish(0.7) },
  spawn: { takes: 1, make: bells([[0, 392], [0.06, 587.3]], 0.9, 0.2) },
  tick: { takes: 1, make: bells([[0, 1046.5]], 0.25, 0.04) },
  click: { takes: 1, make: (rate, r) => new Sheet(rate, 0.09, r).struck(0, 0.5, [880, 1760], 0.014, 0.6).finish(0.5) },
  streak: { takes: 1, make: bells([[0, 659.3], [0.08, 987.8], [0.16, 1318.5]], 1, 0.18) },
  win: { takes: 1, make: fanfare([[261.6, 392], [349.2, 523.3], [392, 587.3, 784], [523.3, 659.3, 784, 1046.5]], 0.21) },
  lose: { takes: 1, make: fanfare([[311.1, 392], [293.7, 349.2], [196, 233.1, 293.7]], 0.3) },
  bird: { takes: 9, make: chirp },
  wind: { takes: 1, make: windLoop },
  creek: { takes: 1, make: creekLoop },
  hum: { takes: 1, make: humLoop },
  gust: { takes: 1, make: gustLoop },
  creak: { takes: 4, make: creak },
};
for (const k of ['stone', 'metal', 'wood', 'earth', 'grass', 'water'] as const) ENTRIES[`step-${k}`] = { takes: 5, make: step(k) };
for (const k of ['stone', 'metal', 'wood', 'earth', 'body'] as const) ENTRIES[`impact-${k}`] = { takes: 3, make: impact(k) };
Object.assign(ENTRIES, STATION_SOUNDS, FIGHT_SOUNDS);

export const SOUNDS = Object.keys(ENTRIES);
export const takesOf = (name: string): number => ENTRIES[name].takes;
export const render = (name: string, rate: number, rnd: Rnd): Wave => ENTRIES[name].make(rate, rnd);
