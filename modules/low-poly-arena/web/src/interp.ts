import { EXTRAPOLATE_MS } from './consts.ts';
import { FLAG_ALIVE, FLAG_WATCH, FLAG_BOT, FLAG_CROUCH, FLAG_GROUND, FLAG_PROTECT, FLAG_QUEUE, FLAG_RELOAD, FLAG_SCOPE, FLAG_ZIP, type EntRec } from './wire.ts';
import { lerpAngle } from './util.ts';
import { lerp } from '../../../../web-shared/src/util.ts';

interface Sample { t: number; x: number; y: number; z: number; yaw: number; pitch: number; flags: number; phase: number }

export interface ViewEnt {
  slot: number;
  name: string;
  bot: boolean;
  x: number; y: number; z: number;
  yaw: number; pitch: number;
  speed: number;
  phase: number;
  alive: boolean;
  watching: boolean;
  scoped: boolean;
  crouch: boolean;
  ground: boolean;
  protect: boolean;
  reloading: boolean;
  // Hanging from a zipline.
  zip?: boolean;
  hp: number;
  weapon: number;
  kills: number;
  deaths: number;
  lastShotAt: number;
  // When the last swing began and how many there have been, so a blade can alternate sides.
  meleeAt: number;
  swings: number;
}

export class Track {
  samples: Sample[] = [];
  rec: EntRec;
  lastShotAt = -1e9;
  meleeAt = -1e9;
  swings = 0;

  constructor(rec: EntRec) {
    this.rec = rec;
  }

  swung(time: number): void {
    this.meleeAt = time;
    this.swings++;
  }

  push(t: number, rec: EntRec): void {
    const teleported = rec.rc !== this.rec.rc;
    this.rec = rec;
    // A teleport (respawn) must not slide: start a fresh run of samples there.
    if (teleported) this.samples = [];
    const last = this.samples[this.samples.length - 1];
    if (last && t <= last.t) return;
    this.samples.push({ t, x: rec.x / 100, y: rec.y / 100, z: rec.z / 100, yaw: rec.yaw / 1000, pitch: rec.pitch / 1000, flags: rec.flags, phase: rec.ph / 100 });
    while (this.samples.length > 3 && t - this.samples[1].t > 1500) this.samples.shift();
  }

  at(t: number): Sample & { speed: number } | null {
    const s = this.samples;
    if (!s.length) return null;
    if (t <= s[0].t) return { ...s[0], speed: 0 };
    const last = s[s.length - 1];
    if (t >= last.t) {
      const prev = s.length > 1 ? s[s.length - 2] : last;
      const span = Math.max(1, last.t - prev.t);
      const vx = (last.x - prev.x) / span;
      const vz = (last.z - prev.z) / span;
      const dt = Math.min(t - last.t, EXTRAPOLATE_MS);
      const moving = Math.hypot(vx, vz) * 1000;
      const fade = t - last.t > EXTRAPOLATE_MS ? 0 : 1;
      return { ...last, x: last.x + vx * dt, z: last.z + vz * dt, speed: moving * fade };
    }
    let i = 1;
    while (s[i].t < t) i++;
    const a = s[i - 1];
    const b = s[i];
    const f = (t - a.t) / Math.max(1, b.t - a.t);
    return {
      t, flags: a.flags, phase: lerpAngle(a.phase, b.phase, f), x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), z: lerp(a.z, b.z, f), yaw: lerpAngle(a.yaw, b.yaw, f), pitch: lerp(a.pitch, b.pitch, f),
      speed: (Math.hypot(b.x - a.x, b.z - a.z) / Math.max(1, b.t - a.t)) * 1000,
    };
  }

  view(t: number, name: string): ViewEnt | null {
    const p = this.at(t);
    if (!p) return null;
    const r = this.rec;
    // The pose belongs to the moment shown, not to the newest message, or a crouch would run ahead of the body.
    const f = p.flags;
    return {
      slot: r.slot, name, bot: (r.flags & FLAG_BOT) !== 0,
      x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, speed: p.speed, phase: p.phase,
      alive: (r.flags & FLAG_ALIVE) !== 0, watching: (r.flags & (FLAG_WATCH | FLAG_QUEUE)) !== 0, scoped: (f & FLAG_SCOPE) !== 0, crouch: (f & FLAG_CROUCH) !== 0, ground: (f & FLAG_GROUND) !== 0,
      protect: (r.flags & FLAG_PROTECT) !== 0, reloading: (f & FLAG_RELOAD) !== 0, zip: (r.flags & FLAG_ZIP) !== 0,
      hp: r.hp, weapon: r.w, kills: r.kills, deaths: r.deaths, lastShotAt: this.lastShotAt, meleeAt: this.meleeAt, swings: this.swings,
    };
  }
}
