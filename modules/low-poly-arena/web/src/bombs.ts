import { eyeHeight, lineOfSight } from './combat.ts';
import type { HostEnt } from './host.ts';
import { blastAt, blastDamage, exposure, fly, MAX_THROW_SPEED, THROW_GAP_MS, type Flight, type GrenadeThrow } from './grenades.ts';
import type { ThrowRec } from './wire.ts';
import type { World } from './world.ts';

// How far from the thrower's eye a claimed throw may start.
const ORIGIN_REACH = 1.6;
const SEEN = 24;

interface Live { by: HostEnt; flight: Flight; at: number }

export interface BombHost {
  now(): number;
  world(): World;
  open(): boolean;
  ents(): Iterable<HostEnt>;
  hurt(victim: HostEnt, amount: number, by: HostEnt, x: number, z: number): void;
  // What else the mode has for the blast to reach; true when it must not reach players at all.
  blast(by: HostEnt, at: [number, number, number]): boolean;
}

// The host's grenades: it accepts a throw, owns the fuse, and decides who the blast reaches.
export class Bombs {
  private live: Live[] = [];
  private fresh: ThrowRec[] = [];

  constructor(private readonly host: BombHost) {}

  clear(): void {
    this.live = [];
    this.fresh = [];
  }

  // A claim from a page: only a live player with one left, not too often, starting at their hands, not too fast.
  claim(ent: HostEnt, th: GrenadeThrow): boolean {
    const t = this.host.now();
    if (!ent.alive || !this.host.open() || ent.nades <= 0 || t - ent.lastThrow < THROW_GAP_MS || ent.seenThrows.includes(th.n)) return false;
    ent.seenThrows.push(th.n);
    if (ent.seenThrows.length > SEEN) ent.seenThrows.shift();
    const speed = Math.hypot(th.v[0], th.v[1], th.v[2]) / 100;
    const eye = [ent.body.x, ent.body.y + eyeHeight(ent.body.crouch), ent.body.z];
    const o = [th.o[0] / 100, th.o[1] / 100, th.o[2] / 100];
    if (speed > MAX_THROW_SPEED || Math.hypot(o[0] - eye[0], o[1] - eye[1], o[2] - eye[2]) > ORIGIN_REACH) return false;
    const inside = !lineOfSight(this.host.world(), eye[0], eye[1], eye[2], o[0], o[1], o[2]);
    this.launch(ent, inside ? { ...th, o: [Math.round(eye[0] * 100), Math.round(eye[1] * 100), Math.round(eye[2] * 100)] } : th);
    return true;
  }

  launch(ent: HostEnt, th: GrenadeThrow): void {
    const t = this.host.now();
    ent.nades--;
    ent.lastThrow = t;
    const flight = fly(this.host.world(), th);
    this.live.push({ by: ent, flight, at: t + (flight.steps * 1000) / 60 });
    this.fresh.push({ slot: ent.slot, th, t });
  }

  // A grenade already flying when the host changed: the new host keeps its fuse and its blast.
  adopt(ent: HostEnt, th: GrenadeThrow, leftMs: number): void {
    const flight = fly(this.host.world(), th);
    this.live.push({ by: ent, flight, at: this.host.now() + leftMs });
  }

  take(): ThrowRec[] {
    return this.fresh.splice(0, 12);
  }

  step(): void {
    if (this.live.length === 0) return;
    const t = this.host.now();
    const due = this.live.filter((g) => t >= g.at);
    if (due.length === 0) return;
    this.live = this.live.filter((g) => t < g.at);
    for (const g of due) this.blast(g);
  }

  private blast(g: Live): void {
    const [bx, by, bz] = blastAt(g.flight);
    const world = this.host.world();
    const members = [...this.host.ents()];
    if (!members.includes(g.by) || this.host.blast(g.by, [bx, by, bz])) return;
    for (const e of members) {
      if (!e.alive || e.waiting || e.queued) continue;
      const top = e.body.y + (e.body.crouch ? 1.05 : 1.55);
      const dist = Math.hypot(bx - e.body.x, by - Math.max(e.body.y + 0.25, Math.min(top, by)), bz - e.body.z);
      const base = blastDamage(dist);
      if (base <= 0) continue;
      const seen = exposure(world, bx, by + 0.2, bz, e.body.x, e.body.y, e.body.z, e.body.crouch);
      if (seen > 0) this.host.hurt(e, base * (0.4 + 0.6 * seen), g.by, bx, bz);
    }
  }
}
