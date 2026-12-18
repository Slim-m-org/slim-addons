import { damageAt, WEAPONS } from '../combat.ts';
import { MAX_DMG, MAX_HP } from '../consts.ts';
import { blastDamage, exposure, GRENADES_PER_LIFE } from '../grenades.ts';
import type { Host, HostEnt } from '../host.ts';
import { newBody } from '../physics.ts';
import type { StateMsg } from '../wire.ts';
import { damageDealt, damageTaken, dealOffer, hasCard, killMul, MAX_LIVES, OFFER_EVERY, trapPayMul } from './cards.ts';
import { stepFoe, makeFoe, type Foe, type FoeCtx, type Target } from './foeai.ts';
import { BUFF_EMBER, BUFF_HEARTH, BUFF_LANTERN, BUFF_THAW, BUFFS, DROP_CHANCE, EMBER_MUL, Gifts, HEARTH_MUL, THAW_SLOW } from './buffs.ts';
import { FOES, growth, KIND_BLISTER, KIND_BOSS, KIND_BRUTE, KIND_CRAWLER, KIND_WAILER, rayFoe, ST_CAST, ST_CHARGE, ST_CHASE, ST_CLIMB, ST_DYING, ST_STAGGER, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP } from './foes.ts';
import { BOARDS, DOORS, EXIT_PAD, GARAGE, OPENINGS, PAD_SECS, TRAPS, VENTS, areaOpen, spawnSpots } from './layout.ts';
import { stationNav, type GateView } from './nav.ts';
import { FoeHistory } from './history.ts';
import { PHASE_ON, PHASE_OVER, PHASE_PREP, type FoeRec, type SvFrame, type SvSave } from './pack.ts';
import { newPlayer, startLives, type Pl } from './shop.ts';
import { Traps } from './traps.ts';
import { useBoards, useStation } from './gameuse.ts';
import { runStalemate, runBurst, runDrop, runExit, runFlinch, runSummon, runTraps } from './gamesteps.ts';
import { bringBack, frameOf, restoreGame, saveOf } from './gamesave.ts';
import { pickUse, type UseState } from './use.ts';
import { ASSIST_SHARE, BREAK_MS, FIRST_PREP_MS, READY_SKIP_MS, REVIVE_POINTS, SPECIAL_NONE, WIN_WAVE, hitPoints, killBonus, maxAlive, planOf, planWave, queueOf, spawnGap, specialOf, START_POINTS } from './waves.ts';

const DEAD_MS = 1500;
const REGEN_DELAY = 4;
export const DOWN_SECONDS = 45;
// Foes are tougher than players, so a grenade counts for more against them.
const BLAST_SCALE = 2.2;
const LOST_SECONDS = 12;
const IRON_TEAR = 1.7;
const STUN_BONUS = 1.5;

// The whole of one run, on the host: waves, foes, boards, doors, and what each player has and has done.
export class SurvivalGame {
  wave = 0;
  special = SPECIAL_NONE;
  readonly gifts = new Gifts();
  readonly traps = new Traps();
  phase = PHASE_PREP;
  breakMs = FIRST_PREP_MS;
  queue: number[] = [];
  foes: Foe[] = [];
  boards: number[] = OPENINGS.map(() => BOARDS);
  doors = 0;
  kills = 0;
  earned = 0;
  iron = false;
  exitOpen = false;
  padT = 0;
  won = false;
  readonly players = new Map<number, Pl>();
  readonly history = new FoeHistory();
  private spawnIn = 0;
  private seq = 0;
  over = false;
  trapPay = 0;
  lastKills = 0;
  stale = 0;
  private shot = new Map<number, { foe: Foe; dmg: number; weak: boolean }>();
  rnd: () => number;

  constructor(readonly host: Host) {
    this.rnd = host.random;
  }

