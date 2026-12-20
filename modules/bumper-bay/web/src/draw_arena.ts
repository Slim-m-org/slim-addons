import { TWIN_C, WHIRL_HOLE, plusHalf, poolC, poolR, rapidsHalf, twinBridge, twinR, whirlR } from './arena.ts';
import type { Arena } from './arena.ts';
import * as C from './consts.ts';
import { MOD_GALE } from './rules.ts';
import { windAt } from './sim.ts';

export interface ArenaCam { cx: number; cy: number; s: number }

interface Look { water: [string, string, string]; deep: string; foam: string }

const LOOKS: Look[] = [
  { water: ['#4fe0da', '#21a8cc', '#1479b3'], deep: '#0a2238', foam: '235,251,255' },
  { water: ['#3ec8d8', '#1c8db8', '#0d5a96'], deep: '#041322', foam: '225,244,255' },
  { water: ['#5ee0b8', '#25a99a', '#157a82'], deep: '#082b30', foam: '232,255,248' },
  { water: ['#7fd6cf', '#3aa0b0', '#1f6f92'], deep: '#0c2a3a', foam: '240,252,255' },
  { water: ['#6fe6e0', '#2ab4d2', '#1b8fc0'], deep: '#0b2c44', foam: '240,255,255' },
];
// A reworked map keeps the colours of the one it replaced, so a room looks the same to people who know it.
const LOOK_OF: Record<number, number> = { 6: 2, 7: 3, 8: 4 };
const lookOf = (a: Arena): Look => LOOKS[LOOK_OF[a.id] ?? a.id] ?? LOOKS[0];

function ring(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.moveTo(x + r, y);
  g.arc(x, y, r, 0, Math.PI * 2);
}

function roundedPoly(g: CanvasRenderingContext2D, pts: Array<[number, number]>, r: number): void {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[(i + n - 1) % n];
    const [cx, cy] = pts[i];
    const [nx, ny] = pts[(i + 1) % n];
    const a = [(px + cx) / 2, (py + cy) / 2];
    if (i === 0) g.moveTo(a[0], a[1]);
    else g.lineTo(a[0], a[1]);
    g.arcTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2, r);
  }
  g.closePath();
}

const STEPS = 240;
type Outline = Float64Array[];

function circlePoly(cx: number, r: number): Float64Array {
  const out = new Float64Array(STEPS * 2);
  for (let i = 0; i < STEPS; i++) {
    const an = (i / STEPS) * Math.PI * 2;
    out[i * 2] = cx + Math.cos(an) * r;
    out[i * 2 + 1] = Math.sin(an) * r;
  }
  return out;
}

// Walks out along rays from one point to where the distance function crosses zero; `march` first steps to the edge, for shapes a ray can leave and re-enter.
function rays(a: Arena, ring: number, t: number, ox: number, oy: number, far: number, march: boolean): Float64Array {
  const out = new Float64Array(STEPS * 2);
  for (let i = 0; i < STEPS; i++) {
    const an = (i / STEPS) * Math.PI * 2;
    const ux = Math.cos(an);
    const uy = Math.sin(an);
    let lo = 0;
    let hi = far;
    if (march) {
      while (lo + 0.8 < far && a.sdf(ox + ux * (lo + 0.8), oy + uy * (lo + 0.8), t, ring) > 0) lo += 0.8;
      hi = Math.min(far, lo + 0.8);
    }
    for (let k = 0; k < (march ? 10 : 14); k++) {
      const mid = (lo + hi) / 2;
      if (a.sdf(ox + ux * mid, oy + uy * mid, t, ring) > 0) lo = mid;
      else hi = mid;
    }
    out[i * 2] = ox + ux * lo;
    out[i * 2 + 1] = oy + uy * lo;
  }
  return out;
}

// The edge of the water in world units: one loop, or two pools that have not met.
function edgeOf(a: Arena, rg: number, t: number): Outline {
  const ring = Math.max(0.1, rg);
  const far = Math.max(a.half[0], a.half[1]) * 1.2;
  if (a.id === 8 && a.sdf(0, 0, t, ring) <= 0) return [circlePoly(-poolC(ring), poolR(ring)), circlePoly(poolC(ring), poolR(ring))];
  return [rays(a, ring, t, 0, 0, far, a.id === 8)];
}

