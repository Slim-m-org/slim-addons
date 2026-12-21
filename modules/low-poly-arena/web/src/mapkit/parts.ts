import { FULL_COVER, HALF_COVER } from './limits.ts';
import { addCentered, addRailBoxes, addRamp, openRails, paneBox, paneRing, PALETTE, type Box, type Ramp } from '../world.ts';

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Part { boxes: Box[]; ramps: Ramp[] }

const part = (boxes: Box[], ramps: Ramp[] = []): Part => ({ boxes, ramps });
const tagged = (boxes: Box[], tag: string): Box[] => boxes.map((b) => (b.tag === undefined ? { ...b, tag } : b));

// Four walls round a square field, with panes over their tops so nobody stands on them.
export function perimeter(half: number, h: number, t = 1.5, color: number = PALETTE.wall): Part {
  const boxes: Box[] = [
    { x0: -half - t, x1: half + t, z0: -half - t, z1: -half, y0: 0, y1: h, color },
    { x0: -half - t, x1: half + t, z0: half, z1: half + t, y0: 0, y1: h, color },
    { x0: -half - t, x1: -half, z0: -half, z1: half, y0: 0, y1: h, color },
    { x0: half, x1: half + t, z0: -half, z1: half, y0: 0, y1: h, color },
  ];
  const out = tagged(boxes, 'perimeter');
  const panes: Box[] = [];
  paneRing(panes, half + t / 2, half + t / 2, t / 2, h - 0.5);
  return part([...out, ...tagged(panes, 'cap')]);
}

export const isOpenIn = (rects: readonly Rect[], x: number, z: number): boolean => rects.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);