  reset(): void {
    this.wave = 0;
    this.special = SPECIAL_NONE;
    this.gifts.reset();
    this.traps.reset();
    this.phase = PHASE_PREP;
    this.breakMs = FIRST_PREP_MS;
    this.queue = [];
    this.foes = [];
    this.boards = OPENINGS.map(() => BOARDS);
    this.doors = 0;
    this.kills = 0;
    this.earned = 0;
    this.iron = false;
    this.exitOpen = false;
    this.padT = 0;
    this.won = false;
    this.trapPay = 0;
    this.players.clear();
    this.history.clear();
    this.spawnIn = 0;
    this.over = false;
    this.shot.clear();
    this.sync();
  }

  runOver(): boolean {
    return this.over;
  }

  get gates(): GateView {
    return { open: (g) => (g < DOORS.length ? (this.doors & (1 << g)) !== 0 : this.boards[g - DOORS.length] <= 0) };
  }

  applyWorld(): void {
    this.host.world.live?.apply(this.doors, this.boards);
  }

  private seated(): HostEnt[] {
    return this.host.humans().filter((e) => !e.waiting && !e.queued);
  }

  // Players enter with a little money the moment they are seated, and leave the books when they leave.
  private sync(): void {
    const seated = this.seated();
    for (const e of seated) if (!this.players.has(e.slot)) this.players.set(e.slot, newPlayer(e.slot, START_POINTS, startLives(seated.length)));
    for (const slot of [...this.players.keys()]) if (!seated.some((e) => e.slot === slot)) this.players.delete(slot);
    this.applyWorld();
  }

  onState(ent: HostEnt, msg: StateMsg): void {
    const p = this.players.get(ent.slot);
    if (!p) return;
    p.use = ((msg.v ?? 0) & 1) === 1;
    const pick = (msg.v ?? 0) >> 1;
    if (pick > 0 && pick !== p.pickHeld && this.phase === PHASE_PREP) this.takeCard(p, pick - 1);
    p.pickHeld = pick;
  }

  private takeCard(p: Pl, index: number): void {
    const id = p.offer[index];
    if (id === undefined) return;
    p.cards |= 1 << id;
    p.offer = [];
    if (id === 7) p.lives = Math.min(MAX_LIVES, p.lives + 1);
  }

  useState(): UseState {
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
    this.stepTraps(dt);
    this.stepExit(dt);
    if (!this.over && [...this.players.values()].every((p) => p.st !== 0)) this.finish();
  }

  finish(): void {
    this.over = true;
    this.host.endRound();
  }

  private stepGifts(dt: number): void {
    const at = [...this.players.values()].filter((p) => p.st === 0).flatMap((p) => {
      const e = this.host.ents.get(p.slot);
      return e && e.alive ? [{ x: e.body.x, z: e.body.z }] : [];
    });
    this.gifts.step(dt, at);
  }

