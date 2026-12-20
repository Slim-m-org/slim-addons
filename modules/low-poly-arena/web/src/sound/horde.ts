import type { Spot, Voice } from '../audio.ts';
import { KIND_BLISTER, KIND_BOSS, KIND_BRUTE, KIND_CASTER, KIND_CRAWLER, KIND_SKITTER, KIND_WAILER, ST_CHASE, ST_CLIMB, ST_DYING, ST_RISE, ST_TEAR, ST_WINDUP } from '../survival/foes.ts';
import type { FoeView } from '../survival/mirror.ts';
import type { Surface } from '../surfaces.ts';

// What the director needs of the audio engine, so a test can stand in for it.
export interface Stage {
  voice(name: string, o: { at?: Spot; gain?: number; rate?: number; near?: number; echo?: number; bus?: 'voices' | 'ambience'; delay?: number }): Voice | null;
  readonly position: Spot;
  readonly voicesOpen: boolean;
}

export interface Talk { name: string; rate: number; gain: number }

// Which sound each kind of creature makes when it is just standing in the world.
export const IDLE: Record<number, Talk> = {
  0: { name: 'zm-idle', rate: 1, gain: 1.1 },
  [KIND_SKITTER]: { name: 'zm-run', rate: 1.05, gain: 1 },
  [KIND_BRUTE]: { name: 'zm-brute', rate: 0.85, gain: 1.3 },
  [KIND_CASTER]: { name: 'zm-idle', rate: 1.22, gain: 1 },
  [KIND_BOSS]: { name: 'zm-brute', rate: 0.62, gain: 1.6 },
  [KIND_WAILER]: { name: 'sv-wail', rate: 1, gain: 1.1 },
  [KIND_BLISTER]: { name: 'zm-gurgle', rate: 0.9, gain: 1.2 },
  [KIND_CRAWLER]: { name: 'zm-crawl', rate: 1, gain: 1 },
};

// How a death sounds, by kind: smaller things higher, big things slower.
export const DEATH_RATE: Record<number, number> = { 0: 1, [KIND_SKITTER]: 1.28, [KIND_BRUTE]: 0.72, [KIND_CASTER]: 1.12, [KIND_BOSS]: 0.55, [KIND_BLISTER]: 0.9, [KIND_CRAWLER]: 1.18 };

export const MAX_TALKERS = 6;
export const HEARING = 42;
const FEET = 3;

interface Track { next: number; voice: Voice | null; ends: number; hp: number; step: number; scratch: number; breath: number; pain: number; rising: boolean; dist: number; pos: Spot }

export class Horde {
  private readonly tracks = new Map<number, Track>();
  private clock = 0;

  constructor(private readonly stage: Stage, private readonly surfaceAt: (x: number, y: number, z: number) => Surface, private readonly rnd: () => number = Math.random) {}

  get talking(): number {
    let n = 0;
    for (const t of this.tracks.values()) if (t.voice && t.ends > this.clock) n++;
    return n;
  }

  private spot(f: FoeView): Spot {
    return [f.x, f.y + (f.kind === KIND_CRAWLER || f.kind === KIND_SKITTER ? 0.5 : 1.4), f.z];
  }

  private dist(f: { x: number; y: number; z: number }): number {
    const e = this.stage.position;
    return Math.hypot(f.x - e[0], f.y - e[1], f.z - e[2]);
  }

  private between(a: number, b: number): number {
    return a + this.rnd() * (b - a);
  }

  // Called every frame with the foes as drawn.
  update(foes: FoeView[], dt: number): void {
    this.clock += dt;
    const seen = new Set<number>();
    const near = foes.map((f) => ({ f, d: this.dist(f) })).filter((q) => q.d < HEARING).sort((a, b) => a.d - b.d);
    for (const f of foes) seen.add(f.id);
    for (const [id, t] of this.tracks) {
      if (seen.has(id)) continue;
      t.voice?.stop(0.05);
      this.tracks.delete(id);
    }
    near.forEach((q, rank) => this.tend(q.f, q.d, rank, dt));
    for (const f of foes) if (!near.some((q) => q.f === f)) this.tracks.get(f.id)?.voice?.stop(0.1);
  }

