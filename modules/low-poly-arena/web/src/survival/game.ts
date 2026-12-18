import { damageAt, WEAPONS } from '../combat.ts';
import { MAX_DMG, MAX_HP } from '../consts.ts';
import { blastDamage, exposure, GRENADES_PER_LIFE } from '../grenades.ts';
import type { Host, HostEnt } from '../host.ts';
import { newBody } from '../physics.ts';
import type { StateMsg } from '../wire.ts';
import { makeFoe, stepFoe, type Foe, type FoeCtx, type Target } from './foeai.ts';
import { BUFF_EMBER, BUFF_HEARTH, BUFF_LANTERN, BUFF_THAW, BUFFS, DROP_CHANCE, EMBER_MUL, Gifts, HEARTH_MUL, THAW_SLOW } from './buffs.ts';
import { FOES, growth, KIND_BOSS, rayFoe, ST_CAST, ST_CHASE, ST_CLIMB, ST_DYING, ST_TEAR, ST_WALK } from './foes.ts';
import { BOARDS, DOORS, OPENINGS, spawnSpots } from './layout.ts';
import { stationNav, type GateView } from './nav.ts';
import { FoeHistory } from './history.ts';
import { PHASE_ON, PHASE_OVER, PHASE_PREP, type FoeRec, type SvFrame, type SvSave } from './pack.ts';
import { buyDoor, buyStation, forgeMul, newPlayer, repairGap, reviveSeconds, type Pl } from './shop.ts';
import { pickUse, type UseState } from './use.ts';
import { BREAK_MS, FIRST_PREP_MS, REPAIR_POINTS, SPECIAL_NONE, hitPoints, killBonus, maxAlive, planOf, planWave, queueOf, spawnGap, specialOf, START_POINTS } from './waves.ts';

const DEATH_MS = 500;
const REGEN_DELAY = 4;
const DOWN_SECONDS = 30;
// Foes are tougher than players, so a grenade counts for more against them.
const BLAST_SCALE = 2.2;
const WIND = 16;
const LOST_SECONDS = 12;

