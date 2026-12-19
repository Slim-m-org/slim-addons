import { MAX_RACERS, PHASE_COUNTDOWN, PHASE_LOBBY } from './consts.ts';
import type { Driver } from './driver.ts';
import type { Track as Interp, Pose } from './interp.ts';
import { DRIFT_T1, DRIFT_T2, SPIN_S } from './kart.ts';
import { isComet } from './items.ts';
import type { Near, Track } from './track.ts';
import { clamp } from '../../../../web-shared/src/util.ts';
import { FLAG_BOOST, FLAG_COMET, FLAG_DRIFT_L, FLAG_DRIFT_R, FLAG_SHIELD, FLAG_SPIN, type KartRec, type MetaMsg } from './wire.ts';

export interface KartView {
  slot: number;
  id: string;
  name: string;
  color: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  pitch: number;
  speed: number;
  flags: number;
  me: boolean;
  bot: boolean;
  steer: number;
  wheel: number;
  // 0..1 through a spin-out, or -1 when not spinning.
  spin: number;
  drift: number;
  driftLevel: number;
  boost: boolean;
  comet: boolean;
  shield: boolean;
  parked: boolean;
}

interface Vis { hint: number; lastYaw: number; steer: number; wheel: number; spinAt: number; wasSpin: boolean; pitch: number; y: number }
export const GRID_FIRST = 7;
export const GRID_ROW = 8.5;

// What a KartViews needs to know about the session it draws.
export interface ViewHost {
  meta(): MetaMsg | null;
  phase(): number;
  track(): Track;
  driver(): Driver;
  mySlot(): number;
  selfId(): string;
  placed(): boolean;
  interp(slot: number): Interp | undefined;
  rec(slot: number): KartRec | undefined;
  now(): number;
}

// Turns the session's racers into the poses the scene draws, smoothing the remote ones.
export class KartViews {
  private readonly vis = new Map<number, Vis>();
  private readonly sink: Pose = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  private readonly near = {} as Near;

  constructor(private readonly host: ViewHost) {}

  clear(): void {
    this.vis.clear();
  }

  views(alpha: number): KartView[] {
    const h = this.host;
    const now = h.now();
    const m = h.meta();
    const out: KartView[] = [];
    if (!m) return out;
    if (h.phase() === PHASE_LOBBY) return this.lobbyViews(m);
    for (const r of m.racers) {
      const me = r.slot === h.mySlot();
      const rec = h.rec(r.slot);
      let vis = this.vis.get(r.slot);
      if (!vis) this.vis.set(r.slot, (vis = { hint: 0, lastYaw: 0, steer: 0, wheel: 0, spinAt: -1e9, wasSpin: false, pitch: 0, y: 0 }));
      let x: number;
      let z: number;
      let yaw: number;
      let speed: number;
      let flags = rec?.flags ?? 0;
      let y: number;
      let pitch: number;
      let steer: number;
      let spin = -1;
      let wheel: number;
      let drift: number;
      let boost: boolean;
      let comet: boolean;
      let shield: boolean;
      if (me && h.placed()) {
        const d = h.driver().alpha(alpha);
        const k = h.driver().k;
        x = d.x; z = d.z; yaw = d.yaw; y = d.y; pitch = k.pitch; steer = k.steerV; speed = Math.hypot(k.vx, k.vz) * Math.sign(k.vx * Math.sin(k.yaw) + k.vz * Math.cos(k.yaw) || 1);
        wheel = k.wheel; drift = k.drift; boost = k.boostT > 0; comet = isComet(k); shield = k.shieldT > 0;
        if (k.spinT > 0) spin = 1 - k.spinT / SPIN_S;
      } else {
        const t = h.interp(r.slot);
        if (t && t.sample(now, this.sink)) {
          x = this.sink.x; z = this.sink.z; yaw = this.sink.yaw; speed = Math.hypot(this.sink.vx, this.sink.vz);
        } else {
          const g = this.gridPose(r.grid);
          x = g.x; z = g.z; yaw = g.yaw; speed = 0;
        }
        h.track().nearest(x, z, vis.hint, this.near);
        vis.hint = this.near.i;
        const hi = (this.near.i + 1) % h.track().n;
        y = this.near.y;
        pitch = Math.atan(((h.track().py[hi] - h.track().py[this.near.i]) / h.track().step) * (this.near.tx * Math.sin(yaw) + this.near.tz * Math.cos(yaw)));
        const dy = Math.atan2(Math.sin(yaw - vis.lastYaw), Math.cos(yaw - vis.lastYaw));
        vis.steer += (clamp(-dy * 22, -1, 1) - vis.steer) * 0.25;
        vis.lastYaw = yaw;
        steer = vis.steer;
        vis.wheel += speed * 0.016;
        wheel = vis.wheel;
        const sp = (flags & FLAG_SPIN) !== 0;
        if (sp && !vis.wasSpin) vis.spinAt = now;
        vis.wasSpin = sp;
        if (sp && now - vis.spinAt < SPIN_S * 1000) spin = (now - vis.spinAt) / (SPIN_S * 1000);
        drift = flags & FLAG_DRIFT_L ? -1 : flags & FLAG_DRIFT_R ? 1 : 0;
        boost = (flags & FLAG_BOOST) !== 0;
        comet = (flags & FLAG_COMET) !== 0;
        shield = (flags & FLAG_SHIELD) !== 0;
      }
      out.push({
        slot: r.slot, id: r.id, name: r.name, color: r.color, x, z, y, yaw, pitch, speed, flags, me, bot: r.bot, steer, wheel, spin, drift,
        driftLevel: me ? this.localDriftLevel() : drift !== 0 ? 1 : 0, boost, comet, shield, parked: h.phase() === PHASE_COUNTDOWN && !me,
      });
    }
    return out;
  }

  private localDriftLevel(): number {
    const k = this.host.driver().k;
    return k.drift === 0 ? 0 : k.driftT >= DRIFT_T2 ? 3 : k.driftT >= DRIFT_T1 ? 2 : 1;
  }

  gridPose(grid: number): { x: number; z: number; yaw: number; y: number } {
    const s = -(GRID_FIRST + GRID_ROW * Math.floor(grid / 2));
    return this.host.track().at(s, grid % 2 === 0 ? -3.2 : 3.2);
  }

  private lobbyViews(m: MetaMsg): KartView[] {
    const out: KartView[] = [];
    const bots = Math.max(0, [0, 4, 8][m.bots] - m.people.length);
    const total = Math.min(MAX_RACERS, m.people.length + bots);
    const used = new Set(m.people.map((p) => p.color));
    const free = [...new Array(MAX_RACERS).keys()].filter((c) => !used.has(c));
    for (let i = 0; i < total; i++) {
      const p = m.people[i];
      const g = this.gridPose(i);
      out.push({
        slot: i, id: p?.id ?? `bot-${i}`, name: p ? p.name : 'Bot', color: p ? p.color : free[(i - m.people.length) % Math.max(1, free.length)] ?? 0, x: g.x, z: g.z, y: g.y, yaw: g.yaw, pitch: 0, speed: 0, flags: 0,
        me: p?.id === this.host.selfId(), bot: !p, steer: 0, wheel: 0, spin: -1, drift: 0, driftLevel: 0, boost: false, comet: false, shield: false, parked: true,
      });
    }
    return out;
  }
}
