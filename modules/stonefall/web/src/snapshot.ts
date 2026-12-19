import type { Engine } from './engine.ts';
import { encodeGrid } from './grid.ts';
import type { BoardMsg } from './wire.ts';

// What the others see of one player's quarry. On a shared board only the piece and the numbers go out.
export function snapshot(e: Engine, rd: number, target: string, fin: boolean, shared: boolean): BoardMsg {
  const p = e.cur;
  return {
    rd,
    g: shared ? '' : encodeGrid(e.grid),
    p: p && e.alive ? { kind: p.kind, rot: p.rot, x: p.x, y: p.y } : null,
    h: e.holdKind,
    s: e.score,
    l: e.lines,
    alive: e.alive,
    pn: e.pending(),
    c: e.combo,
    tg: target,
    at: e.sent,
    t: e.time,
    fin,
  };
}
