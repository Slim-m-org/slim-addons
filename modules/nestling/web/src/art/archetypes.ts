// SPDX-License-Identifier: MIT
import type { BeakKind, Shape, TailTip } from './types.ts';

export interface Arch extends ArchNumbers {
  beak: BeakKind;
  tip: TailTip;
}

export interface ArchNumbers {
  bl: number; bh: number;
  tilt: number; tiltPerch: number; flyTilt: number;
  nk: number; nka: number; nkw: number; bow: number; flyNk: number;
  hr: number; eyeR: number;
  beakLen: number; beakDepth: number;
  tl: number; tw: number; droop: number;
  lg: number; lt: number; legIn: number;
  wl: number; ww: number;
  span: number; chord: number; fingers: number; sweep: number;
}

const base: Arch = {
  beak: 'cone', tip: 'square',
  bl: 22, bh: 15, tilt: 18, tiltPerch: 38, flyTilt: 6,
  nk: 9, nka: 55, nkw: 13, bow: 0, flyNk: 1,
  hr: 11, eyeR: 0.2,
  beakLen: 9, beakDepth: 7,
  tl: 28, tw: 9, droop: 22,
  lg: 15, lt: 1.6, legIn: 0,
  wl: 26, ww: 11,
  span: 46, chord: 20, fingers: 4, sweep: 0.3,
};

const A = (o: Partial<Arch>): Arch => ({ ...base, ...o });

