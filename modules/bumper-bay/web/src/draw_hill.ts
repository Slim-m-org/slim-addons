import * as C from './consts.ts';
import { drawLabel } from './draw.ts';
import type { Cam } from './draw.ts';
import { HOP_PASS } from './consts.ts';
import type { Frame } from './view.ts';

// Who stands on the raft: a slot when one boat has it alone, -1 when empty, -2 when it is contested.
export function raftHolder(frame: Pick<Frame, 'boats' | 'hill'>): number {
  const hill = frame.hill;
  if (!hill) return -1;
  const on = frame.boats.filter((b) => b.alive && b.z <= HOP_PASS && Math.hypot(b.x - hill[0], b.y - hill[1]) < C.HILL_R);
  if (on.length === 0) return -1;
  return on.length === 1 ? on[0].slot : -2;
}

export function raftColor(holder: number): string {
  if (holder >= 0) return C.COLORS[holder] ?? '#ffd95a';
  return holder === -2 ? '#ff6b5a' : '#ffd95a';
}

const WOOD = ['#b68a55', '#a07744'];

// Parallel planks cut to a disc, so it reads as a raft from any height.
function planks(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  const n = 7;
  for (let i = 0; i < n; i++) {
    g.fillStyle = WOOD[i % 2];
    g.fillRect(x - r + (i * 2 * r) / n, y - r, (2 * r) / n + 0.5, r * 2);
  }
  g.strokeStyle = 'rgba(40,24,8,0.45)';
  g.lineWidth = Math.max(1, r * 0.03);
  for (let i = 1; i < n; i++) {
    g.beginPath();
    g.moveTo(x - r + (i * 2 * r) / n, y - r);
    g.lineTo(x - r + (i * 2 * r) / n, y + r);
    g.stroke();
  }
  g.strokeStyle = '#d9c9a2';
  g.lineWidth = Math.max(2, r * 0.07);
  for (const dy of [-0.42, 0.42]) {
    g.beginPath();
    g.moveTo(x - r, y + dy * r);
    g.lineTo(x + r, y + dy * r);
    g.stroke();
  }
  g.restore();
}

// The raft to hold: planks with a rim that is gold when free, the holder's colour when held, red and ticking when two boats fight over it.
export function drawHill(g: CanvasRenderingContext2D, cam: Cam, frame: Frame, t: number): void {
  const hill = frame.hill;
  if (!hill) return;
  const holder = raftHolder(frame);
  const x = cam.cx + hill[0] * cam.s;
  const y = cam.cy + hill[1] * cam.s;
  const r = C.HILL_R * cam.s;
  const color = raftColor(holder);
  g.save();
  g.fillStyle = 'rgba(2,20,40,0.3)';
  g.beginPath();
  g.ellipse(x + r * 0.06, y + r * 0.1, r * 1.04, r * 1.02, 0, 0, Math.PI * 2);
  g.fill();
  planks(g, x, y, r);
  g.strokeStyle = '#6e4a22';
  g.lineWidth = Math.max(3, cam.s * 0.28);
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
  g.globalAlpha = 0.95;
  g.strokeStyle = color;
  g.lineWidth = Math.max(2.5, cam.s * 0.2);
  g.setLineDash(holder === -2 ? [cam.s * 0.4, cam.s * 0.4] : []);
  g.lineDashOffset = -t * cam.s;
  g.beginPath();
  g.arc(x, y, r * 1.08, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = holder === -1 ? 0.22 + 0.05 * Math.sin(t * 3) : 0.34 + (holder === -2 ? 0.1 * Math.sin(t * 14) : 0);
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  const left = C.HILL_MOVE - (frame.simT % C.HILL_MOVE);
  if (left < 2.5) {
    g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 16);
    g.strokeStyle = color;
    g.lineWidth = Math.max(2, cam.s * 0.16);
    g.beginPath();
    g.arc(x, y, r * 1.3, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

export interface RaftMark { x: number; y: number; r: number; color: string }

// Where an arrow at the screen edge points to something off screen, or null when it is in view.
export function edgeArrow(x: number, y: number, w: number, h: number, pad = 26): { x: number; y: number; ang: number } | null {
  if (x > 0 && x < w && y > 0 && y < h) return null;
  const ang = Math.atan2(y - h / 2, x - w / 2);
  const k = Math.min((w / 2 - pad) / Math.max(1e-6, Math.abs(Math.cos(ang))), (h / 2 - pad) / Math.max(1e-6, Math.abs(Math.sin(ang))));
  return { x: w / 2 + Math.cos(ang) * k, y: h / 2 + Math.sin(ang) * k, ang };
}

// A word above the raft, and an arrow at the screen edge when the raft is out of view.
export function drawRaftMark(g: CanvasRenderingContext2D, mark: RaftMark, w: number, h: number, label: string): void {
  const arrow = edgeArrow(mark.x, mark.y, w, h);
  if (!arrow) {
    if (label) drawLabel(g, label, mark.x, mark.y - mark.r * 1.45, Math.max(12, Math.min(17, mark.r * 0.5)), '#fff3a8');
    return;
  }
  g.save();
  g.translate(arrow.x, arrow.y);
  g.rotate(arrow.ang);
  g.fillStyle = mark.color;
  g.strokeStyle = 'rgba(0,20,40,0.7)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(14, 0);
  g.lineTo(-9, -10);
  g.lineTo(-4, 0);
  g.lineTo(-9, 10);
  g.closePath();
  g.stroke();
  g.fill();
  g.restore();
}
