import { lerpAngle } from '../util.ts';
import { lerp } from '../../../../../web-shared/src/util.ts';
import type { Foe } from './foeai.ts';
import { riseOf, ST_RISE, type FoePose } from './foes.ts';
import { quantize } from './pack.ts';

interface Sample extends FoePose { t: number }

const KEEP_MS = 700;

// Where each foe was in the frames the pages were sent, so a shot is tested against what its shooter saw.
export class FoeHistory {
  private readonly samples = new Map<number, Sample[]>();

  clear(): void {
    this.samples.clear();
  }

  record(t: number, foes: Foe[]): void {
    for (const f of foes) {
      const list = this.samples.get(f.id) ?? [];
      this.samples.set(f.id, list);
      list.push({ t, ...quantize({ x: f.body.x, y: f.body.y, z: f.body.z, yaw: f.yaw }), state: f.state, rise: f.state === ST_RISE ? riseOf(f.t) : undefined });
      while (list.length && t - list[0].t > KEEP_MS) list.shift();
    }
    for (const id of [...this.samples.keys()]) if (!foes.some((f) => f.id === id)) this.samples.delete(id);
  }

  // Positions blend between the sent frames; the pose is that of the earlier one, as the pages show it.
  poseAt(f: Foe, at: number, now: number): FoePose {
    const live: Sample = { t: now, x: f.body.x, y: f.body.y, z: f.body.z, yaw: f.yaw, state: f.state, rise: f.state === ST_RISE ? riseOf(f.t) : undefined };
    const h = this.samples.get(f.id) ?? [];
    if (!h.length || at >= now) return live;
    if (at <= h[0].t) return h[0];
    const i = h.findIndex((s) => s.t > at);
    const to = i < 0 ? live : h[i];
    const from = i < 0 ? h[h.length - 1] : h[i - 1];
    const k = (at - from.t) / Math.max(1, to.t - from.t);
    return { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), z: lerp(from.z, to.z, k), yaw: lerpAngle(from.yaw, to.yaw, k), state: from.state, rise: from.rise };
  }
}
