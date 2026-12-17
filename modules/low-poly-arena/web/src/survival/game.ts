import { damageAt, WEAPONS } from '../combat.ts';
import { MAX_HP } from '../consts.ts';
import type { Host, HostEnt } from '../host.ts';
import { newBody } from '../physics.ts';
import { lerp, lerpAngle } from '../util.ts';
import type { StateMsg } from '../wire.ts';
import { makeFoe, stepFoe, type Foe, type FoeCtx, type Target } from './foeai.ts';
import { FOES, growth, rayFoe, ST_CHASE, ST_CLIMB, ST_DYING, ST_TEAR, ST_WALK, type FoePose } from './foes.ts';
import { BOARDS, DOORS, OPENINGS, spawnSpots } from './layout.ts';
import { stationNav, type GateView } from './nav.ts';
import { PHASE_ON, PHASE_OVER, PHASE_PREP, quantize, type FoeRec, type SvFrame, type SvSave } from './pack.ts';
import { buyDoor, buyStation, newPlayer, repairGap, reviveSeconds, type Pl } from './shop.ts';
import { pickUse, type UseState } from './use.ts';
import { BREAK_MS, FIRST_PREP_MS, HIT_POINTS, REPAIR_POINTS, killBonus, maxAlive, planWave, queueOf, spawnGap, START_POINTS } from './waves.ts';

interface Sample { t: number; x: number; y: number; z: number; yaw: number; state: number }
const HIST_MS = 700;
const DEATH_MS = 500;
const REGEN_DELAY = 4;
const DOWN_SECONDS = 30;

// The whole of one run, on the host: waves, foes, boards, doors, and what each player has and has done.
export class SurvivalGame {
  wave = 0;
  phase = PHASE_PREP;
  breakMs = FIRST_PREP_MS;
  queue: number[] = [];
  foes: Foe[] = [];
  boards: number[] = OPENINGS.map(() => BOARDS);
  doors = 0;
  kills = 0;
  earned = 0;
  readonly players = new Map<number, Pl>();
  private hist = new Map<number, Sample[]>();
  private spawnIn = 0;
  private seq = 0;
  private over = false;
  private shot = new Map<number, { foe: Foe; dmg: number; weak: boolean }>();
  private rnd: () => number;

  constructor(private readonly host: Host) {
    this.rnd = host.random;
  }

  reset(): void {
    this.wave = 0;
    this.phase = PHASE_PREP;
    this.breakMs = FIRST_PREP_MS;
    this.queue = [];
    this.foes = [];
    this.boards = OPENINGS.map(() => BOARDS);
    this.doors = 0;
    this.kills = 0;
    this.earned = 0;
    this.players.clear();
    this.hist.clear();
    this.spawnIn = 0;
    this.over = false;
    this.shot.clear();
    this.sync();
  }

  get gates(): GateView {
    return { open: (g) => (g < DOORS.length ? (this.doors & (1 << g)) !== 0 : this.boards[g - DOORS.length] <= 0) };
  }

  private seated(): HostEnt[] {
    return this.host.humans().filter((e) => !e.waiting && !e.queued);
  }

  // Players enter with a little money the moment they are seated, and leave the books when they leave.
  private sync(): void {
    const seated = this.seated();
    for (const e of seated) if (!this.players.has(e.slot)) this.players.set(e.slot, newPlayer(e.slot, START_POINTS));
    for (const slot of [...this.players.keys()]) if (!seated.some((e) => e.slot === slot)) this.players.delete(slot);
    this.host.world.live?.apply(this.doors, this.boards);
  }

  onState(ent: HostEnt, msg: StateMsg): void {
    const p = this.players.get(ent.slot);
    if (p) p.use = msg.v === 1;
  }

  private useState(): UseState {
    const downed = [...this.players.values()].filter((p) => p.st === 1).map((p) => {
      const e = this.host.ents.get(p.slot);
      return { slot: p.slot, x: e?.body.x ?? 0, z: e?.body.z ?? 0 };
    });
    return { boards: this.boards, doors: this.doors, downed };
  }

