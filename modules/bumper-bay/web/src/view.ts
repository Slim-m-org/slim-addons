import { clamp, lerp, lerpAngle } from './util.ts';
import type { Boat, Ev, Pad, Pickup } from './sim.ts';
import type { Snap, StateMsg } from './wire.ts';

export interface Frame {
  boats: Boat[];
  ring: number;
  pickups: Pickup[];
  pads: Pad[];
  ph: number;
  pt: number;
  simT: number;
}

const KEEP = 30;
const EXTRAPOLATE_MAX = 0.12;

// What a player who is not the host sees: the host's snapshots, played back a moment late so motion is smooth.
export class View {
  st: StateMsg | null = null;
  last: Snap | null = null;
  ep = 0;
  private buf: Snap[] = [];
  private arrived: number[] = [];
  private offset = Number.NaN;

  reset(): void {
    this.st = null;
    this.last = null;
    this.ep = 0;
    this.buf = [];
    this.arrived = [];
    this.offset = Number.NaN;
  }

  private adopt(ep: number): void {
    if (ep <= this.ep) return;
    this.ep = ep;
    this.buf = [];
    this.arrived = [];
    this.offset = Number.NaN;
    this.last = null;
  }

  onState(st: StateMsg): boolean {
    if (st.ep < this.ep) return false;
    this.adopt(st.ep);
    this.st = st;
    return true;
  }

  // Returns the events to play, or null when the snapshot is stale.
  onSnap(s: Snap, nowMs: number): Ev[] | null {
    if (s.ep < this.ep) return null;
    this.adopt(s.ep);
    if (this.last && s.n <= this.last.n) return null;
    this.last = s;
    this.buf.push(s);
    this.arrived.push(nowMs);
    if (this.buf.length > KEEP) { this.buf.shift(); this.arrived.shift(); }
    const gap = nowMs - s.t * 1000;
    this.offset = Number.isNaN(this.offset) ? gap : gap < this.offset ? gap : this.offset + (gap - this.offset) * 0.02;
    return s.events;
  }

  frame(nowMs: number, delayMs: number): Frame | null {
    const buf = this.buf;
    if (buf.length === 0) return null;
    const rt = (nowMs - this.offset - delayMs) / 1000;
    const newest = buf[buf.length - 1];
    if (rt <= buf[0].t) return toFrame(buf[0], buf[0].boats, buf[0].ring);
    if (rt >= newest.t) return extrapolated(newest, rt - newest.t);
    let i = buf.length - 2;
    while (i > 0 && buf[i].t > rt) i--;
    const a = buf[i];
    const b = buf[i + 1];
    const k = clamp((rt - a.t) / Math.max(1e-6, b.t - a.t), 0, 1);
    const prior = new Map(a.boats.map((x) => [x.slot, x]));
    const boats = b.boats.map((nb) => {
      const pb = prior.get(nb.slot);
      if (!pb) return nb;
      return { ...nb, x: lerp(pb.x, nb.x, k), y: lerp(pb.y, nb.y, k), vx: lerp(pb.vx, nb.vx, k), vy: lerp(pb.vy, nb.vy, k), ang: lerpAngle(pb.ang, nb.ang, k) };
    });
    return toFrame(b, boats, lerp(a.ring, b.ring, k));
  }
}

function toFrame(s: Snap, boats: Boat[], ring: number): Frame {
  return { boats, ring, pickups: s.pickups, pads: s.pads, ph: s.ph, pt: s.pt, simT: s.simT };
}

function extrapolated(s: Snap, ahead: number): Frame {
  const dt = clamp(ahead, 0, EXTRAPOLATE_MAX);
  const boats = s.boats.map((b) => (b.alive || b.sink > 0 ? { ...b, x: b.x + b.vx * dt, y: b.y + b.vy * dt } : b));
  return toFrame(s, boats, s.ring);
}
