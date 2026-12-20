import type { FoeLimb, FoePart } from './foes.ts';

// How big each kind is drawn (x, y, z) from the one zombie model; the boxes below are that model's measured shape at this size.
export const SCALE: Array<[number, number, number]> = [[1.6, 1.6, 1.6], [1.25, 1.25, 1.2], [2.0, 1.8, 1.8], [1.35, 1.85, 1.35], [2.4, 2.4, 2.4], [1.25, 1.85, 1.25], [1.7, 1.55, 1.5], [1.45, 1.35, 1.3]];

// The boxes of each kind, facing -z with the feet at y 0. They are both what is drawn (render/foemesh.ts) and what a shot is tested
// against. `joint` names the part that moves on its own when drawn: the head, or an arm swinging about its shoulder.

const ICE = 0x9fd3e8;
const ICE_HI = 0xbfe4f2;
const IRON = 0x3a4047;
const WIRE = 0x6e7782;
const AMBER = 0xffb347;
const CYAN = 0x7fe9ff;
const EMBER = 0xff5a2a;
const MAGENTA = 0xff4adf;


type Box = FoePart['box'];
const sc = (b: Box, k: number[]): Box => [b[0] * k[0], b[1] * k[1], b[2] * k[2], b[3] * k[0], b[4] * k[1], b[5] * k[2]];

// Measured on the walking, running and idle clips of the three people at scale 1.6 with the head shrunk, facing -z, feet at 0.
const UP = { body: [-0.42, 0, -1.0, 0.42, 1.7, 0.4], head: [-0.28, 1.3, -1.0, 0.28, 1.9, -0.4], eye: [-0.16, 1.45, -1.0, 0.16, 1.65, -0.8], armL: [-0.72, 0.6, -1.45, -0.3, 1.55, -0.1], armR: [0.3, 0.6, -1.45, 0.72, 1.55, -0.1] } satisfies Record<string, Box>;
// ...and the crawl clip at scale 1.25 by 1.35.
const LOW = { body: [-0.36, 0, -0.9, 0.42, 0.55, 0.8], head: [-0.22, 0.05, -0.95, 0.22, 0.45, -0.5], eye: [-0.12, 0.15, -0.95, 0.12, 0.35, -0.8], armL: [-0.5, 0, -1.1, -0.2, 0.4, -0.35], armR: [0.2, 0, -1.1, 0.5, 0.4, -0.35] } satisfies Record<string, Box>;

// The swollen one has short arms out of a wide body.
const narrow = (b: Box, kind: number): Box => (kind === 6 ? [b[0] * 0.45, b[1], b[2], b[3] * 0.45, b[4], b[5]] : b);

const person = (kind: number, glow: number, extra: FoePart[] = []): FoePart[] => {
  const k = SCALE[kind].map((v) => v / 1.6);
  const m = (b: Box): Box => sc(b, k);
  return [
    { box: m(UP.body), color: 0x6b6050, mul: 1 },
    { box: narrow(m(UP.armL), kind), color: 0x6b6050, mul: 0.8 },
    { box: narrow(m(UP.armR), kind), color: 0x6b6050, mul: 0.8 },
    { box: m(UP.head), color: 0xb0a487, mul: 1.5, head: true },
    { box: m(UP.eye), color: glow, mul: 2.5, weak: true, glow: true },
    ...extra,
  ];
};

const crawler = (kind: number, glow: number): FoePart[] => {
  const k = [SCALE[kind][0] / 1.25, SCALE[kind][1] / 1.25, SCALE[kind][2] / 1.35];
  const m = (b: Box): Box => sc(b, k);
  return [
    { box: m(LOW.body), color: 0x6b6050, mul: 1 },
    { box: m(LOW.armL), color: 0x6b6050, mul: 0.8 },
    { box: m(LOW.armR), color: 0x6b6050, mul: 0.8 },
    { box: m(LOW.head), color: 0xb0a487, mul: 1.5, head: true },
    { box: m(LOW.eye), color: glow, mul: 2.5, weak: true, glow: true },
  ];
};

const back = (kind: number, y0: number, y1: number, w: number): FoePart => ({ box: [-w, y0 * SCALE[kind][1] / 1.6, 0.4 * SCALE[kind][2] / 1.6, w, y1 * SCALE[kind][1] / 1.6, 0.58 * SCALE[kind][2] / 1.6], color: EMBER, mul: 2.4, weak: true, glow: true });

export const COMMON: FoePart[] = person(0, AMBER);
export const SKITTER: FoePart[] = crawler(1, AMBER);
export const BRUTE: FoePart[] = person(2, AMBER, [back(2, 0.7, 1.3, 0.3)]);
export const CASTER: FoePart[] = person(3, CYAN);
export const BOSS: FoePart[] = person(4, EMBER, [back(4, 0.8, 1.35, 0.4), { box: [-0.4 * 1.5, 0.8 * 1.5, -0.62 * 1.5, 0.4 * 1.5, 1.35 * 1.5, -0.5 * 1.5], color: EMBER, mul: 2.2, weak: true, glow: true }]);
// A thin caller with a spire of light over its head that shows over a crowd.
export const WAILER: FoePart[] = person(5, CYAN, [{ box: [-0.05, 1.9, -0.35, 0.05, 3.3, -0.25], color: CYAN, mul: 1, glow: true }]);
export const BLISTER: FoePart[] = person(6, EMBER, [back(6, 0.6, 1.2, 0.5), { box: [-0.5 * 1.5, 0.6 * 1, -0.62 * 1.4, 0.5 * 1.5, 1.2 * 1, -0.5 * 1.4], color: EMBER, mul: 2.2, weak: true, glow: true }]);
export const CRAWLER: FoePart[] = crawler(7, MAGENTA);

export const LIMBS: FoeLimb[][] = [[], [], [], [], [], [], [], []];