// Solid blocks for everything in the square that is not open floor: runs along x for each band of z, equal runs of neighbouring bands merged.
export function solidBlocksOf(open: readonly Rect[], half: number): Rect[] {
  const cuts = (key: 'x' | 'z'): number[] => [...new Set([-half, half, ...open.flatMap((r) => (key === 'x' ? [r.x0, r.x1] : [r.z0, r.z1]))])].filter((v) => v >= -half && v <= half).sort((a, b) => a - b);
  const xs = cuts('x');
  const zs = cuts('z');
  const out: Rect[] = [];
  let prev: Rect[] = [];
  for (let j = 0; j + 1 < zs.length; j++) {
    const runs: Rect[] = [];
    let start: number | null = null;
    for (let i = 0; i + 1 < xs.length; i++) {
      const solid = !isOpenIn(open, (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
      if (solid && start === null) start = xs[i];
      if ((!solid || i + 2 === xs.length) && start !== null) {
        runs.push({ x0: start, x1: solid ? xs[i + 1] : xs[i], z0: zs[j], z1: zs[j + 1] });
        start = null;
      }
    }
    const next: Rect[] = [];
    for (const r of runs) {
      const above = prev.find((p) => p.x0 === r.x0 && p.x1 === r.x1 && p.z1 === r.z0);
      if (above) {
        above.z1 = r.z1;
        next.push(above);
      } else {
        out.push(r);
        next.push(r);
      }
    }
    prev = next;
  }
  return out;
}

// A block against the outer wall runs on into it, so the two never share a face and fight over it.
const into = (half: number, t: number, r: Rect): Rect => {
  const out = (v: number): number => (Math.abs(v) === half ? v + Math.sign(v) * t : v);
  return { x0: out(r.x0), x1: out(r.x1), z0: out(r.z0), z1: out(r.z1) };
};

// The map is the open floor and everything else is a block of height h: how a walled depot is laid out from a floor plan.
export function solidFromOpen(open: readonly Rect[], half: number, h: number, color: number, perimeterT = 1.5): Part {
  return part(tagged(solidBlocksOf(open, half).map((r) => ({ ...into(half, perimeterT, r), y0: 0, y1: h, color })), 'block'));
}

export type GapKind = 'door' | 'window' | 'gap';
// `at` is the centre along the run; a door goes to the ground, a window has a sill, and both leave a lintel over them.
export interface Gap { at: number; kind: GapKind; w?: number; sill?: number; head?: number; color?: number }
export interface RunSpec { fixed: number; from: number; to: number; alongX: boolean; h: number; t?: number; color: number; lintel?: number; gaps?: Gap[]; cap?: boolean }

export const DOOR_W = 1.5;
export const DOOR_H = 2.4;
export const WINDOW_SILL = 0.9;
// Well under a crouched body, so no jump or crouch gets through a window.
export const WINDOW_H = 0.8;

// A straight wall cut by doors and windows, the way a building's walls are made.
export function wallRun(run: RunSpec): Part {
  const t = run.t ?? 0.3;
  const lintel = run.lintel ?? run.color;
  const boxes: Box[] = [];
  const put = (a: number, b: number, y0: number, y1: number, color: number, tag: string): void => {
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    const base = run.alongX ? { x0: a, x1: b, z0: run.fixed - t / 2, z1: run.fixed + t / 2 } : { x0: run.fixed - t / 2, x1: run.fixed + t / 2, z0: a, z1: b };
    boxes.push({ ...base, y0, y1, color, tag });
  };
  let at = run.from - t / 2;
  for (const g of [...(run.gaps ?? [])].sort((p, q) => p.at - q.at)) {
    const w = g.w ?? DOOR_W;
    const bottom = g.kind === 'window' ? (g.sill ?? WINDOW_SILL) : 0;
    const top = g.head ?? (g.kind === 'window' ? bottom + WINDOW_H : DOOR_H);
    put(at, g.at - w / 2, 0, run.h, run.color, 'wall');
    if (bottom > 0) put(g.at - w / 2, g.at + w / 2, 0, bottom, run.color, 'sill');
    put(g.at - w / 2, g.at + w / 2, top, run.h, g.color ?? lintel, 'lintel');
    at = g.at + w / 2;
  }
  put(at, run.to + t / 2, 0, run.h, run.color, 'wall');
  if (run.cap !== false) {
    const [lo, hi] = [run.from - t / 2, run.to + t / 2];
    const cap = run.alongX ? paneBox(lo, hi, run.fixed - t / 2, run.fixed + t / 2, run.h - 0.5) : paneBox(run.fixed - t / 2, run.fixed + t / 2, lo, hi, run.h - 0.5);
    boxes.push({ ...cap, tag: 'cap' });
  }
  return part(boxes);
}

export interface RoomSpec { rect: Rect; h: number; t?: number; color: number; lintel?: number; doors?: Partial<Record<'n' | 's' | 'e' | 'w', Gap[]>>; roof?: { y: number; thick: number; color: number } }

// Four wall runs with their doors and windows, and a roof slab if asked.
export function room(spec: RoomSpec): Part {
  const { rect: r, h, color, lintel } = spec;
  const t = spec.t ?? 0.3;
  const g = spec.doors ?? {};
  const base = { h, t, color, lintel };
  const parts = [
    wallRun({ ...base, fixed: r.z0, from: r.x0, to: r.x1, alongX: true, gaps: g.s }),
    wallRun({ ...base, fixed: r.z1, from: r.x0, to: r.x1, alongX: true, gaps: g.n }),
    wallRun({ ...base, fixed: r.x0, from: r.z0, to: r.z1, alongX: false, gaps: g.w }),
    wallRun({ ...base, fixed: r.x1, from: r.z0, to: r.z1, alongX: false, gaps: g.e }),
  ];
  const boxes = parts.flatMap((p) => p.boxes);
  if (spec.roof) boxes.push({ x0: r.x0 - t / 2, x1: r.x1 + t / 2, z0: r.z0 - t / 2, z1: r.z1 + t / 2, y0: spec.roof.y, y1: spec.roof.y + spec.roof.thick, color: spec.roof.color, tag: 'roof' });
  return part(boxes);
}

// Two walls and a roof round a straight lane along one axis.
export function corridor(spec: { from: number; to: number; at: number; alongX: boolean; width: number; h: number; t?: number; color: number; roof?: boolean }): Part {
  const t = spec.t ?? 0.3;
  const sides = [spec.at - spec.width / 2 - t / 2, spec.at + spec.width / 2 + t / 2];
  const walls = sides.map((fixed) => wallRun({ fixed, from: spec.from, to: spec.to, alongX: spec.alongX, h: spec.h, t, color: spec.color }));
  const boxes = walls.flatMap((p) => p.boxes);
  if (spec.roof) {
    const [lo, hi] = [spec.at - spec.width / 2 - t, spec.at + spec.width / 2 + t];
    boxes.push(spec.alongX ? { x0: spec.from, x1: spec.to, z0: lo, z1: hi, y0: spec.h, y1: spec.h + 0.3, color: spec.color, tag: 'roof' } : { x0: lo, x1: hi, z0: spec.from, z1: spec.to, y0: spec.h, y1: spec.h + 0.3, color: spec.color, tag: 'roof' });
  }
  return part(boxes);
}

// A flight of treads up to a deck or a ledge, with solid handrails that let shots through.
export function stairs(ramp: Ramp, rail: number = PALETTE.rail): Part {
  const acc: Part = { boxes: [], ramps: [] };
  addRamp(acc, ramp);
  const rails: Box[] = [];
  addRailBoxes(rails, ramp, rail);
  openRails(rails, rail);
  return part([...tagged(acc.boxes, 'stairs'), ...tagged(rails, 'rail')], acc.ramps);
}

export interface DeckSpec { rect: Rect; y: number; thick: number; color: number; rail?: { color: number; h: number; gapsAt?: Array<{ side: 'n' | 's' | 'e' | 'w'; at: number; w: number }> } }

// A raised slab, with a rail round its edge that leaves a gap wherever a ramp or stair meets it.
export function deck(spec: DeckSpec): Part {
  const { rect: r } = spec;
  const boxes: Box[] = [{ ...r, y0: spec.y - spec.thick, y1: spec.y, color: spec.color, tag: 'deck' }];
  if (spec.rail) {
    const { color, h } = spec.rail;
    const w = 0.15;
    const edges: Record<'n' | 's' | 'e' | 'w', { from: number; to: number; alongX: boolean; lo: number; hi: number }> = {
      s: { from: r.x0, to: r.x1, alongX: true, lo: r.z0, hi: r.z0 + 2 * w }, n: { from: r.x0, to: r.x1, alongX: true, lo: r.z1 - 2 * w, hi: r.z1 },
      w: { from: r.z0, to: r.z1, alongX: false, lo: r.x0, hi: r.x0 + 2 * w }, e: { from: r.z0, to: r.z1, alongX: false, lo: r.x1 - 2 * w, hi: r.x1 },
    };
    const rail: Box[] = [];
    for (const [side, e] of Object.entries(edges) as Array<['n' | 's' | 'e' | 'w', (typeof edges)['n']]>) {
      const gaps = (spec.rail.gapsAt ?? []).filter((g) => g.side === side).sort((p, q) => p.at - q.at);
      let at = e.from;
      for (const g of [...gaps, { at: e.to + 1, w: 0 }]) {
        const stop = Math.min(e.to, g.at - g.w / 2);
        if (stop - at > 0.01) rail.push(e.alongX ? { x0: at, x1: stop, z0: e.lo, z1: e.hi, y0: spec.y, y1: spec.y + h, color } : { x0: e.lo, x1: e.hi, z0: at, z1: stop, y0: spec.y, y1: spec.y + h, color });
        at = Math.max(at, g.at + g.w / 2);
      }
    }
    openRails(rail, color);
    boxes.push(...tagged(rail, 'rail'));
  }
  return part(boxes);
}

// Cover at its standard heights: waist high is HALF_COVER, a container or a pillar is taller than a person.
export const crate = (cx: number, cz: number, size = 1.8, color: number = PALETTE.crate): Part => {
  const b: Box[] = [];
  addCentered(b, cx, cz, size, size, HALF_COVER, color);
  return part(tagged(b, 'crate'));
};

// A crate with a smaller one on top.
export const stack = (cx: number, cz: number, size = 1.8, color: number = PALETTE.crate, top: number = PALETTE.crateTeal): Part => {
  const b: Box[] = [];
  addCentered(b, cx, cz, size, size, HALF_COVER, color);
  addCentered(b, cx, cz, size * (2 / 3), size * (2 / 3), HALF_COVER, top, HALF_COVER);
  return part(tagged(b, 'crate'));
};

export const container = (r: Rect, h = FULL_COVER + 0.4, color: number = PALETTE.container): Part => part(tagged([{ ...r, y0: 0, y1: h, color }], 'container'));
export const barrier = (r: Rect, h = HALF_COVER + 0.1, color: number = PALETTE.concrete): Part => part(tagged([{ ...r, y0: 0, y1: h, color }], 'barrier'));

export const pillar = (cx: number, cz: number, h = 5, size = 1.6, color: number = PALETTE.pillar): Part => {
  const b: Box[] = [];
  addCentered(b, cx, cz, size, size, h, color);
  return part(tagged(b, 'pillar'));
};

export const merge = (...ps: Part[]): Part => part(ps.flatMap((p) => p.boxes), ps.flatMap((p) => p.ramps));

// The part as seen in a mirror across x = 0, so a map that declares `mirrorX` writes each side once.
export const mirrorX = (p: Part): Part => ({
  boxes: p.boxes.map((b) => ({ ...b, x0: -b.x1, x1: -b.x0 })),
  ramps: p.ramps.map((r) => ({ ...r, x0: -r.x1, x1: -r.x0, hiAt: r.axis === 'x' ? -r.hiAt : r.hiAt })),
});

// A part and its mirror image.
export const both = (p: Part): Part => merge(p, mirrorX(p));