  private track(f: FoeView): Track {
    let t = this.tracks.get(f.id);
    if (!t) {
      t = { next: this.between(0.4, 5), voice: null, ends: 0, hp: f.hp, step: 0, scratch: 1, breath: 2, pain: 0, rising: false, dist: 99, pos: [f.x, f.y, f.z] };
      this.tracks.set(f.id, t);
    }
    return t;
  }

  private tend(f: FoeView, d: number, rank: number, dt: number): void {
    const t = this.track(f);
    t.dist = d;
    t.pos = [f.x, f.y, f.z];
    if (f.state === ST_DYING) {
      t.voice?.stop(0.04);
      t.voice = null;
      t.hp = f.hp;
      return;
    }
    if (!this.stage.voicesOpen) {
      t.voice = null;
      return;
    }
    if (f.state === ST_RISE) {
      this.digging(f, t, dt);
      t.hp = f.hp;
      return;
    }
    if (t.rising) this.emerged(f, t);
    if (t.hp - f.hp > 0.04 && t.pain <= this.clock && this.rnd() < 0.5) this.hurt(f, t);
    t.hp = f.hp;
    t.next -= dt;
    if (t.next <= 0) this.talk(f, t, rank);
    this.feet(f, t, d, rank, dt);
    this.noises(f, t, dt);
  }

  // Claws in earth while a foe is still under it, with a dull knock now and then.
  private digging(f: FoeView, t: Track, dt: number): void {
    t.rising = true;
    t.scratch -= dt;
    if (t.scratch > 0) return;
    t.scratch = this.between(0.55, 1.1);
    const at: Spot = [f.x, 0.1, f.z];
    this.stage.voice('zm-crawl', { at, gain: 0.8, rate: 0.8, near: 4, bus: 'voices', echo: 0.3 });
    if (this.rnd() < 0.5) this.stage.voice('sv-thud', { at, gain: 0.5, rate: 0.7, near: 4, bus: 'voices', echo: 0.2 });
  }

  // The moment its arms are free: earth giving way, then the first breath.
  private emerged(f: FoeView, t: Track): void {
    t.rising = false;
    t.next = this.between(0.6, 1.4);
    const at: Spot = [f.x, 0.1, f.z];
    this.stage.voice('sv-thud', { at, gain: 0.9, rate: 0.6, near: 5, bus: 'voices', echo: 0.2 });
    this.stage.voice('zm-breath', { at: this.spot(f), gain: 0.9, near: 4, bus: 'voices', echo: 0.3 });
  }

  private talk(f: FoeView, t: Track, rank: number): void {
    const chasing = f.state === ST_CHASE || f.state === ST_WINDUP;
    t.next = chasing ? this.between(2.2, 5.5) : this.between(4.5, 10);
    if (f.kind === KIND_BOSS) t.next *= 1.6;
    const busy = this.talking;
    // The nearest speak first: a far creature waits its turn while the cap is full.
    if (rank >= MAX_TALKERS || (busy >= MAX_TALKERS && rank > 2)) {
      t.next = this.between(0.8, 2);
      return;
    }
    if (busy >= MAX_TALKERS && !this.evictFarther(t.dist)) return;
    const say = IDLE[f.kind] ?? IDLE[0];
    const v = this.stage.voice(say.name, { at: this.spot(f), gain: say.gain, rate: say.rate * this.between(0.94, 1.08), near: f.kind === KIND_BOSS ? 12 : 5, bus: 'voices', echo: 0.3 });
    if (!v) return;
    t.voice = v;
    t.ends = this.clock + 2.2;
  }

