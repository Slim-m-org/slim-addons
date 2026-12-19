import { COLS, ROWS } from './consts.ts';

export interface Pt { x: number; y: number }
export interface Route { pts: Pt[]; cum: number[]; len: number }
export interface Slow { x0: number; y0: number; x1: number; y1: number; mul: number }
export type LaneMode = 'A' | 'B' | 'split';

export interface Level {
  id: number;
  key: string;
  name: string;
  blurb: string;
  mechanic: string;
  grid: string[];
  routes: Route[];
  air: Route;
  slows: Slow[];
  laneMode?: (wave: number) => LaneMode;
  path: boolean[];
}

export function makeRoute(cells: Array<[number, number]>): Route {
  const pts = cells.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, cum, len: cum[cum.length - 1] };
}

export function posAt(r: Route, s: number): { x: number; y: number; dx: number; dy: number } {
  const d = Math.max(0, Math.min(r.len, s));
  let i = 1;
  while (i < r.pts.length - 1 && r.cum[i] < d) i++;
  const a = r.pts[i - 1];
  const b = r.pts[i];
  const seg = r.cum[i] - r.cum[i - 1] || 1;
  const f = (d - r.cum[i - 1]) / seg;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, dx: (b.x - a.x) / seg, dy: (b.y - a.y) / seg };
}

function pathCells(routes: Route[]): boolean[] {
  const out = new Array<boolean>(COLS * ROWS).fill(false);
  for (const r of routes) {
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1];
      const b = r.pts[i];
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 4);
      for (let k = 0; k <= n; k++) {
        const x = Math.floor(a.x + ((b.x - a.x) * k) / n);
        const y = Math.floor(a.y + ((b.y - a.y) * k) / n);
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS) out[y * COLS + x] = true;
      }
    }
  }
  return out;
}

function level(l: Omit<Level, 'path'>): Level {
  return { ...l, path: pathCells(l.routes) };
}

const commentRoute = makeRoute([[-1, 1], [10, 1], [10, 4], [3, 4], [3, 7], [14, 7]]);
const topRoute = makeRoute([[-1, 4], [3, 4], [3, 1], [10, 1], [10, 4], [14, 4]]);
const bottomRoute = makeRoute([[-1, 4], [3, 4], [3, 7], [10, 7], [10, 4], [14, 4]]);

export const LEVELS: Level[] = [
  level({
    id: 0, key: 'comments', name: 'Comment Section', blurb: 'One long road with a laggy patch in the middle.',
    mechanic: 'One winding road. The wet patch of road slows everything on it.',
    grid: [
      '..#...........',
      '..............',
      '..............',
      '.........#....',
      '..............',
      '.#............',
      '..............',
      '..............',
      '#.......#.....',
    ],
    routes: [commentRoute],
    air: makeRoute([[-1, 8], [14, 0]]),
    slows: [{ x0: 10, y0: 2, x1: 11, y1: 4, mul: 0.65 }],
  }),
  level({
    id: 1, key: 'servers', name: 'Server Room', blurb: 'The road splits in two, and the junction keeps switching.',
    mechanic: 'The road forks. Every wave the junction sends enemies top, bottom, or one each way.',
    grid: [
      '..............',
      '..............',
      '....#.....#...',
      '..............',
      '......##......',
      '..............',
      '....#.....#...',
      '..............',
      '..............',
    ],
    routes: [topRoute, bottomRoute],
    air: makeRoute([[-1, 8], [14, 1]]),
    slows: [],
    laneMode: (w) => (w % 3 === 1 ? 'A' : w % 3 === 2 ? 'B' : 'split'),
  }),
];

export const laneOf = (lv: Level, wave: number): LaneMode => (lv.laneMode ? lv.laneMode(wave) : 'A');

export function routeFor(lv: Level, wave: number, n: number): number {
  const m = laneOf(lv, wave);
  if (lv.routes.length === 1 || m === 'A') return 0;
  if (m === 'B') return 1;
  return n % 2;
}

export function cellFree(lv: Level, cx: number, cy: number): boolean {
  if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return false;
  return lv.grid[cy][cx] === '.' && !lv.path[cy * COLS + cx];
}

export function slowAt(lv: Level, x: number, y: number): number {
  for (const z of lv.slows) if (x >= z.x0 && x < z.x1 + 1 && y >= z.y0 && y < z.y1 + 1) return z.mul;
  return 1;
}