// None of the star-shaped arenas depends on the clock, only on the tide. The full-size shape never changes, and the current one is asked for several times a frame, so neither is walked twice.
const fullEdges = new Map<number, Outline>();
const recent: Array<{ key: string; edge: Outline }> = [];
function outline(a: Arena, rg: number, t: number): Outline {
  if (rg >= C.R0 && t === 0) {
    let full = fullEdges.get(a.id);
    if (!full) fullEdges.set(a.id, (full = edgeOf(a, C.R0, 0)));
    return full;
  }
  const key = `${a.id}|${rg.toFixed(3)}`;
  const hit = recent.find((r) => r.key === key);
  if (hit) return hit.edge;
  const edge = edgeOf(a, rg, t);
  recent.unshift({ key, edge });
  recent.length = Math.min(recent.length, 3);
  return edge;
}

function starPath(g: CanvasRenderingContext2D, cam: ArenaCam, a: Arena, rg: number, t: number): void {
  for (const loop of outline(a, rg, t)) {
    for (let i = 0; i < STEPS; i++) {
      const px = cam.cx + loop[i * 2] * cam.s;
      const py = cam.cy + loop[i * 2 + 1] * cam.s;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  }
}

// The outline of the water, in canvas pixels; every arena traces the same way so one routine can fill, clip and stroke it.
export function tracePath(g: CanvasRenderingContext2D, cam: ArenaCam, a: Arena, rg: number, t: number): void {
  const { cx, cy, s } = cam;
  g.beginPath();
  if (a.id === 0) ring(g, cx, cy, Math.max(0.1, rg) * s);
  else if (a.id === 1) {
    ring(g, cx, cy, Math.max(0.1, whirlR(rg)) * s);
    ring(g, cx, cy, WHIRL_HOLE * s);
  } else if (a.id === 2) {
    const [l, w] = plusHalf(Math.max(0.1, rg));
    const pts: Array<[number, number]> = [[w, -l], [w, -w], [l, -w], [l, w], [w, w], [w, l], [-w, l], [-w, w], [-l, w], [-l, -w], [-w, -w], [-w, -l]];
    roundedPoly(g, pts.map(([x, y]) => [cx + x * s, cy + y * s] as [number, number]), 0.9 * s);
  } else if (a.id === 3) {
    const [hw, hh] = rapidsHalf(Math.max(0.1, rg));
    g.roundRect(cx - hw * s, cy - hh * s, hw * 2 * s, hh * 2 * s, Math.min(3.2, hh) * s);
  } else if (a.id === 6 || a.id === 7 || a.id === 8) starPath(g, cam, a, rg, t);
  else twin(g, cam, rg, t);
}

function twin(g: CanvasRenderingContext2D, cam: ArenaCam, rg: number, t: number): void {
  const { cx, cy, s } = cam;
  const r = Math.max(0.1, twinR(rg));
  const b = twinBridge(t);
  if (b < 0.05) {
    ring(g, cx - TWIN_C * s, cy, r * s);
    ring(g, cx + TWIN_C * s, cy, r * s);
    return;
  }
  const th = Math.asin(Math.min(1, b / r));
  g.arc(cx - TWIN_C * s, cy, r * s, -th, th, true);
  g.arc(cx + TWIN_C * s, cy, r * s, Math.PI - th, -(Math.PI - th), true);
  g.closePath();
}

function bank(g: CanvasRenderingContext2D, cam: ArenaCam, a: Arena): void {
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  tracePath(g, cam, a, C.R0, 0);
  g.translate(0.25 * cam.s, 0.45 * cam.s);
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 3.9 * cam.s;
  g.stroke();
  g.fill('evenodd');
  g.restore();
  tracePath(g, cam, a, C.R0, 0);
  g.strokeStyle = '#7c6a52';
  g.lineWidth = 3.9 * cam.s;
  g.stroke();
  g.strokeStyle = '#b49d7a';
  g.lineWidth = 3.1 * cam.s;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = Math.max(1, cam.s * 0.07);
  g.stroke();
}

function drain(g: CanvasRenderingContext2D, cam: ArenaCam, a: Arena, look: Look, t: number): void {
  tracePath(g, cam, a, C.R0, 0);
  g.fillStyle = look.deep;
  g.fill('evenodd');
  if (a.id !== 1) return;
  g.save();
  g.translate(cam.cx, cam.cy);
  g.strokeStyle = 'rgba(120,190,230,0.2)';
  g.lineWidth = Math.max(1, cam.s * 0.14);
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const rr = WHIRL_HOLE * (1 - u * 0.9) * cam.s;
      const an = -t * 2.4 + k * 1.57 + u * 5;
      if (i === 0) g.moveTo(Math.cos(an) * rr, Math.sin(an) * rr);
      else g.lineTo(Math.cos(an) * rr, Math.sin(an) * rr);
    }
    g.stroke();
  }
  g.restore();
}