// The whole of one run, on the host: waves, foes, boards, doors, and what each player has and has done.
export class SurvivalGame {
  wave = 0;
  special = SPECIAL_NONE;
  readonly gifts = new Gifts();
  phase = PHASE_PREP;
  breakMs = FIRST_PREP_MS;
  queue: number[] = [];
  foes: Foe[] = [];
  boards: number[] = OPENINGS.map(() => BOARDS);
  doors = 0;
  kills = 0;
  earned = 0;
  readonly players = new Map<number, Pl>();
  private readonly history = new FoeHistory();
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
    this.special = SPECIAL_NONE;
    this.gifts.reset();
    this.phase = PHASE_PREP;
    this.breakMs = FIRST_PREP_MS;
    this.queue = [];
    this.foes = [];
    this.boards = OPENINGS.map(() => BOARDS);
    this.doors = 0;
    this.kills = 0;
    this.earned = 0;
    this.players.clear();
    this.history.clear();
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
      this.history.clear();
      return;
    }
    if (this.players.size === 0) return;
    this.stepGifts(dt);
    this.stepPlayers(dt);
    this.stepWaves(dt);
    this.stepFoes(dt);
    if (!this.over && [...this.players.values()].every((p) => p.st !== 0)) {
      this.over = true;
      host.endRound();
    }
  }

  private stepGifts(dt: number): void {
    const at = [...this.players.values()].filter((p) => p.st === 0).flatMap((p) => {
      const e = this.host.ents.get(p.slot);
      return e && e.alive ? [{ x: e.body.x, z: e.body.z }] : [];
    });
    this.gifts.step(dt, at);
  }

  // Points earned by somebody, doubled while the team holds a Gold Lantern.
  private pay(p: Pl, amount: number): void {
    const got = this.gifts.active(BUFF_LANTERN) ? amount * 2 : amount;
    p.points += got;
    p.earned += amount;
    this.earned += amount;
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
    this.pay(p, REPAIR_POINTS);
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
    const dmg = Math.max(1, Math.round(amount * ((p.upg & 2) !== 0 ? 0.65 : 1) * (this.gifts.active(BUFF_HEARTH) ? HEARTH_MUL : 1)));
    e.hp = Math.max(0, e.hp - dmg);
    p.lastHurt = 0;
    if (e.hp <= 0 && (p.upg & WIND) !== 0) {
      p.upg &= ~WIND;
      e.hp = 50;
      e.protectUntil = this.host.t + 1500;
    }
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
    this.special = specialOf(this.wave);
    this.queue = queueOf(planWave(this.wave, this.players.size), this.rnd);
    this.spawnIn = 0.4;
    for (const p of this.players.values()) {
      const e = this.host.ents.get(p.slot);
      if (e) e.nades = GRENADES_PER_LIFE;
      if (p.st !== 2) continue;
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
      slow: this.gifts.active(BUFF_THAW) ? THAW_SLOW : 1, wave: this.wave,
      strike: (f, t, mul = 1) => this.hurt(t.slot, FOES[f.kind].damage * mul * (1 + 0.03 * (this.wave - 1)), f),
      summon: (f, kind, n) => this.summon(f, kind, n),
      room: () => Math.min(maxAlive(this.wave, this.players.size), 31) - this.foes.filter((o) => o.state !== ST_DYING).length,
      boardOff: (op) => {
        this.boards[op] = Math.max(0, this.boards[op] - 1);
        this.host.world.live?.apply(this.doors, this.boards);
      },
    };
    const queue = this.foes.filter((f) => f.state === ST_WALK || f.state === ST_TEAR);
    for (const op of OPENINGS) {
      queue.filter((f) => f.op === op.id).sort((a, b) => a.seq - b.seq).forEach((f, i) => (f.rank = i));
    }
    for (const f of this.foes) {
      stepFoe(f, dt, ctx);
      if (f.lost >= LOST_SECONDS) this.putBack(f);
    }
    this.foes = this.foes.filter((f) => f.state !== ST_DYING || f.t < DEATH_MS / 1000);
  }

  // A foe that has been stuck for a long while starts again outside its opening, so a wave can always end.
  private putBack(f: Foe): void {
    const spots = spawnSpots(OPENINGS[f.op]);
    const [x, z] = spots[Math.floor(this.rnd() * spots.length)];
    Object.assign(f.body, newBody(x, 0, z));
    f.state = ST_WALK;
    f.t = 0;
    f.path = [];
    f.lost = 0;
  }

  private summon(by: Foe, kind: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + by.yaw;
      this.spawnFoe(kind, by.op, [by.body.x + Math.sin(a) * 2.6, by.body.z + Math.cos(a) * 2.6]);
    }
  }

  // The gain from what a shooter has bought and what the team is holding.
  private power(p: Pl, weapon: number): number {
    return ((p.upg & 1) !== 0 ? 1.35 : 1) * forgeMul(p.wl, weapon) * (this.gifts.active(BUFF_EMBER) ? EMBER_MUL : 1);
  }

  pellet(shooter: HostEnt, o: number[], d: number[], limit: number, seen: number, wi: number): number | undefined {
    const p = this.players.get(shooter.slot);
    if (!p) return undefined;
    let best = limit;
    let hit: { foe: Foe; weak: boolean; mul: number } | null = null;
    for (const f of this.foes) {
      if (f.state === ST_DYING) continue;
      const r = rayFoe(o[0], o[1], o[2], d[0], d[1], d[2], f.kind, this.history.poseAt(f, seen, this.host.t));
      if (r && r.t < best) {
        best = r.t;
        hit = { foe: f, weak: r.head, mul: r.mul };
      }
    }
    if (!hit) return undefined;
    const dmg = damageAt(WEAPONS[wi], best) * hit.mul * this.power(p, wi);
    const cur = this.shot.get(hit.foe.id) ?? { foe: hit.foe, dmg: 0, weak: false };
    // The rays of one swing are one blow.
    cur.dmg = WEAPONS[wi].melee ? Math.max(cur.dmg, dmg) : cur.dmg + dmg;
    cur.weak = cur.weak || hit.weak;
    this.shot.set(hit.foe.id, cur);
    return best;
  }

  blast(by: HostEnt, [x, y, z]: [number, number, number]): void {
    for (const f of this.foes) {
      if (f.state === ST_DYING) continue;
      const near = Math.max(f.body.y + 0.25, Math.min(f.body.y + 1.5, y));
      const base = blastDamage(Math.hypot(x - f.body.x, y - near, z - f.body.z));
      const seen = base > 0 ? exposure(this.host.world, x, y + 0.2, z, f.body.x, f.body.y, f.body.z, false) : 0;
      const boost = this.gifts.active(BUFF_EMBER) ? EMBER_MUL : 1;
      if (seen > 0) this.shot.set(f.id, { foe: f, dmg: base * BLAST_SCALE * (0.4 + 0.6 * seen) * boost, weak: false });
    }
    this.shotEnd(by);
  }

  shotEnd(shooter: HostEnt): void {
    const p = this.players.get(shooter.slot);
    const hits = [...this.shot.values()];
    this.shot.clear();
    if (!p) return;
    for (const h of hits) {
      if (h.foe.state === ST_DYING) continue;
      h.foe.hp -= h.dmg;
      this.pay(p, hitPoints(h.dmg));
      const dead = h.foe.hp <= 0;
      this.host.pushEvent({ k: 'hit', shooter: shooter.slot, victim: shooter.slot, dmg: Math.min(MAX_DMG, Math.round(h.dmg)), head: h.weak, kill: dead });
      if (!dead) continue;
      this.pay(p, Math.round(killBonus(h.foe.kind, h.weak) * (this.special !== SPECIAL_NONE ? 1.5 : 1)));
      p.kills++;
      this.kills++;
      shooter.kills++;
      h.foe.state = ST_DYING;
      h.foe.t = 0;
      this.dropFor(h.foe);
    }
  }

  private dropFor(f: Foe): void {
    const n = f.kind === KIND_BOSS ? 2 : this.rnd() < DROP_CHANCE[f.kind] ? 1 : 0;
    for (let i = 0; i < n; i++) this.gifts.leave(Math.floor(this.rnd() * BUFFS.length), f.body.x + (i ? 1.2 : 0), f.body.z);
  }

  private recOf(f: Foe): FoeRec {
    return { id: f.id, kind: f.kind, state: f.state, x: f.body.x, y: f.body.y, z: f.body.z, yaw: f.yaw, hp: Math.max(f.hp > 0 ? 1 : 0, Math.ceil((15 * f.hp) / f.max)), ph: f.state === ST_CAST ? f.cast : Math.floor((f.phase / (Math.PI * 2)) * 16) & 15 };
  }

  frame(): SvFrame {
    const t = this.host.t;
    this.history.record(t, this.foes);
    const players = [...this.players.values()].map((p) => ({ slot: p.slot, points: Math.min(p.points, 99999999), st: p.st, rem: Math.max(0, Math.ceil(p.down)), prog: Math.round(Math.min(1, p.prog) * 100), owned: p.owned, upg: p.upg, wl: p.wl, tick: p.tick }));
    return {
      special: this.special, buffs: this.gifts.buffs(), drops: this.gifts.frame(),
      wave: this.wave, phase: this.host.phase === 1 ? PHASE_OVER : this.phase, left: this.queue.length + this.foes.filter((f) => f.state !== ST_DYING).length, breakMs: this.phase === PHASE_PREP ? Math.max(0, this.breakMs) : 0,
      kills: this.kills, earned: this.earned, boards: this.boards, doors: this.doors, foes: this.foes.map((f) => this.recOf(f)), players,
    };
  }

  save(): SvSave {
    const counts = FOES.map(() => 0);
    for (const k of this.queue) counts[k]++;
    for (const f of this.foes) if (f.state !== ST_DYING) counts[f.kind]++;
    const f = this.frame();
    return { special: f.special, buffs: f.buffs, drops: f.drops, wave: f.wave, phase: f.phase, breakMs: f.breakMs, kills: f.kills, earned: f.earned, boards: this.boards.slice(), doors: f.doors, queue: counts, players: [...this.players.values()].map((p) => ({ ...f.players.find((q) => q.slot === p.slot)!, earned: p.earned, kills: p.kills })) };
  }

  // A page that becomes the host carries on from the last roster, and brings back the foes it last saw walking.
  restore(saved: SvSave | undefined, seen: FoeRec[]): void {
    this.reset();
    if (!saved) return;
    this.wave = saved.wave;
    this.special = saved.special;
    this.gifts.restore(saved.buffs, saved.drops);
    this.phase = saved.phase === PHASE_OVER ? PHASE_PREP : saved.phase;
    this.breakMs = saved.phase === PHASE_PREP || saved.phase === PHASE_OVER ? Math.max(4000, saved.breakMs) : 0;
    this.boards = saved.boards.slice();
    this.doors = saved.doors;
    this.kills = saved.kills;
    this.earned = saved.earned;
    const coming = saved.queue.slice();
    for (const f of seen) coming[f.kind] = Math.max(0, coming[f.kind] - 1);
    this.queue = queueOf(planOf(coming), this.rnd);
    for (const sp of saved.players) {
      if (!this.host.ents.has(sp.slot)) continue;
      const p = newPlayer(sp.slot, sp.points);
      Object.assign(p, { st: sp.st, down: sp.rem, prog: sp.prog / 100, owned: sp.owned, upg: sp.upg, wl: sp.wl, tick: sp.tick, earned: sp.earned, kills: sp.kills });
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