  step(dt: number): void {
    const host = this.host;
    if (host.phase === 0) host.clockMs = 3000000;
    this.sync();
    if (host.phase === 1) {
      this.foes = [];
      this.hist.clear();
      return;
    }
    if (this.players.size === 0) return;
    this.stepPlayers(dt);
    this.stepWaves(dt);
    this.stepFoes(dt);
    if (!this.over && [...this.players.values()].every((p) => p.st !== 0)) {
      this.over = true;
      host.endRound();
    }
  }

  private stepPlayers(dt: number): void {
    const state = this.useState();
    const helped = new Set<number>();
    for (const p of this.players.values()) {
      const ent = this.host.ents.get(p.slot);
      if (!ent) continue;
      p.lastHurt += dt;
      if (p.st === 1) {
        p.down -= dt;
        if (p.down <= 0) {
          p.st = 2;
          p.prog = 0;
        }
        continue;
      }
      if (p.st === 2) continue;
      if (ent.hp < MAX_HP && p.lastHurt > REGEN_DELAY) ent.hp = Math.min(MAX_HP, ent.hp + 28 * dt);
      const target = pickUse(ent.body.x, ent.body.z, state);
      const edge = p.use && !p.usePrev;
      p.usePrev = p.use;
      if (!p.use) p.repair = 0;
      if (!target || !p.use) continue;
      if (target.kind === 'revive') {
        const other = this.players.get(target.slot);
        if (!other) continue;
        helped.add(other.slot);
        other.prog += dt / reviveSeconds(p);
        if (other.prog >= 1) this.revive(other);
      } else if (target.kind === 'door' && edge) {
        const door = DOORS[target.id];
        if (buyDoor(p, door.cost)) {
          this.doors |= 1 << door.id;
          this.host.world.live?.apply(this.doors, this.boards);
        }
      } else if (target.kind === 'station' && edge) buyStation(p, ent, target.id);
      else if (target.kind === 'board') this.repairBoard(p, target.id, dt);
    }
    for (const p of this.players.values()) if (p.st === 1 && !helped.has(p.slot)) p.prog = Math.max(0, p.prog - dt * 0.5);
  }

  private repairBoard(p: Pl, op: number, dt: number): void {
    if (this.boards[op] >= BOARDS || this.foes.some((f) => f.op === op && this.blocksRepair(f))) return;
    p.repair += dt;
    if (p.repair < repairGap(p)) return;
    p.repair = 0;
    this.boards[op]++;
    p.points += REPAIR_POINTS;
    p.earned += REPAIR_POINTS;
    this.earned += REPAIR_POINTS;
    this.host.world.live?.apply(this.doors, this.boards);
  }

  // A foe pulling at the boards, or climbing through, has its hands in the way.
  private blocksRepair(f: Foe): boolean {
    if (f.state === ST_TEAR || f.state === ST_CLIMB) return true;
    return f.state > ST_CLIMB && f.state !== ST_DYING && Math.hypot(f.body.x - OPENINGS[f.op].x, f.body.z - OPENINGS[f.op].z) < 1.1;
  }

  private revive(p: Pl): void {
    const e = this.host.ents.get(p.slot);
    if (!e) return;
    p.st = 0;
    p.prog = 0;
    p.lastHurt = 0;
    e.alive = true;
    e.hp = 50;
    e.rc = (e.rc + 1) & 255;
    e.mag = WEAPONS.map((w) => w.mag);
    e.protectUntil = this.host.t + 1500;
  }