  private evictFarther(d: number): boolean {
    let far: Track | null = null;
    for (const o of this.tracks.values()) if (o.voice && o.ends > this.clock && o.dist > d && (!far || o.dist > far.dist)) far = o;
    if (!far) return false;
    far.voice?.stop(0.12);
    far.voice = null;
    return true;
  }

  private hurt(f: FoeView, t: Track): void {
    t.pain = this.clock + 0.9;
    t.voice?.stop(0.03);
    t.voice = this.stage.voice(f.kind === KIND_WAILER ? 'sv-wail' : 'zm-pain', { at: this.spot(f), gain: 1.1, rate: DEATH_RATE[f.kind] ?? 1, near: 5, bus: 'voices', echo: 0.25 });
    t.ends = this.clock + 0.6;
    t.next = Math.max(t.next, 1.2);
  }

  // Bare feet on the ground, wet breath behind a board, claws on the roof.
  private feet(f: FoeView, t: Track, d: number, rank: number, dt: number): void {
    if (rank > 3 || d > 15 || f.kind === KIND_CRAWLER || f.state === ST_TEAR || f.state === ST_CLIMB || f.y > FEET) return;
    t.step -= dt * Math.max(0.4, f.speed) * (f.kind === KIND_SKITTER ? 2.6 : 1.5);
    if (t.step > 0) return;
    t.step = this.between(0.5, 0.65);
    const s = this.surfaceAt(f.x, f.y, f.z);
    const heavy = f.kind === KIND_BRUTE || f.kind === KIND_BOSS;
    this.stage.voice(`step-${s === 'water' || s === 'metal' ? 'stone' : s}`, { at: [f.x, f.y + 0.1, f.z], gain: heavy ? 1.3 : 0.8, rate: heavy ? 0.62 : f.kind === KIND_SKITTER ? 1.2 : 0.9, near: 4, bus: 'voices', echo: 0.1 });
  }

  private noises(f: FoeView, t: Track, dt: number): void {
    if (f.state === ST_TEAR) {
      t.breath -= dt;
      if (t.breath <= 0) {
        t.breath = this.between(2.5, 5);
        this.stage.voice('zm-breath', { at: this.spot(f), gain: 0.7, near: 3, bus: 'voices', echo: 0.2 });
      }
    }
    if (f.y > FEET + 0.5 || f.state === ST_CLIMB) {
      t.scratch -= dt;
      if (t.scratch <= 0) {
        t.scratch = this.between(1.1, 2.6);
        this.stage.voice('zm-crawl', { at: [f.x, f.y + 0.2, f.z], gain: 0.9, near: 4, bus: 'voices', echo: 0.4 });
      }
    }
  }

  // The moment of a death: the voice already in its throat ends, then the breath and the fall.
  died(kind: number, at: Spot): void {
    let best: Track | null = null;
    for (const o of this.tracks.values()) {
      const gap = Math.hypot(o.pos[0] - at[0], o.pos[2] - at[2]);
      if (o.voice && gap < 3 && (!best || gap < Math.hypot(best.pos[0] - at[0], best.pos[2] - at[2]))) best = o;
    }
    best?.voice?.stop(0.03);
    if (best) best.voice = null;
    if (!this.stage.voicesOpen) return;
    const rate = DEATH_RATE[kind] ?? 1;
    if (kind === KIND_WAILER) this.stage.voice('sv-wail', { at, gain: 0.9, rate: 0.8, near: 6, bus: 'voices' });
    else if (kind !== KIND_BLISTER) this.stage.voice('zm-die', { at, gain: 1.25, rate, near: 5, bus: 'voices', echo: 0.3 });
    this.stage.voice('sv-thud', { at: [at[0], 0.2, at[2]], gain: kind === KIND_BRUTE || kind === KIND_BOSS ? 1.2 : 0.7, rate: rate * 0.9, near: 5, delay: 0.3 + this.rnd() * 0.3, bus: 'voices', echo: 0.2 });
  }
}