export const ARCHS: Record<Shape, Arch> = {
  sparrow: A({}),
  finch: A({ bl: 21, bh: 15, hr: 11.5, beak: 'cone', beakLen: 8, beakDepth: 8.5, tl: 24, tip: 'notch', droop: 18 }),
  thrush: A({ bl: 26, bh: 16, tilt: 32, tiltPerch: 42, nk: 11, hr: 11, beak: 'fine', beakLen: 11, beakDepth: 6, tl: 32, tw: 10, lg: 22, droop: 25, wl: 32, ww: 12 }),
  wren: A({ bl: 17, bh: 14, tilt: 6, tiltPerch: 14, nk: 6, hr: 10, beak: 'fine', beakLen: 11, beakDepth: 4.5, tl: 20, tw: 8, tip: 'round', droop: -55, lg: 13, wl: 19, ww: 10, span: 38 }),
  tit: A({ bl: 17, bh: 13, tilt: 14, tiltPerch: 30, nk: 5, hr: 11.5, beakLen: 6, beakDepth: 5.5, tl: 24, tw: 8, tip: 'round', lg: 12, wl: 20, ww: 10, span: 36 }),
  nuthatch: A({ bl: 21, bh: 13, tilt: 52, tiltPerch: 62, nk: 7, hr: 10.5, beak: 'dagger', beakLen: 14, beakDepth: 5.5, tl: 14, tw: 9, tip: 'square', droop: 15, lg: 12, wl: 24, ww: 10 }),
  lark: A({ bl: 25, bh: 15, tilt: 12, tiltPerch: 24, nk: 8, hr: 10.5, beak: 'cone', beakLen: 9, beakDepth: 6.5, tl: 26, tip: 'notch', lg: 16, wl: 32 }),
  corvid: A({ bl: 32, bh: 19, tilt: 16, tiltPerch: 32, nk: 12, nkw: 17, hr: 13.5, beak: 'dagger', beakLen: 20, beakDepth: 12, tl: 42, tw: 13, tip: 'round', droop: 20, lg: 24, lt: 2.2, wl: 42, ww: 16, span: 70, chord: 26, fingers: 5 }),
  raptor: A({ bl: 32, bh: 20, tilt: 40, tiltPerch: 46, nk: 7, nkw: 18, hr: 12.5, eyeR: 0.2, beak: 'hook', beakLen: 14, beakDepth: 11.5, tl: 34, tw: 15, tip: 'fan', droop: 40, lg: 24, lt: 3, wl: 46, ww: 15, span: 82, chord: 30, fingers: 6, sweep: 0.15 }),
  vulture: A({ bl: 32, bh: 21, tilt: 36, tiltPerch: 44, nk: 15, nka: 40, nkw: 11, hr: 9.5, beak: 'hook', beakLen: 14, beakDepth: 9, tl: 32, tw: 15, tip: 'square', droop: 42, lg: 24, lt: 3, wl: 46, ww: 16, span: 84, chord: 32, fingers: 6, sweep: 0.1 }),
  owl: A({ bl: 24, bh: 24, tilt: 62, tiltPerch: 66, nk: 3, nkw: 28, hr: 19, eyeR: 0.24, beak: 'hook', beakLen: 6, beakDepth: 6, tl: 16, tw: 15, tip: 'square', droop: 14, lg: 20, lt: 3, wl: 36, ww: 18, span: 66, chord: 30, fingers: 5, sweep: 0.05 }),
  duck: A({ bl: 32, bh: 15, tilt: 5, tiltPerch: 10, nk: 11, nka: 62, nkw: 12, hr: 11, beak: 'spatula', beakLen: 15, beakDepth: 6, tl: 12, tw: 11, tip: 'point', droop: 8, lg: 10, lt: 1.8, legIn: 2, wl: 36, ww: 11, span: 60, chord: 16, fingers: 4, sweep: 0.5 }),
  goose: A({ bl: 36, bh: 17, tilt: 12, tiltPerch: 16, nk: 28, nka: 72, nkw: 9, bow: 3, hr: 9.5, beak: 'goose', beakLen: 13, beakDepth: 6.5, tl: 12, tw: 12, tip: 'point', droop: 14, lg: 16, lt: 2, wl: 40, ww: 12, span: 76, chord: 20, fingers: 5, sweep: 0.4 }),
  swan: A({ bl: 38, bh: 20, tilt: 6, tiltPerch: 10, nk: 44, nka: 84, nkw: 8, bow: 12, hr: 9, eyeR: 0.17, beak: 'goose', beakLen: 14, beakDepth: 6.5, tl: 14, tw: 13, tip: 'point', droop: -6, lg: 18, lt: 2.4, wl: 44, ww: 14, span: 84, chord: 22, fingers: 5, sweep: 0.4 }),
  sandpiper: A({ bl: 22, bh: 12, tilt: 14, tiltPerch: 24, nk: 11, nka: 62, nkw: 8, hr: 8.5, beak: 'probe', beakLen: 26, beakDepth: 3.4, tl: 14, tw: 7, tip: 'point', droop: 18, lg: 32, lt: 1.3, wl: 28, ww: 8, span: 52, chord: 14, sweep: 0.55 }),
  plover: A({ bl: 21, bh: 14, tilt: 18, tiltPerch: 24, nk: 5, nkw: 12, hr: 10.5, eyeR: 0.24, beak: 'fine', beakLen: 7, beakDepth: 4.5, tl: 16, tw: 8, tip: 'square', droop: 14, lg: 24, lt: 1.4, wl: 26, ww: 9, span: 50, sweep: 0.5 }),
  heron: A({ bl: 30, bh: 14, tilt: 28, tiltPerch: 36, nk: 40, nka: 70, nkw: 6.5, bow: 9, flyNk: 0.38, hr: 8.5, beak: 'dagger', beakLen: 25, beakDepth: 7, tl: 11, tw: 8, tip: 'point', droop: 30, lg: 58, lt: 1.7, wl: 40, ww: 12, span: 86, chord: 30, fingers: 6, sweep: 0.15 }),
  crane: A({ bl: 32, bh: 15, tilt: 14, tiltPerch: 20, nk: 38, nka: 76, nkw: 6, bow: 3, flyNk: 1, hr: 8.5, beak: 'dagger', beakLen: 18, beakDepth: 5, tl: 16, tw: 12, tip: 'fan', droop: 0, lg: 56, lt: 1.7, wl: 42, ww: 13, span: 88, chord: 28, fingers: 6, sweep: 0.15 }),
  flamingo: A({ bl: 24, bh: 15, tilt: 18, tiltPerch: 24, nk: 44, nka: 74, nkw: 5.5, bow: 14, hr: 7.5, beak: 'curved', beakLen: 16, beakDepth: 6.5, tl: 10, tw: 8, tip: 'point', droop: 20, lg: 60, lt: 1.5, wl: 32, ww: 10, span: 78, chord: 22, fingers: 5 }),
  gull: A({ bl: 32, bh: 15, tilt: 14, tiltPerch: 22, nk: 9, nkw: 13, hr: 11, beak: 'gull', beakLen: 15, beakDepth: 6.5, tl: 18, tw: 11, tip: 'square', droop: 12, lg: 17, lt: 1.7, legIn: 1, wl: 42, ww: 11, span: 84, chord: 18, fingers: 5, sweep: 0.55 }),
  tern: A({ bl: 28, bh: 11, tilt: 18, tiltPerch: 24, nk: 8, nkw: 10, hr: 9.5, beak: 'dagger', beakLen: 18, beakDepth: 5.2, tl: 26, tw: 6, tip: 'fork', droop: 8, lg: 11, lt: 1.4, wl: 38, ww: 8, span: 76, chord: 14, fingers: 4, sweep: 0.6 }),
  cormorant: A({ bl: 32, bh: 14, tilt: 30, tiltPerch: 36, nk: 26, nka: 66, nkw: 7.5, bow: 5, flyNk: 0.9, hr: 8.5, beak: 'hook', beakLen: 16, beakDepth: 6, tl: 22, tw: 10, tip: 'round', droop: 20, lg: 11, lt: 2.2, wl: 40, ww: 12, span: 72, chord: 20, sweep: 0.35 }),
  pelican: A({ bl: 36, bh: 21, tilt: 6, tiltPerch: 10, nk: 20, nka: 56, nkw: 11, bow: 6, flyNk: 0.55, hr: 10, beak: 'pouch', beakLen: 32, beakDepth: 6.5, tl: 12, tw: 12, tip: 'square', droop: 10, lg: 11, lt: 2.4, wl: 48, ww: 15, span: 92, chord: 26, fingers: 6, sweep: 0.2 }),
  rail: A({ bl: 22, bh: 15, tilt: 10, tiltPerch: 16, nk: 9, nka: 58, nkw: 10, hr: 9, beak: 'dagger', beakLen: 14, beakDepth: 5, tl: 12, tw: 8, tip: 'round', droop: -35, lg: 22, lt: 2, wl: 26, ww: 10 }),
  pigeon: A({ bl: 27, bh: 18, tilt: 16, tiltPerch: 26, nk: 8, nkw: 12, hr: 8.5, beak: 'fine', beakLen: 9, beakDepth: 4.5, tl: 26, tw: 11, tip: 'round', droop: 18, lg: 15, lt: 1.9, wl: 34, ww: 13 }),
  grouse: A({ bl: 29, bh: 21, tilt: 14, tiltPerch: 20, nk: 6, nkw: 15, hr: 9.5, beak: 'cone', beakLen: 7.5, beakDepth: 7, tl: 24, tw: 13, tip: 'fan', droop: 20, lg: 17, lt: 2.3, wl: 34, ww: 15, span: 60 }),
  turkey: A({ bl: 34, bh: 24, tilt: 14, tiltPerch: 18, nk: 22, nka: 62, nkw: 8.5, bow: 2, hr: 7.5, beak: 'cone', beakLen: 8, beakDepth: 6, tl: 30, tw: 22, tip: 'fan', droop: 22, lg: 24, lt: 2.8, wl: 40, ww: 18, span: 70 }),
  woodpecker: A({ bl: 24, bh: 12, tilt: 74, tiltPerch: 74, nk: 9, nka: 48, nkw: 10, hr: 10, beak: 'chisel', beakLen: 17, beakDepth: 6.5, tl: 22, tw: 8, tip: 'point', droop: 8, lg: 11, lt: 1.9, wl: 28, ww: 9, span: 48, sweep: 0.2 }),
  swift: A({ bl: 24, bh: 10, tilt: 14, tiltPerch: 24, nk: 4, nkw: 10, hr: 8.5, eyeR: 0.22, beak: 'fine', beakLen: 5, beakDepth: 5, tl: 22, tw: 6, tip: 'fork', droop: 8, lg: 6, lt: 1.4, wl: 46, ww: 7, span: 80, chord: 14, fingers: 4, sweep: 0.75 }),
  hummingbird: A({ bl: 14, bh: 8.5, tilt: 20, tiltPerch: 34, nk: 5, nkw: 7.5, hr: 7.5, eyeR: 0.2, beak: 'needle', beakLen: 24, beakDepth: 2.2, tl: 13, tw: 7, tip: 'notch', droop: 28, lg: 6, lt: 1, wl: 22, ww: 5, span: 40, chord: 10, fingers: 3, sweep: 0.6 }),
  kingfisher: A({ bl: 21, bh: 14, tilt: 24, tiltPerch: 30, nk: 5, nkw: 14, hr: 13, beak: 'dagger', beakLen: 24, beakDepth: 9.5, tl: 11, tw: 8, tip: 'round', droop: 20, lg: 7, lt: 1.7, wl: 22, ww: 10 }),
  parrot: A({ bl: 26, bh: 17, tilt: 38, tiltPerch: 46, nk: 7, nkw: 15, hr: 13, beak: 'parrot', beakLen: 12, beakDepth: 13, tl: 42, tw: 10, tip: 'point', droop: 30, lg: 12, lt: 2.2, wl: 38, ww: 11, span: 60, chord: 18, sweep: 0.3 }),
  cuckoo: A({ bl: 28, bh: 13, tilt: 14, tiltPerch: 20, nk: 8, nkw: 11, hr: 9.5, beak: 'curved', beakLen: 14, beakDepth: 6, tl: 40, tw: 10, tip: 'round', droop: 14, lg: 13, lt: 1.9, wl: 34, ww: 9, span: 62 }),
  auk: A({ bl: 21, bh: 17, tilt: 48, tiltPerch: 48, nk: 5, nkw: 17, hr: 10.5, beak: 'dagger', beakLen: 14, beakDepth: 9, tl: 8, tw: 7, tip: 'point', droop: 20, lg: 6, lt: 2.2, wl: 22, ww: 8, span: 40, sweep: 0.5 }),
  grebe: A({ bl: 24, bh: 14, tilt: 4, tiltPerch: 8, nk: 14, nka: 70, nkw: 8, hr: 9, beak: 'dagger', beakLen: 14, beakDepth: 5.5, tl: 4, tw: 6, tip: 'round', droop: 0, lg: 8, lt: 1.8, wl: 24, ww: 9, span: 44 }),
  wagtail: A({ bl: 20, bh: 11, tilt: 10, tiltPerch: 20, nk: 8, nkw: 9, hr: 9, beak: 'fine', beakLen: 9, beakDepth: 4, tl: 38, tw: 7, tip: 'round', droop: 6, lg: 17, lt: 1.3, wl: 24, ww: 8 }),
  beeeater: A({ bl: 22, bh: 12, tilt: 30, tiltPerch: 36, nk: 6, nkw: 11, hr: 10, beak: 'curved', beakLen: 18, beakDepth: 5.5, tl: 30, tw: 8, tip: 'point', droop: 18, lg: 8, lt: 1.4, wl: 28, ww: 9, span: 56 }),
  penguin: A({ bl: 22, bh: 28, tilt: 82, tiltPerch: 82, nk: 4, nkw: 22, hr: 11.5, beak: 'dagger', beakLen: 13, beakDepth: 6, tl: 8, tw: 8, tip: 'point', droop: 20, lg: 5, lt: 2.4, wl: 30, ww: 8, span: 50 }),
};
