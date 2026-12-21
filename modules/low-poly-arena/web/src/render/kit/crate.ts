import { Color } from 'three';
import type { Box } from '../../world.ts';
import type { Parts, Rnd } from './parts.ts';

const DARK = 0x2b3038;
const CYAN = 0x4fe6ff;
const CREAM = 0xdbd0b4;

// How one wooden crate is dressed; the build is the same everywhere: a core, rows of boards, corner posts and frame rails.
export interface CrateLook {
  row(i: number): { hex: number; shade: number };
  frame: number;
  pitch: number;
  inset: number;
  post: number;
  planks: boolean;
  braces: boolean;
  label: number | null;
}

export const ARENA_CRATE: CrateLook = { row: (i) => ({ hex: 0xa9713d, shade: ((i * 7) % 5) * 0.05 - 0.1 }), frame: 0x83532b, pitch: 0.24, inset: 0.045, post: 0.12, planks: true, braces: false, label: null };

// The yard's crates are weathered one by one: every board a little different, a brace across the faces and a stencil.
export function yardCrate(r: Rnd, wood: number, frame: number): CrateLook {
  const tint = (hex: number, k: number): number => new Color(hex).multiplyScalar(1 - k / 2 + r() * k).getHex();
  const base = tint(wood, 0.18);
  return { row: () => ({ hex: tint(base, 0.14), shade: r() * 0.1 - 0.05 }), frame, pitch: 0.2, inset: 0.04, post: 0.1, planks: false, braces: true, label: CREAM };
}

export function crate(p: Parts, b: Box, look: CrateLook): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const { inset, post: w, frame } = look;
  const h = y1 - y0;
  // The core means a shot or a glance through a seam between boards meets wood and not the far side.
  p.dull.box(x0 + 0.06, y0, z0 + 0.06, x1 - 0.06, y1 - 0.02, z1 - 0.06, frame);
  const rows = Math.max(3, Math.round(h / look.pitch));
  for (let i = 0; i < rows; i++) {
    const { hex, shade } = look.row(i);
    p.dull.block(x0 + inset, y0 + (h * i) / rows + 0.008, z0 + inset, x1 - inset, y0 + (h * (i + 1)) / rows - 0.008, z1 - inset, hex, 0.012, shade);
  }
  if (look.planks) {
    const n = Math.round((x1 - x0) / 0.3);
    const board = look.row(0).hex;
    for (let i = 0; i < n; i++) {
      const a = x0 + 0.05 + ((x1 - x0 - 0.1) * i) / n;
      p.dull.block(a + 0.006, y1 - 0.04, z0 + 0.05, a + (x1 - x0 - 0.1) / n - 0.006, y1 - 0.005, z1 - 0.05, board, 0.01, ((i * 5) % 4) * 0.06 - 0.06);
    }
  }
  for (const x of [x0, x1 - w]) for (const z of [z0, z1 - w]) p.dull.block(x, y0, z, x + w, y1, z + w, frame, 0.015);
  for (const y of [y0, y1 - w]) {
    for (const z of [z0, z1 - w]) p.dull.block(x0 + w, y, z + 0.004, x1 - w, y + w, z + w - 0.004, frame, 0.015, 0.06);
    for (const x of [x0, x1 - w]) p.dull.block(x + 0.004, y, z0 + w, x + w - 0.004, y + w, z1 - w, frame, 0.015, 0.06);
  }
  if (look.braces) for (const zf of [z0 - 0.003, z1 + 0.003]) p.dull.bar([x0 + w, y0 + w, zf], [x1 - w, y1 - w, zf], 0.035, 0.035, 4, frame, false);
  if (look.label !== null) p.dull.box(x0 + 0.25, y0 + h * 0.5 - 0.06, z1 + 0.002, x1 - 0.25, y0 + h * 0.5 + 0.06, z1 + 0.012, look.label);
}

// The crates you climb: boards, corner posts and bands, in a tenth of the triangles of the slatted one.
export function liteCrate(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const w = 0.1;
  const board = 0xa9713d;
  const frame = 0x83532b;
  p.dull.box(x0 + 0.03, y0, z0 + 0.03, x1 - 0.03, y1, z1 - 0.03, board);
  for (const x of [x0, x1 - w]) for (const z of [z0, z1 - w]) p.dull.box(x, y0, z, x + w, y1, z + w, frame);
  const bands = [y0, ...(y1 - y0 > 1.5 ? [(y0 + y1) / 2 - w / 2] : []), y1 - w];
  for (const y of bands) {
    p.dull.box(x0 + w, y, z0, x1 - w, y + w, z0 + 0.05, frame);
    p.dull.box(x0 + w, y, z1 - 0.05, x1 - w, y + w, z1, frame);
    p.dull.box(x0, y, z0 + w, x0 + 0.05, y + w, z1 - w, frame);
    p.dull.box(x1 - 0.05, y, z0 + w, x1, y + w, z1 - w, frame);
  }
}

// The teal crate: a metal case with dark bands and a lit stripe on each face.
export function alloyCrate(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  p.metal.block(x0 + 0.03, y0, z0 + 0.03, x1 - 0.03, y1, z1 - 0.03, 0x2f7f78, 0.05);
  for (const y of [y0 + 0.08, y1 - 0.2]) p.metal.block(x0 - 0.01, y, z0 - 0.01, x1 + 0.01, y + 0.12, z1 + 0.01, DARK, 0.025);
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const my = (y0 + y1) / 2;
  for (const s of [-1, 1]) {
    p.glow.box(cx - 0.22, my - 0.03, s > 0 ? z1 - 0.032 : z0 + 0.02, cx + 0.22, my + 0.03, s > 0 ? z1 - 0.02 : z0 + 0.032, CYAN, 0.8);
    p.glow.box(s > 0 ? x1 - 0.032 : x0 + 0.02, my - 0.03, cz - 0.22, s > 0 ? x1 - 0.02 : x0 + 0.032, my + 0.03, cz + 0.22, CYAN, 0.8);
  }
}
