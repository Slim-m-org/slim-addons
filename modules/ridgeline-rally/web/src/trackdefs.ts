import type { Ctl } from './track.ts';

export type Theme = 'cliff' | 'harbour' | 'dunes';

export interface TrackDef {
  id: number;
  key: string;
  name: string;
  blurb: string;
  theme: Theme;
  ctl: Ctl[];
  // Where item boxes sit, as fractions of the lap, and where boost pads sit as [fraction, lateral offset in road halves].
  boxes: number[];
  pads: Array<[number, number]>;
  seed: number;
}

const c = (x: number, z: number, y: number, w = 8): Ctl => ({ x, z, y, w });

// A mountain road: a run down the ridge, switchbacks, a fast sweeper along the drop and a long bottom straight.
const CLIFF: Ctl[] = [
  c(0, -100, 46, 9), c(0, 60, 46, 9), c(-12, 180, 44, 8.5), c(20, 290, 40, 8), c(110, 345, 34, 8), c(230, 345, 28, 8),
  c(320, 315, 24, 7.5), c(335, 245, 22, 7.5), c(270, 200, 24, 7.5), c(170, 195, 28, 7.5), c(100, 170, 32, 7.5),
  c(85, 115, 34, 7.5), c(140, 85, 30, 8), c(240, 100, 24, 8), c(340, 110, 18, 8), c(420, 140, 12, 8.5), c(460, 60, 8, 8.5),
  c(450, -60, 6, 8.5), c(385, -140, 10, 8.5), c(290, -170, 16, 8.5), c(190, -135, 24, 8.5), c(105, -175, 34, 9), c(30, -170, 42, 9),
];

// A harbour circuit: quay straights, two container chicanes and a swing bridge over the water.
const HARBOUR: Ctl[] = [
  c(0, -100, 2, 9.5), c(0, 60, 2, 9.5), c(5, 170, 2, 9), c(50, 240, 2, 8.5), c(130, 266, 2, 8.5), c(208, 262, 2, 8),
  c(238, 282, 2, 8), c(266, 296, 2, 8), c(294, 282, 2, 8), c(318, 254, 2, 8), c(385, 258, 2, 8), c(445, 212, 3, 8), c(472, 140, 6, 8.5), c(472, 50, 8, 8.5),
  c(445, -40, 6, 8.5), c(380, -100, 3, 8.5), c(312, -94, 2, 8), c(282, -62, 2, 8), c(252, -46, 2, 8), c(222, -62, 2, 8), c(192, -98, 2, 8), c(130, -105, 2, 8.5),
  c(72, -172, 2, 9), c(18, -176, 2, 9.5),
];

// A desert sprint: wide rolling road over the dunes, long fast sweepers, a pair of crests and one tight bend round a rock.
const DUNES: Ctl[] = [
  c(0, -156, 6, 10.5), c(0, 52, 6, 10.5), c(26, 221, 10, 10), c(117, 338, 18, 10), c(247, 377, 26, 9.5), c(377, 344, 22, 9.5),
  c(468, 260, 14, 9), c(481, 156, 9, 9), c(429, 78, 13, 8.5), c(345, 104, 20, 8.5), c(285, 172, 28, 8), c(205, 150, 24, 8),
  c(160, 64, 16, 8.5), c(160, -52, 10, 9), c(221, -143, 8, 9), c(234, -247, 12, 9.5), c(156, -325, 20, 9.5), c(52, -325, 15, 10), c(-39, -260, 9, 10.5),
];

export const TRACKS: TrackDef[] = [
  {
    id: 0, key: 'cliff', name: 'Cliffside Run', blurb: 'A mountain road above the clouds: hairpins, a fast ridge and a long drop on the right.', theme: 'cliff', ctl: CLIFF,
    boxes: [0.06, 0.2, 0.36, 0.52, 0.68, 0.84], pads: [[0.12, 0], [0.45, -0.4], [0.75, 0.4]], seed: 7,
  },
  {
    id: 1, key: 'harbour', name: 'Harbour Circuit', blurb: 'Quays, container stacks and a ramp over the rail, with the sea on every side.', theme: 'harbour', ctl: HARBOUR,
    boxes: [0.08, 0.22, 0.38, 0.55, 0.7, 0.88], pads: [[0.16, 0], [0.5, 0.35], [0.8, -0.35]], seed: 21,
  },
  {
    id: 2, key: 'dunes', name: 'Sundown Dunes', blurb: 'A wide desert road over the dunes: fast sweepers, two big crests and one tight bend.', theme: 'dunes', ctl: DUNES,
    boxes: [0.05, 0.19, 0.33, 0.47, 0.62, 0.78], pads: [[0.1, 0], [0.4, 0.4], [0.7, -0.4]], seed: 43,
  },
];

export const trackDef = (id: number): TrackDef => TRACKS[id] ?? TRACKS[0];
