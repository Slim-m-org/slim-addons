import { KIND_BOSS, KIND_NAMES, KIND_WAILER, ST_DYING, ST_TEAR } from './foes.ts';
import { DOORS, EXIT_PAD, OPENINGS, STATIONS, areaOpen, exitName } from './layout.ts';
import type { SvFrame, SvPlayer } from './pack.ts';
import { PHASE_ON, PHASE_PREP } from './pack.ts';
import { tagOf } from './prompt.ts';

interface Mark { cls: string; html: string; x: number; y: number; z: number }

export interface MarkFeed {
  frame: SvFrame;
  me: SvPlayer;
  slot: number;
  held: number;
  at: { x: number; y: number; z: number };
  name: (slot: number) => string;
  where: (slot: number) => { x: number; y: number; z: number } | null;
  project: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };
}

const MAX = 22;
const TAG_RANGE = 6;
const TAGS = 4;
const plain = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.codePointAt(0)};`);

// The labels pinned in the world: what a stand costs, a friend on the floor, a broken window, the next door, the sled, a Wailer.
export function marksOf(f: MarkFeed): Mark[] {
  const z = f.frame;
  const out: Mark[] = [];
  const near = (x: number, zz: number, within: number): boolean => Math.hypot(x - f.at.x, zz - f.at.z) < within;
  for (const p of z.players) {
    if (p.st !== 1 || p.slot === f.slot) continue;
    const at = f.where(p.slot);
    if (at) out.push({ cls: 'down', html: `<b>+</b>${plain(f.name(p.slot))} ${p.rem} s<em><div style="width:${p.prog}%"></div></em>`, x: at.x, y: at.y + 1.2, z: at.z });
  }
  const close = STATIONS.filter((s) => near(s.x, s.z, TAG_RANGE) && Math.abs(s.y - f.at.y) < 2).sort((a, b) => Math.hypot(a.x - f.at.x, a.z - f.at.z) - Math.hypot(b.x - f.at.x, b.z - f.at.z));
  for (const s of close.slice(0, TAGS)) {
    const t = tagOf(s.id, f.me, z, f.held);
    out.push({ cls: t.ok ? '' : 'dim', html: `<b>${plain(t.name)}</b>${t.sub}`, x: s.x, y: s.y + 1.95, z: s.z });
  }
  if (z.phase === PHASE_ON) {
    for (const o of OPENINGS) {
      if (!areaOpen(o.area, z.doors) || z.boards[o.id] <= 0 || !near(o.x, o.z, 24)) continue;
      const pulled = z.foes.some((w) => w.state === ST_TEAR && Math.hypot(w.x - o.x, w.z - o.z) < 3);
      if (pulled || z.boards[o.id] === 1) out.push({ cls: 'warn', html: `<b>${pulled ? 'Boards coming off' : 'Last board'}</b>${z.boards[o.id]} left`, x: o.x, y: 2.9, z: o.z });
    }
    for (const o of OPENINGS) if (areaOpen(o.area, z.doors) && z.boards[o.id] <= 0 && near(o.x, o.z, 16)) out.push({ cls: 'warn', html: '<b>Open window</b>repair it', x: o.x, y: 2.9, z: o.z });
    for (const w of z.foes) if (w.kind === KIND_WAILER && w.state !== ST_DYING) out.push({ cls: 'cry', html: `<b>${KIND_NAMES[w.kind]}</b>kill it first`, x: w.x, y: w.y + 3.7, z: w.z });
    const boss = z.foes.find((b) => b.kind === KIND_BOSS && b.state !== ST_DYING);
    if (boss) out.push({ cls: 'warn', html: `<b>${KIND_NAMES[KIND_BOSS]}</b>`, x: boss.x, y: boss.y + 3.4, z: boss.z });
  }
  const door = z.phase === PHASE_PREP ? DOORS.filter((d) => d.auto !== true && (z.doors & (1 << d.id)) === 0).sort((a, b) => a.cost - b.cost)[0] : undefined;
  if (door) out.push({ cls: '', html: `<b>Next door</b>${door.cost}`, x: door.x, y: 2.8, z: door.z });
  if (z.exit === 1) out.push({ cls: 'pad', html: `<b>${exitName()[0].toUpperCase()}${exitName().slice(1)} pad</b>${z.pad > 0 ? `${z.pad}%` : 'everyone here'}`, x: EXIT_PAD.x, y: 2.6, z: EXIT_PAD.z });
  return out.slice(0, MAX);
}

export const MARK_POOL = MAX;