  hurt(slot: number, amount: number, from: Foe): void {
    const p = this.players.get(slot);
    const e = this.host.ents.get(slot);
    if (!p || !e || p.st !== 0 || !e.alive) return;
    const dmg = Math.max(1, Math.round(amount * ((p.upg & 2) !== 0 ? 0.65 : 1)));
    e.hp = Math.max(0, e.hp - dmg);
    p.lastHurt = 0;
    this.host.pushEvent({ k: 'hurt', victim: slot, attacker: slot, dmg, ox: Math.round(from.body.x * 100), oz: Math.round(from.body.z * 100) });
    if (e.hp > 0) return;
    e.alive = false;
    e.deaths++;
    e.respawnAt = Infinity;
    p.st = 1;
    p.down = DOWN_SECONDS;
    p.prog = 0;
  }

  private stepWaves(dt: number): void {
    const n = this.players.size;
    if (this.phase === PHASE_PREP) {
      this.breakMs -= dt * 1000;
      if (this.breakMs <= 0) this.startWave();
      return;
    }
    const alive = this.foes.filter((f) => f.state !== ST_DYING).length;
    if (this.queue.length === 0 && alive === 0) {
      this.phase = PHASE_PREP;
      this.breakMs = BREAK_MS;
      return;
    }
    this.spawnIn -= dt;
    if (this.spawnIn <= 0 && this.queue.length > 0 && alive < maxAlive(this.wave, n)) {
      this.spawnFoe(this.queue.shift() as number);
      this.spawnIn = spawnGap(this.wave, n);
    }
  }

  private startWave(): void {
    this.wave++;
    this.phase = PHASE_ON;
    this.queue = queueOf(planWave(this.wave, this.players.size), this.rnd);
    this.spawnIn = 0.4;
    for (const p of this.players.values()) {
      if (p.st !== 2) continue;
      const e = this.host.ents.get(p.slot);
      if (e) this.host.spawn(e);
      p.st = 0;
    }
  }

  private freeId(): number {
    for (let i = 0; i < 32; i++) if (!this.foes.some((f) => f.id === i)) return i;
    return -1;
  }

  private activeOpenings(): number[] {
    const open = OPENINGS.filter((o) => o.area === 0 || (this.doors & (1 << (o.area - 1))) !== 0).map((o) => o.id);
    return open.length ? open : [0];
  }

  spawnFoe(kind: number, op?: number, at?: [number, number]): Foe | null {
    const id = this.freeId();
    if (id < 0) return null;
    const ops = this.activeOpenings();
    const mine = op ?? ops[Math.floor(this.rnd() * ops.length)];
    const spots = spawnSpots(OPENINGS[mine]);
    const [x, z] = at ?? spots[Math.floor(this.rnd() * spots.length)];
    const g = growth(kind, Math.max(1, this.wave), Math.max(1, this.players.size));
    const f = makeFoe(id, kind, x, z, g.hp, g.speed, mine, this.seq++);
    f.yaw = Math.atan2(-OPENINGS[mine].dx, -OPENINGS[mine].dz);
    this.foes.push(f);
    return f;
  }

  private targets(): Target[] {
    const out: Target[] = [];
    for (const p of this.players.values()) {
      const e = this.host.ents.get(p.slot);
      if (e && p.st === 0 && e.alive) out.push({ slot: p.slot, x: e.body.x, y: e.body.y, z: e.body.z });
    }
    return out;
  }

  private stepFoes(dt: number): void {
    const ctx: FoeCtx = {
      world: this.host.world, nav: stationNav(), gates: this.gates, boards: this.boards, targets: this.targets(), foes: this.foes, rnd: this.rnd,
      strike: (f, t) => this.hurt(t.slot, FOES[f.kind].damage * (1 + 0.03 * (this.wave - 1)), f),
      boardOff: (op) => {
        this.boards[op] = Math.max(0, this.boards[op] - 1);
        this.host.world.live?.apply(this.doors, this.boards);
      },
    };
    const queue = this.foes.filter((f) => f.state === ST_WALK || f.state === ST_TEAR);
    for (const op of OPENINGS) {
      queue.filter((f) => f.op === op.id).sort((a, b) => a.seq - b.seq).forEach((f, i) => (f.rank = i));
    }
    for (const f of this.foes) stepFoe(f, dt, ctx);
    this.foes = this.foes.filter((f) => f.state !== ST_DYING || f.t < DEATH_MS / 1000);
  }