function caustics(g: CanvasRenderingContext2D, cam: ArenaCam, a: Arena, t: number): void {
  const reach = Math.max(a.half[0], a.half[1]) * cam.s;
  g.strokeStyle = 'rgba(255,255,255,0.07)';
  g.lineWidth = Math.max(1, cam.s * 0.1);
  for (let k = 1; k <= 6; k++) {
    g.beginPath();
    g.arc(cam.cx, cam.cy, reach * (k / 6.4 + Math.sin(t * 0.6 + k) * 0.015), 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let k = 0; k < 10; k++) {
    const an = k * 2.399 + t * 0.12;
    const r = reach * (0.12 + ((k * 0.37) % 0.8)) * 0.9;
    g.beginPath();
    g.ellipse(cam.cx + Math.cos(an) * r, cam.cy + Math.sin(an * 1.1) * r, cam.s * (0.9 + Math.sin(t + k) * 0.25), cam.s * 0.45, an, 0, Math.PI * 2);
    g.fill();
  }
}

// Little arrows riding the current, so people can see which way the water pushes before it moves them.
function drift(g: CanvasRenderingContext2D, cam: ArenaCam, dx: number, dy: number, pace: number, t: number): void {
  const len = Math.hypot(dx, dy);
  if (len < 0.2) return;
  const ux = dx / len;
  const uy = dy / len;
  g.save();
  g.translate(cam.cx, cam.cy);
  g.strokeStyle = 'rgba(255,255,255,0.2)';
  g.lineWidth = Math.max(1.5, cam.s * 0.12);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const span = 7;
  for (let gx = -3; gx <= 3; gx++) {
    for (let gy = -2; gy <= 2; gy++) {
      const slide = ((t * pace * Math.min(1, len / 3)) % span + span) % span;
      const px = (gx * span + slide * ux + (gy % 2) * 3.5) * cam.s;
      const py = (gy * 5 + slide * uy) * cam.s;
      g.save();
      g.translate(px, py);
      g.rotate(Math.atan2(uy, ux));
      g.beginPath();
      g.moveTo(-0.5 * cam.s, -0.45 * cam.s);
      g.lineTo(0.35 * cam.s, 0);
      g.lineTo(-0.5 * cam.s, 0.45 * cam.s);
      g.stroke();
      g.restore();
    }
  }
  g.restore();
}

// One row of arrows per stretch of river, each riding the way that row's water runs, so the still middle and the opposite banks can be read.
function lanes(g: CanvasRenderingContext2D, cam: ArenaCam, a: Arena, simT: number, t: number): void {
  g.save();
  g.translate(cam.cx, cam.cy);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(1.5, cam.s * 0.12);
  const span = 6.5;
  for (let row = -3; row <= 3; row++) {
    const y = row * 3.3;
    const f = a.flow(0, y, simT)[0];
    const len = Math.abs(f);
    if (len < 0.6) continue;
    const dir = Math.sign(f);
    g.strokeStyle = `rgba(255,255,255,${Math.min(0.3, 0.06 + len * 0.05)})`;
    const slide = (((t * Math.min(4, len) * 0.9) % span) + span) % span * dir;
    for (let col = -4; col <= 4; col++) {
      const px = (col * span + slide + (row % 2) * 3.2) * cam.s;
      g.save();
      g.translate(px, y * cam.s);
      g.scale(dir, 1);
      g.beginPath();
      g.moveTo(-0.5 * cam.s, -0.45 * cam.s);
      g.lineTo(0.35 * cam.s, 0);
      g.lineTo(-0.5 * cam.s, 0.45 * cam.s);
      g.stroke();
      g.restore();
    }
  }
  g.restore();
}

function swirl(g: CanvasRenderingContext2D, cam: ArenaCam, t: number): void {
  g.save();
  g.translate(cam.cx, cam.cy);
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = Math.max(1.5, cam.s * 0.16);
  g.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    g.beginPath();
    for (let i = 0; i <= 30; i++) {
      const u = i / 30;
      const rr = (WHIRL_HOLE + 0.6 + u * 11) * cam.s;
      const an = t * 0.5 + k * 1.2566 + (1 - u) * 2.2;
      if (i === 0) g.moveTo(Math.cos(an) * rr, Math.sin(an) * rr);
      else g.lineTo(Math.cos(an) * rr, Math.sin(an) * rr);
    }
    g.stroke();
  }
  g.restore();
}

