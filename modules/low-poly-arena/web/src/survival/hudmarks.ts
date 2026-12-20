import { ST_TEAR } from './foes.ts';
import { EXIT_PAD, OPENINGS, areaOpen, exitName } from './layout.ts';
import type { SvFrame, SvPlayer } from './pack.ts';
import { PHASE_ON } from './pack.ts';

interface Mark { cls: string; html: string; x: number; y: number; z: number }

export interface MarkFeed {
  frame: SvFrame;
  me: SvPlayer;
  slot: number;
  at: { x: number; y: number; z: number };
  name: (slot: number) => string;
  where: (slot: number) => { x: number; y: number; z: number } | null;
}

const MAX = 6;
const plain = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.codePointAt(0)};`);

// The windows whose boards are being torn off right now, nearest first; every other window stays unlabelled.
export function tornWindows(z: SvFrame, at: { x: number; z: number }): Array<{ x: number; z: number }> {
  if (z.phase !== PHASE_ON) return [];
  const torn = OPENINGS.filter((o) => areaOpen(o.area, z.doors) && z.boards[o.id] > 0 && z.foes.some((w) => w.state === ST_TEAR && Math.hypot(w.x - o.x, w.z - o.z) < 3));
  return torn.sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
}

// The few labels pinned in the world: a friend on the floor, a window being torn open, the sled's pad.
export function marksOf(f: MarkFeed): Mark[] {
  const z = f.frame;
  const out: Mark[] = [];
  for (const p of z.players) {
    if (p.st !== 1 || p.slot === f.slot) continue;
    const at = f.where(p.slot);
    if (at) out.push({ cls: 'down', html: `<b>${plain(f.name(p.slot))} ${p.rem} s</b><em><div style="width:${p.prog}%"></div></em>`, x: at.x, y: at.y + 1.2, z: at.z });
  }
  for (const o of tornWindows(z, f.at).slice(0, 3)) out.push({ cls: 'torn', html: '<i></i>', x: o.x, y: 2.9, z: o.z });
  if (z.exit === 1) out.push({ cls: 'pad', html: `<b>${exitName()[0].toUpperCase()}${exitName().slice(1)}</b>${z.pad > 0 ? `${z.pad}%` : ''}`, x: EXIT_PAD.x, y: 2.6, z: EXIT_PAD.z });
  return out.slice(0, MAX);
}

export const MARK_POOL = MAX;