  // Points earned by somebody, doubled while the team holds a Gold Lantern.
  pay(p: Pl, amount: number, kill = false): void {
    const got = amount * (this.gifts.active(BUFF_LANTERN) ? 2 : 1) * (hasCard(p.cards, 7) ? 0.8 : 1) * (kill ? killMul(p.cards) / (hasCard(p.cards, 7) ? 0.8 : 1) : 1);
    p.points += Math.round(got);
    p.earned += Math.round(amount);
    this.earned += Math.round(amount);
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
      const target = pickUse(ent.body.x, ent.body.z, ent.body.y, state);
      const edge = p.use && !p.usePrev;
      p.usePrev = p.use;
      if (!p.use) p.repair = 0;
      if (!p.use) continue;
      if (!target) {
        if (edge && this.phase === PHASE_PREP) p.ready = !p.ready;
        continue;
      }
      if (target.kind === 'revive') {
        const other = this.players.get(target.slot);
        if (!other) continue;
        helped.add(other.slot);
        other.prog += dt / (this.reviveTime(p));
        if (other.prog >= 1) this.revive(other, p);
      } else if (target.kind === 'door') {
        if (edge) useStation(this, p, ent, target);
      } else if (target.kind === 'station') {
        if (edge) useStation(this, p, ent, target);
      } else if (target.kind === 'board') useBoards(this, p, target.id, dt);
    }
    for (const p of this.players.values()) if (p.st === 1 && !helped.has(p.slot)) p.prog = Math.max(0, p.prog - dt * 0.5);
  }

  private reviveTime(p: Pl): number {
    return ((p.upg & 8) !== 0 ? 1.5 : 3) * (hasCard(p.cards, 3) ? 0.5 : 1);
  }

  repairHeld(op: number): boolean {
    return this.foes.some((f) => f.kind !== KIND_CRAWLER && f.op === op && this.blocksRepair(f));
  }

  // A foe pulling at the boards, or climbing through, has its hands in the way.
  private blocksRepair(f: Foe): boolean {
    if (f.state === ST_TEAR || f.state === ST_CLIMB) return true;
    return f.state > ST_CLIMB && f.state !== ST_DYING && Math.hypot(f.body.x - OPENINGS[f.op].x, f.body.z - OPENINGS[f.op].z) < 1.1;
  }

  private revive(p: Pl, by: Pl): void {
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
    by.revives++;
    this.pay(by, REVIVE_POINTS + (hasCard(by.cards, 3) ? REVIVE_POINTS : 0));
  }

  hurt(slot: number, amount: number, from: Foe): void {
    const p = this.players.get(slot);
    const e = this.host.ents.get(slot);
    if (!p || !e || p.st !== 0 || !e.alive || this.host.t < e.protectUntil) return;
    const dmg = Math.max(1, Math.round(amount * ((p.upg & 2) !== 0 ? 0.65 : 1) * damageTaken(p.cards) * (this.gifts.active(BUFF_HEARTH) ? HEARTH_MUL : 1)));
    e.hp = Math.max(0, e.hp - dmg);
    p.lastHurt = 0;
    if (e.hp <= 0 && p.lives > 0) {
      p.lives--;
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
    p.downs++;
  }

  private stepWaves(dt: number): void {
    const n = this.players.size;
    if (this.phase === PHASE_PREP) {
      const everyone = [...this.players.values()].every((p) => p.ready || p.st !== 0);
      if (everyone && this.breakMs > READY_SKIP_MS && this.players.size > 0 && [...this.players.values()].some((p) => p.ready)) this.breakMs = READY_SKIP_MS;
      this.breakMs -= dt * 1000;
      if (this.breakMs <= 0) this.startWave();
      return;
    }
    const alive = this.foes.filter((f) => f.state !== ST_DYING).length;
    if (this.queue.length === 0 && alive === 0) {
      this.clearWave();
      return;
    }
    runStalemate(this, dt, alive);
    this.spawnIn -= dt;
    if (this.spawnIn <= 0 && this.queue.length > 0 && alive < maxAlive(this.wave, n)) {
      this.spawnFoe(this.queue.shift() as number);
      this.spawnIn = spawnGap(this.wave, n);
    }
  }

  // The calm after a wave: the sled shows up at the last wave of the night, and every second wave brings a choice of rewards.
  private clearWave(): void {
    this.phase = PHASE_PREP;
    this.breakMs = BREAK_MS;
    for (const p of this.players.values()) p.ready = false;
    if (this.wave >= WIN_WAVE && !this.exitOpen) {
      this.exitOpen = true;
      this.doors |= 1 << GARAGE;
      this.applyWorld();
    }
    if (this.wave % OFFER_EVERY !== 0) return;
    for (const p of this.players.values()) p.offer = dealOffer(p.cards, this.rnd);
  }

  private startWave(): void {
    this.wave++;
    this.phase = PHASE_ON;
    this.special = specialOf(this.wave);
    this.queue = queueOf(planWave(this.wave, this.players.size), this.rnd);
    this.spawnIn = 0.4;
    for (const p of this.players.values()) {
      p.ready = false;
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
    const open = OPENINGS.filter((o) => areaOpen(o.area, this.doors)).map((o) => o.id);
    return open.length ? open : [0];
  }

  // The opening with the fewest foes already waiting at it, out of two chosen at random, so that a wave is spread round the station.
  private quietOpening(): number {
    const ops = this.activeOpenings();
    const load = (op: number): number => this.foes.filter((f) => f.kind !== KIND_CRAWLER && f.op === op && (f.state === ST_WALK || f.state === ST_TEAR)).length;
    const a = ops[Math.floor(this.rnd() * ops.length)];
    const b = ops[Math.floor(this.rnd() * ops.length)];
    return load(a) <= load(b) ? a : b;
  }

  private openVent(): number {
    const open = VENTS.filter((v) => areaOpen(v.area, this.doors));
    return open[Math.floor(this.rnd() * open.length)].id;
  }

  // `at` puts it somewhere already, and inside means it is in the station and goes straight for somebody.
  spawnFoe(kind: number, op?: number, at?: [number, number], inside = false): Foe | null {
    const id = this.freeId();
    if (id < 0) return null;
    const crawler = kind === KIND_CRAWLER;
    const mine = op ?? this.quietOpening();
    const vent = crawler ? this.openVent() : -1;
    const spots = crawler ? [[VENTS[vent].base[0] + (this.rnd() - 0.5) * 6, VENTS[vent].base[1] + Math.sign(VENTS[vent].base[1] - VENTS[vent].hatch[1] || 1) * 3]] : spawnSpots(OPENINGS[mine]);
    const [x, z] = at ?? (spots[Math.floor(this.rnd() * spots.length)] as [number, number]);
    const g = growth(kind, Math.max(1, this.wave), Math.max(1, this.players.size));
    const f = makeFoe(id, kind, x, z, g.hp, g.speed, mine, this.seq++);
    f.vent = vent;
    f.yaw = Math.atan2(-OPENINGS[mine].dx, -OPENINGS[mine].dz);
    if (inside) {
      f.state = ST_CHASE;
      f.cd = 1;
    }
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

  private stage(f: Foe): number {
    return f.kind !== KIND_BOSS ? 1 : f.hp > f.max * 0.66 ? 1 : f.hp > f.max * 0.33 ? 2 : 3;
  }

  private foeCtx(): FoeCtx {
    const wailing = this.foes.some((f) => f.kind === KIND_WAILER && f.state !== ST_DYING);
    return {
      world: this.host.world, nav: stationNav(), gates: this.gates, boards: this.boards, targets: this.targets(), foes: this.foes, rnd: this.rnd,
      slow: this.gifts.active(BUFF_THAW) ? THAW_SLOW : 1, cry: wailing ? 1.25 : 1, tearMul: this.iron ? IRON_TEAR : 1, wave: this.wave,
      stage: (f) => this.stage(f),
      strike: (f, t, mul = 1) => this.hurt(t.slot, FOES[f.kind].damage * mul * (1 + 0.03 * (this.wave - 1)), f),
      hurtAt: (f, t, mul) => this.hurt(t.slot, FOES[f.kind].damage * mul * (1 + 0.03 * (this.wave - 1)), f),
      summon: (f, kind, n) => runSummon(this, f, kind, n),
      burst: (f) => this.burst(f, -1),
      room: () => Math.min(maxAlive(this.wave, this.players.size), 31) - this.foes.filter((o) => o.state !== ST_DYING).length,
      boardOff: (op) => {
        this.boards[op] = Math.max(0, this.boards[op] - 1);
        this.applyWorld();
      },
    };
  }

  private stepFoes(dt: number): void {
    const ctx = this.foeCtx();
    const waiting = this.foes.filter((f) => f.kind !== KIND_CRAWLER && (f.state === ST_WALK || f.state === ST_TEAR));
    for (const op of OPENINGS) {
      waiting.filter((f) => f.op === op.id).sort((a, b) => a.seq - b.seq).forEach((f, i) => (f.rank = i));
    }
    this.spreadQueues(waiting);
    for (const f of this.foes) {
      stepFoe(f, dt, ctx);
      if (f.lost >= LOST_SECONDS) this.putBack(f);
    }
    this.foes = this.foes.filter((f) => f.state !== ST_DYING || f.t < DEAD_MS / 1000);
  }

  // A foe that would be third in line at an opening goes to a quieter one instead, so nobody stands in a queue.
  private spreadQueues(waiting: Foe[]): void {
    const ops = this.activeOpenings();
    for (const f of waiting) {
      if (f.rank < 2 || f.state !== ST_WALK) continue;
      const load = (op: number): number => waiting.filter((o) => o.op === op).length;
      const best = ops.reduce((a, b) => (load(b) < load(a) ? b : a), ops[0]);
      if (load(best) + 1 < load(f.op)) {
        f.op = best;
        f.rank = load(best);
        f.path = [];
      }
    }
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

  // The gain from what a shooter has bought and what the team is holding.
  private power(p: Pl, weapon: number, weak: boolean): number {
    return ((p.upg & 1) !== 0 ? 1.35 : 1) * (1 + 0.2 * ((p.wl >> (3 * weapon)) & 7)) * (this.gifts.active(BUFF_EMBER) ? EMBER_MUL : 1) * damageDealt(p.cards, weak);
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
    const dmg = damageAt(WEAPONS[wi], best) * hit.mul * this.power(p, wi, hit.weak) * (hit.foe.state === ST_STUN ? STUN_BONUS : 1);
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
      const dead = this.damage(h.foe, h.dmg, p.slot, h.weak);
      this.host.pushEvent({ k: 'hit', shooter: shooter.slot, victim: shooter.slot, dmg: Math.min(MAX_DMG, Math.round(h.dmg)), head: h.weak, kill: dead });
      if (dead) shooter.kills++;
    }
  }

  // Hurts a foe for somebody (slot -1 for nobody) and pays them; returns whether it died.
  damage(f: Foe, dmg: number, slot: number, weak: boolean): boolean {
    if (f.state === ST_DYING) return false;
    const p = this.players.get(slot);
    f.hp -= dmg;
    if (p) {
      p.dmg += dmg;
      this.pay(p, hitPoints(dmg));
      if (!f.by.includes(slot)) f.by.push(slot);
    }
    if (f.hp > 0) {
      this.flinch(f, dmg);
      return false;
    }
    this.kill(f, p, weak);
    return true;
  }

  burst(f: Foe, credit: number): void {
    runBurst(this, f, credit);
  }

  private flinch(f: Foe, dmg: number): void {
    runFlinch(f, dmg);
  }

  private kill(f: Foe, p: Pl | undefined, weak: boolean): void {
    if (f.kind === KIND_BLISTER) this.burst(f, p?.slot ?? -1);
    f.state = ST_DYING;
    f.t = 0;
    const bonus = Math.round(killBonus(f.kind, weak) * (this.special !== SPECIAL_NONE ? 1.5 : 1));
    if (p) {
      this.pay(p, bonus, true);
      p.kills++;
    }
    this.kills++;
    for (const slot of f.by) {
      const helper = this.players.get(slot);
      if (helper && helper !== p) this.pay(helper, Math.round(bonus * ASSIST_SHARE));
    }
    runDrop(this, f);
  }

  private stepTraps(dt: number): void {
    runTraps(this, dt);
  }

  private stepExit(dt: number): void {
    runExit(this, dt);
  }

  frame(): SvFrame {
    return frameOf(this);
  }

  save(): SvSave {
    return saveOf(this);
  }

  restore(saved: SvSave | undefined, seen: FoeRec[]): void {
    restoreGame(this, saved, seen);
  }
}

export const svOf = (host: Host): SurvivalGame => ((host.ext.survival ??= new SurvivalGame(host)) as SurvivalGame);