function edgeFoam(g: CanvasRenderingContext2D, cam: ArenaCam, a: Arena, rg: number, t: number, look: Look, shrinking: boolean): void {
  g.save();
  g.lineJoin = 'round';
  tracePath(g, cam, a, rg, t);
  if (shrinking) {
    g.strokeStyle = `rgba(255,120,90,${0.28 + Math.sin(t * 6) * 0.1})`;
    g.lineWidth = Math.max(3, cam.s * 0.7);
    g.stroke();
  }
  g.strokeStyle = `rgba(${look.foam},0.9)`;
  g.lineWidth = Math.max(2, cam.s * 0.22);
  g.stroke();
  g.restore();
}

const ROCK_FILL = ['#8d95a3', '#666d7c'];

function rocks(g: CanvasRenderingContext2D, cam: ArenaCam, a: Arena): void {
  for (const r of a.rocks) {
    const x = cam.cx + r.x * cam.s;
    const y = cam.cy + r.y * cam.s;
    g.fillStyle = 'rgba(2,20,40,0.3)';
    g.beginPath();
    g.ellipse(x + r.r * 0.15 * cam.s, y + r.r * 0.3 * cam.s, r.r * 1.05 * cam.s, r.r * 0.95 * cam.s, 0, 0, Math.PI * 2);
    g.fill();
    const grad = g.createRadialGradient(x - r.r * 0.3 * cam.s, y - r.r * 0.35 * cam.s, r.r * 0.1 * cam.s, x, y, r.r * cam.s);
    grad.addColorStop(0, '#b4bac5');
    grad.addColorStop(1, ROCK_FILL[1]);
    g.fillStyle = grad;
    g.strokeStyle = '#3c4351';
    g.lineWidth = Math.max(1.5, cam.s * 0.12);
    g.beginPath();
    g.arc(x, y, r.r * cam.s, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = Math.max(1.5, cam.s * 0.1);
    g.beginPath();
    g.arc(x, y, r.r * cam.s * 1.18, 0.2, 2.6);
    g.stroke();
  }
}

// The line is the edge as it will be in a few seconds of the round, so its shape takes round time and only the dashes take page time.
export function dashedAhead(g: CanvasRenderingContext2D, cam: ArenaCam, a: Arena, ahead: number, simT: number, t: number): void {
  g.save();
  g.setLineDash([cam.s * 0.5, cam.s * 0.6]);
  g.lineDashOffset = -t * cam.s * 0.6;
  g.strokeStyle = 'rgba(255,255,255,0.32)';
  g.lineWidth = Math.max(1.5, cam.s * 0.08);
  tracePath(g, cam, a, ahead, simT);
  g.stroke();
  g.restore();
}

export interface PondScene { arena: Arena; ring: number; ahead: number; simT: number; t: number; shrinking: boolean; mod: number }

export function drawArena(g: CanvasRenderingContext2D, cam: ArenaCam, sc: PondScene): void {
  const a = sc.arena;
  const look = lookOf(a);
  bank(g, cam, a);
  drain(g, cam, a, look, sc.t);
  g.save();
  tracePath(g, cam, a, sc.ring, sc.simT);
  g.clip('evenodd');
  const reach = Math.max(a.half[0], a.half[1]) * cam.s;
  const w = g.createRadialGradient(cam.cx - reach * 0.25, cam.cy - reach * 0.3, 0, cam.cx, cam.cy, reach);
  w.addColorStop(0, look.water[0]);
  w.addColorStop(0.55, look.water[1]);
  w.addColorStop(1, look.water[2]);
  g.fillStyle = w;
  g.fillRect(cam.cx - reach, cam.cy - reach, reach * 2, reach * 2);
  caustics(g, cam, a, sc.t);
  if (a.id === 1) swirl(g, cam, sc.t);
  if (a.id === 3) drift(g, cam, a.flow(0, 0, sc.simT)[0], 0, 3.2, sc.t);
  if (a.id === 7) lanes(g, cam, a, sc.simT, sc.t);
  if (sc.mod === MOD_GALE) {
    const [wx, wy] = windAt(sc.simT);
    drift(g, cam, wx, wy, 5, sc.t * 1.4);
  }
  g.restore();
  edgeFoam(g, cam, a, sc.ring, sc.simT, look, sc.shrinking);
  if (sc.ahead > 0.5 && sc.ahead < sc.ring - 0.2) dashedAhead(g, cam, a, sc.ahead, sc.simT + 5, sc.t);
  rocks(g, cam, a);
}