  // The foe as the pages see it at a past moment: positions blended between the frames they were sent in, the pose of the earlier one.
  private poseAt(f: Foe, at: number): FoePose {
    const h = this.hist.get(f.id) ?? [];
    const now: Sample = { t: this.host.t, x: f.body.x, y: f.body.y, z: f.body.z, yaw: f.yaw, state: f.state };
    if (!h.length || at >= now.t) return now;
    if (at <= h[0].t) return h[0];
    const i = h.findIndex((s) => s.t > at);
    const to = i < 0 ? now : h[i];
    const from = i < 0 ? h[h.length - 1] : h[i - 1];
    const k = (at - from.t) / Math.max(1, to.t - from.t);
    return { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), z: lerp(from.z, to.z, k), yaw: lerpAngle(from.yaw, to.yaw, k), state: from.state };
  }

  pellet(shooter: HostEnt, o: number[], d: number[], limit: number, seen: number, wi: number): number | undefined {
    const p = this.players.get(shooter.slot);
    if (!p) return undefined;
    let best = limit;
    let hit: { foe: Foe; weak: boolean; mul: number } | null = null;
    for (const f of this.foes) {
      if (f.state === ST_DYING) continue;
      const r = rayFoe(o[0], o[1], o[2], d[0], d[1], d[2], f.kind, this.poseAt(f, seen));
      if (r && r.t < best) {
        best = r.t;
        hit = { foe: f, weak: r.head, mul: r.mul };
      }
    }
    if (!hit) return undefined;
    const dmg = damageAt(WEAPONS[wi], best) * hit.mul * ((p.upg & 1) !== 0 ? 1.35 : 1);
    const cur = this.shot.get(hit.foe.id) ?? { foe: hit.foe, dmg: 0, weak: false };
    cur.dmg += dmg;
    cur.weak = cur.weak || hit.weak;
    this.shot.set(hit.foe.id, cur);
    return best;
  }

  shotEnd(shooter: HostEnt): void {
    const p = this.players.get(shooter.slot);
    const hits = [...this.shot.values()];
    this.shot.clear();
    if (!p) return;
    for (const h of hits) {
      if (h.foe.state === ST_DYING) continue;
      h.foe.hp -= h.dmg;
      p.points += HIT_POINTS;
      p.earned += HIT_POINTS;
      this.earned += HIT_POINTS;
      this.host.pushEvent({ k: 'hit', shooter: shooter.slot, victim: shooter.slot, dmg: Math.round(h.dmg), head: h.weak });
      if (h.foe.hp > 0) continue;
      const bonus = killBonus(h.foe.kind, h.weak);
      p.points += bonus;
      p.earned += bonus;
      p.kills++;
      this.earned += bonus;
      this.kills++;
      shooter.kills++;
      h.foe.state = ST_DYING;
      h.foe.t = 0;
    }
  }

  private recOf(f: Foe): FoeRec {
    return { id: f.id, kind: f.kind, state: f.state, x: f.body.x, y: f.body.y, z: f.body.z, yaw: f.yaw, hp: Math.max(f.hp > 0 ? 1 : 0, Math.ceil((15 * f.hp) / f.max)), ph: Math.floor((f.phase / (Math.PI * 2)) * 16) & 15 };
  }

  frame(): SvFrame {
    const t = this.host.t;
    for (const f of this.foes) {
      const list = this.hist.get(f.id) ?? [];
      this.hist.set(f.id, list);
      list.push({ t, ...quantize({ x: f.body.x, y: f.body.y, z: f.body.z, yaw: f.yaw }), state: f.state });
      while (list.length && t - list[0].t > HIST_MS) list.shift();
    }
    for (const id of [...this.hist.keys()]) if (!this.foes.some((f) => f.id === id)) this.hist.delete(id);
    const players = [...this.players.values()].map((p) => ({ slot: p.slot, points: Math.min(p.points, 99999999), st: p.st, rem: Math.max(0, Math.ceil(p.down)), prog: Math.round(Math.min(1, p.prog) * 100), owned: p.owned, upg: p.upg, tick: p.tick }));
    return {
      wave: this.wave, phase: this.host.phase === 1 ? PHASE_OVER : this.phase, left: this.queue.length + this.foes.filter((f) => f.state !== ST_DYING).length, breakMs: this.phase === PHASE_PREP ? Math.max(0, this.breakMs) : 0,
      kills: this.kills, earned: this.earned, boards: this.boards, doors: this.doors, foes: this.foes.map((f) => this.recOf(f)), players,
    };
  }

  save(): SvSave {
    const counts: [number, number, number] = [0, 0, 0];
    for (const k of this.queue) counts[k]++;
    for (const f of this.foes) if (f.state !== ST_DYING) counts[f.kind]++;
    const f = this.frame();
    return { wave: f.wave, phase: f.phase, breakMs: f.breakMs, kills: f.kills, earned: f.earned, boards: this.boards.slice(), doors: f.doors, queue: counts, players: [...this.players.values()].map((p) => ({ ...f.players.find((q) => q.slot === p.slot)!, earned: p.earned, kills: p.kills })) };
  }

  // A page that becomes the host carries on from the last roster, and brings back the foes it last saw walking.
  restore(saved: SvSave | undefined, seen: FoeRec[]): void {
    this.reset();
    if (!saved) return;
    this.wave = saved.wave;
    this.phase = saved.phase === PHASE_OVER ? PHASE_PREP : saved.phase;
    this.breakMs = saved.phase === PHASE_PREP || saved.phase === PHASE_OVER ? Math.max(4000, saved.breakMs) : 0;
    this.boards = saved.boards.slice();
    this.doors = saved.doors;
    this.kills = saved.kills;
    this.earned = saved.earned;
    const coming = saved.queue.slice();
    for (const f of seen) coming[f.kind] = Math.max(0, coming[f.kind] - 1);
    this.queue = queueOf({ common: coming[0], fast: coming[1], heavy: coming[2] }, this.rnd);
    for (const sp of saved.players) {
      if (!this.host.ents.has(sp.slot)) continue;
      const p = newPlayer(sp.slot, sp.points);
      Object.assign(p, { st: sp.st, down: sp.rem, prog: sp.prog / 100, owned: sp.owned, upg: sp.upg, tick: sp.tick, earned: sp.earned, kills: sp.kills });
      const e = this.host.ents.get(sp.slot) as HostEnt;
      if (p.st !== 0) {
        e.alive = false;
        e.respawnAt = Infinity;
      }
      this.players.set(sp.slot, p);
    }
    this.host.world.live?.apply(this.doors, this.boards);
    if (this.phase === PHASE_ON) for (const r of seen) this.bringBack(r);
  }

  private bringBack(r: FoeRec): void {
    if (r.state === ST_DYING) return;
    let op = 0;
    let bd = Infinity;
    for (const o of OPENINGS) {
      const d = Math.hypot(o.x - r.x, o.z - r.z);
      if (d < bd) {
        bd = d;
        op = o.id;
      }
    }
    const f = this.spawnFoe(r.kind, op, [r.x, r.z]);
    if (!f) return;
    const g = growth(r.kind, Math.max(1, this.wave), Math.max(1, this.players.size));
    f.hp = Math.max(1, (g.hp * r.hp) / 15);
    f.max = g.hp;
    f.yaw = r.yaw;
    const inside = r.state >= ST_CHASE || r.state === ST_CLIMB;
    if (inside) {
      Object.assign(f.body, newBody(r.x, 0, r.z));
      f.state = ST_CHASE;
    }
  }
}

export const svOf = (host: Host): SurvivalGame => ((host.ext.survival ??= new SurvivalGame(host)) as SurvivalGame);
