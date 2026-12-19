import { INTERP_DELAY_MS } from './consts.ts';
import { lerpAngle } from './util.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface Pose { x: number; z: number; yaw: number; vx: number; vz: number }
interface Snap extends Pose { at: number }

const KEEP = 12;
const EXTRAPOLATE_MS = 280;

// A short history of where another kart was, drawn a little in the past so it moves smoothly between updates.
export class Track {
  private readonly snaps: Snap[] = [];

  push(at: number, p: Pose): void {
    const last = this.snaps[this.snaps.length - 1];
    if (last && at <= last.at) return;
    this.snaps.push({ at, x: p.x, z: p.z, yaw: p.yaw, vx: p.vx, vz: p.vz });
    if (this.snaps.length > KEEP) this.snaps.shift();
  }

  get count(): number {
    return this.snaps.length;
  }

  clear(): void {
    this.snaps.length = 0;
  }

  latest(): Pose | null {
    return this.snaps[this.snaps.length - 1] ?? null;
  }

  sample(now: number, out: Pose, delay = INTERP_DELAY_MS): boolean {
    const n = this.snaps.length;
    if (n === 0) return false;
    const t = now - delay;
    const first = this.snaps[0];
    const last = this.snaps[n - 1];
    if (t <= first.at) {
      Object.assign(out, { x: first.x, z: first.z, yaw: first.yaw, vx: first.vx, vz: first.vz });
      return true;
    }
    if (t >= last.at) {
      const ahead = clamp(t - last.at, 0, EXTRAPOLATE_MS) / 1000;
      Object.assign(out, { x: last.x + last.vx * ahead, z: last.z + last.vz * ahead, yaw: last.yaw, vx: last.vx, vz: last.vz });
      return true;
    }
    for (let i = n - 1; i > 0; i--) {
      const b = this.snaps[i];
      const a = this.snaps[i - 1];
      if (t >= a.at) {
        const u = (t - a.at) / (b.at - a.at);
        out.x = a.x + (b.x - a.x) * u;
        out.z = a.z + (b.z - a.z) * u;
        out.yaw = lerpAngle(a.yaw, b.yaw, u);
        out.vx = a.vx + (b.vx - a.vx) * u;
        out.vz = a.vz + (b.vz - a.vz) * u;
        return true;
      }
    }
    return false;
  }
}
