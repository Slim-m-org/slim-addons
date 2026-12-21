import { WEAPONS } from '../combat.ts';
import { MAX_HP } from '../consts.ts';
import { GRENADES_PER_LIFE } from '../grenades.ts';
import type { Host, HostEnt } from '../host.ts';
import type { StateMsg } from '../wire.ts';
import { damageTaken, hasCard, killMul, MAX_LIVES } from './cards.ts';
import { stepFoe, makeFoe, type Foe, type FoeCtx, type Target } from './foeai.ts';
import { BUFF_HEARTH, BUFF_LANTERN, BUFF_THAW, Gifts, HEARTH_MUL, THAW_SLOW } from './buffs.ts';
import { CRAWL_GUN } from './crawl.ts';
import { FOES, growth, KIND_BOSS, KIND_CRAWLER, KIND_WAILER, ST_CHASE, ST_CLIMB, ST_DYING, ST_TEAR, ST_WALK } from './foes.ts';
import { BOARDS, BOSS_AT, DOORS, GARAGE, LAMP_TURN, NO_STRIKE, OPENINGS, SQUARE_MAP, STRIKE_DELAY_MS, STRIKE_EVERY, VENTS, breakBefore, layoutId, spawnSpots } from './layout.ts';
import { liveEntries, openBetween, openEntries, quietEntry, spreadQueues, ventEntry } from './entries.ts';
import { FieldCache } from './flow.ts';
import { nodeAt, stationNav, type GateView } from './nav.ts';
import { FoeHistory } from './history.ts';
import { PHASE_ON, PHASE_PREP, type FoeRec, type SvFrame, type SvSave } from './pack.ts';
import { newPlayer, reviveSeconds, startLives, type Pl } from './shop.ts';
import { BELL_DAWN, BELL_TOLLS, Quest, SILENT_BOSS, listen, listens, tollPace } from './quest.ts';
import { Traps } from './traps.ts';
import { Fire } from './gamefire.ts';
import { riseFoe } from './groundspawn.ts';
import { Stash } from './stash.ts';
import { isRope, stepCrate, useBoards, useStation } from './gameuse.ts';
import { LOST_SECONDS, putFoeBack, watchProgress, runBeam, runStalemate, runExit, runSummon, runTraps } from './gamesteps.ts';
import { frameOf, restoreGame, saveOf, settleDown } from './gamesave.ts';
import { pickUse, type UseState } from './use.ts';
import { ESCAPE_BREAK_MS, FIRST_PREP_MS, READY_SKIP_MS, REVIVE_POINTS, SPECIAL_NONE, WIN_WAVE, maxAlive, firstSpawnIn, planWave, queueOf, smallTeamGuard, spawnGap, specialOf, START_POINTS } from './waves.ts';

const DEAD_MS = 1500;
const REGEN_DELAY = 4;
export const DOWN_SECONDS = 45;
const IRON_TEAR = 1.7;

// The whole of one run, on the host: waves, foes, boards, doors, and what each player has and has done.
export class SurvivalGame {
  wave = 0;
  special = SPECIAL_NONE;
  readonly gifts = new Gifts();
  readonly traps = new Traps();
  readonly quest = new Quest();
  phase = PHASE_PREP;
  breakMs = FIRST_PREP_MS;
  // Host time the dead start to run at, or NO_STRIKE; the square's bell on every third wave.
  strikeAt = NO_STRIKE;
  queue: number[] = [];
  foes: Foe[] = [];
  boards: number[] = OPENINGS.map(() => BOARDS);
  doors = 0;
  kills = 0;
  staleBoss: { hp: number; x: number; z: number } | null = null;
  earned = 0;
  iron = false;
  // 0 the town is dark, 1 the generator runs, 2 the lamp is lit.
  grid = 0;
  exitOpen = false;
  padT = 0;
  won = false;
  // Seconds since the first wave began, and the most players the run has had at once.
  runSecs = 0;
  crew = 0;
  // False once an older host has led the run, as the time it took is then not known.
  timed = true;
  readonly players = new Map<number, Pl>();
  readonly history = new FoeHistory();
  private spawnIn = 0;
  private seq = 0;
  over = false;
  trapPay = 0;
  lastKills = 0;
  stale = 0;
  private fields: FieldCache | null = null;
  readonly fire = new Fire(this);
  readonly stash = new Stash();
  readonly keys = new Map<number, string>();
  rnd: () => number;

  constructor(readonly host: Host) {
    this.rnd = host.random;
  }

  reset(): void {
    this.wave = 0;
    this.special = SPECIAL_NONE;
    this.gifts.reset();
    this.traps.reset();
    this.quest.reset();
    this.phase = PHASE_PREP;
    this.breakMs = FIRST_PREP_MS;
    this.strikeAt = NO_STRIKE;
    this.queue = [];
    this.foes = [];
    this.boards = OPENINGS.map(() => BOARDS);
    this.doors = 0;
    this.kills = 0;
    this.earned = 0;
    this.iron = false;
    this.grid = 0;
    this.exitOpen = false;
    this.padT = 0;
    this.won = false;
    this.runSecs = 0;
    this.crew = 0;
    this.timed = true;
    this.trapPay = 0;
    this.players.clear();
    this.history.clear();
    this.spawnIn = 0;
    this.over = false;
    this.fire.reset();
    this.stash.reset();
    this.keys.clear();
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

  keyOf(e: HostEnt): string {
    return this.host.seats.keyOf(e.peer) || e.name;
  }

  seated(): HostEnt[] {
    return this.host.humans().filter((e) => !e.waiting && !e.queued);
  }

  // Players enter with the purse they left with if they were here before, or a little money if not, and leave the books (into the stash) when they leave.
  private sync(): void {
    const seated = this.seated();
    for (const e of seated) {
      const key = this.keyOf(e);
      this.keys.set(e.slot, key);
      if (this.players.has(e.slot)) continue;
      const lives = startLives(seated.length);
      const back = this.stash.take(key, e.slot, lives);
      if (back) settleDown(back, e);
      e.spent = true;
      this.players.set(e.slot, back ?? newPlayer(e.slot, START_POINTS, lives));
    }
    for (const [slot, p] of [...this.players]) {
      if (seated.some((e) => e.slot === slot)) continue;
      this.stash.put(this.keys.get(slot) ?? '', p);
      this.keys.delete(slot);
      this.players.delete(slot);
    }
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
    if (this.wave > 0) {
      this.runSecs += dt;
      this.crew = Math.max(this.crew, this.players.size);
    }
    this.stepGifts(dt);
    this.stepPlayers(dt);
    if (!this.quest.step(this, dt)) this.stepWaves(dt);
    this.stepFoes(dt);
    runTraps(this, dt);
    runBeam(this, dt);
    runExit(this, dt);
    if (!this.over && [...this.players.values()].every((p) => p.st !== 0)) {
      // The boss is dead and dawn is breaking, so a fall now does not undo it.
      if (this.quest.bell === BELL_DAWN) this.won = true;
      this.finish();
    }
  }

  // Where the lamp's beam points, in hundredths of a radian, while it is lit.
  beamAngle(): number {
    return this.grid < 2 ? 0 : Math.round(((this.host.t / 1000 / LAMP_TURN) % 1) * Math.PI * 2 * 100);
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
      stepCrate(this, p, dt);
      if (p.st === 1) {
        p.down -= dt;
        if (p.down <= 0) {
          p.st = 2;
          p.prog = 0;
          ent.alive = false;
        }
        continue;
      }
      if (p.st === 2) continue;
      if (ent.hp < MAX_HP && p.lastHurt > REGEN_DELAY) ent.hp = Math.min(MAX_HP, ent.hp + 28 * dt);
      // A gate the player before bought this tick is already open for the next.
      Object.assign(state, { doors: this.doors, boards: this.boards });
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
        other.prog += dt / reviveSeconds(p);
        if (other.prog >= 1) this.revive(other, p);
      } else if (target.kind === 'door' || target.kind === 'station') {
        if (isRope(target)) this.quest.hold(this, dt);
        else if (edge) useStation(this, p, ent, target);
      } else if (target.kind === 'board') useBoards(this, p, target.id, dt);
    }
    for (const p of this.players.values()) if (p.st === 1 && !helped.has(p.slot)) p.prog = Math.max(0, p.prog - dt * 0.5);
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

  hurt(slot: number, amount: number, from: { kind: number; body: { x: number; z: number } }): void {
    const p = this.players.get(slot);
    const e = this.host.ents.get(slot);
    if (!p || !e || p.st !== 0 || !e.alive || this.host.t < e.protectUntil) return;
    const dmg = Math.max(1, Math.round(amount * smallTeamGuard(this.players.size) * ((p.upg & 2) !== 0 ? 0.65 : 1) * damageTaken(p.cards) * (this.gifts.active(BUFF_HEARTH) ? HEARTH_MUL : 1)));
    e.hp = Math.max(0, e.hp - dmg);
    p.lastHurt = 0;
    if (e.hp <= 0 && p.lives > 0) {
      p.lives--;
      e.hp = 50;
      e.protectUntil = this.host.t + 1500;
    }
    this.host.pushEvent({ k: 'hurt', victim: slot, attacker: slot, dmg, ox: Math.round(from.body.x * 100), oz: Math.round(from.body.z * 100) });
    if (e.hp > 0) return;
    e.deaths++;
    e.respawnAt = Infinity;
    p.st = 1;
    p.down = DOWN_SECONDS;
    p.prog = 0;
    p.downs++;
    e.hp = 1;
    e.weapon = CRAWL_GUN;
    e.mag[CRAWL_GUN] = WEAPONS[CRAWL_GUN].mag;
    e.spent = false;
    p.tick = (p.tick + 1) & 15;
  }

  private stepWaves(dt: number): void {
    const n = this.players.size;
    if (this.phase === PHASE_PREP) {
      const everyone = [...this.players.values()].every((p) => p.ready || p.st !== 0 || this.host.ents.get(p.slot)?.away === true);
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
    // A fallen foe holds its number until it is gone; with none free the next one waits its turn.
    if (this.spawnIn <= 0 && this.queue.length > 0 && alive < maxAlive(this.wave, n) && this.freeId() >= 0) {
      riseFoe(this, this.queue.shift() as number);
      this.spawnIn = spawnGap(this.wave, n);
    }
  }

  // The calm after a wave: the way out shows up at the last wave of the night.
  private clearWave(): void {
    this.phase = PHASE_PREP;
    this.breakMs = breakBefore(this.wave + 1);
    for (const p of this.players.values()) p.ready = false;
    if (this.wave >= WIN_WAVE && !this.exitOpen) {
      this.exitOpen = true;
      this.breakMs = Math.min(this.breakMs, ESCAPE_BREAK_MS);
      if (GARAGE >= 0) this.doors |= 1 << GARAGE;
      this.applyWorld();
    }
  }

  private startWave(): void {
    this.wave++;
    this.phase = PHASE_ON;
    this.special = specialOf(this.wave);
    this.strikeAt = layoutId() === SQUARE_MAP && this.quest.bell === BELL_TOLLS && this.wave % STRIKE_EVERY === 0 ? this.host.t + STRIKE_DELAY_MS : NO_STRIKE;
    this.queue = queueOf(planWave(this.wave, this.players.size, this.grid === 2), this.rnd);
    this.spawnIn = firstSpawnIn(this.wave);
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

  // Every window that could be used, for a foe that has to start again well away from anybody.
  allEntries(): number[] {
    return openEntries(this.doors);
  }

  // The window a foe is to come by first, then the others the wave uses, then the rest: a spot is looked for in that order.
  entryOrder(): number[] {
    const live = this.activeOpenings();
    const first = quietEntry(live, this.foes, this.rnd);
    return [first, ...live.filter((o) => o !== first), ...this.allEntries().filter((o) => !live.includes(o))];
  }

  activeOpenings(): number[] {
    return liveEntries(this.doors, this.targets());
  }

  openDoors(ids: number[]): void {
    for (const id of ids) this.doors |= 1 << id;
    this.doors = openBetween(this.doors);
    this.applyWorld();
  }

  // `at` puts it somewhere already, and inside means it is in the station and goes straight for somebody.
  spawnFoe(kind: number, op?: number, at?: [number, number], inside = false): Foe | null {
    const id = this.freeId();
    if (id < 0) return null;
    const crawler = kind === KIND_CRAWLER;
    const mine = op ?? quietEntry(this.activeOpenings(), this.foes, this.rnd);
    const walksOn = kind === KIND_BOSS && BOSS_AT !== undefined && at === undefined;
    const vent = crawler ? ventEntry(this.doors, this.targets(), this.rnd) : -1;
    const spots = crawler ? [[VENTS[vent].base[0] + (this.rnd() - 0.5) * 6, VENTS[vent].base[1] + Math.sign(VENTS[vent].base[1] - VENTS[vent].hatch[1] || 1) * 3]] : spawnSpots(OPENINGS[mine]);
    const [x, z] = at ?? (walksOn ? BOSS_AT : undefined) ?? (spots[Math.floor(this.rnd() * spots.length)] as [number, number]);
    const g = growth(kind, Math.max(1, this.wave), Math.max(1, this.players.size));
    const f = makeFoe(id, kind, x, z, g.hp, g.speed, mine, this.seq++);
    f.vent = vent;
    f.yaw = Math.atan2(-OPENINGS[mine].dx, -OPENINGS[mine].dz);
    if (kind === KIND_BOSS && this.quest.bell !== BELL_TOLLS) f.hp = f.max = f.max * SILENT_BOSS;
    if (inside || walksOn) {
      f.state = ST_CHASE;
      f.cd = 1;
    }
    this.foes.push(f);
    return f;
  }

  targets(): Target[] {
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

  private fieldCache(): FieldCache {
    // The other map has other nodes, so its routes are worth nothing here.
    if (this.fields?.nav !== stationNav()) this.fields = new FieldCache(stationNav());
    return this.fields;
  }

  private gateKey(): string {
    return `${this.doors}|${this.boards.map((b) => (b <= 0 ? 1 : 0)).join('')}`;
  }

  // Whether somebody can be walked to from a node, with the doors and boards as they stand.
  reaches(): (node: number) => boolean {
    const nav = stationNav();
    const fields = this.targets().map((t) => this.fieldCache().forTarget(nodeAt(nav, t.x, t.z, t.y), this.gates, this.gateKey()));
    return (node) => fields.some((f) => f.cost[node] < Infinity);
  }

  private foeCtx(): FoeCtx {
    const nav = stationNav();
    const cache = this.fieldCache();
    const gateKey = this.gateKey();
    const wailing = this.foes.some((f) => f.kind === KIND_WAILER && f.state !== ST_DYING);
    return {
      world: this.host.world.foeView ?? this.host.world, nav, gates: this.gates,
      fieldTo: (f, x, z, y) => {
        const node = nodeAt(nav, x, z, y);
        return f.state === ST_WALK || f.state === ST_TEAR ? cache.forSpot(node) : cache.forTarget(node, this.gates, gateKey);
      }, boards: this.boards, targets: this.targets(), foes: this.foes, rnd: this.rnd,
      slow: this.gifts.active(BUFF_THAW) ? THAW_SLOW : 1, cry: (wailing ? 1.25 : 1) * tollPace(this), tearMul: this.iron ? IRON_TEAR : 1, wave: this.wave,
      stage: (f) => this.stage(f),
      strike: (f, t, mul = 1) => this.hurt(t.slot, FOES[f.kind].damage * mul * (1 + 0.03 * (this.wave - 1)), f),
      hurtAt: (f, t, mul) => this.hurt(t.slot, FOES[f.kind].damage * mul * (1 + 0.03 * (this.wave - 1)), f),
      summon: (f, kind, n) => {
        if (f.kind !== KIND_BOSS || this.quest.bell === BELL_TOLLS) runSummon(this, f, kind, n);
      },
      burst: (f) => {
        if (f.state !== ST_DYING) this.kills++;
        this.fire.burst(f, -1);
      },
      room: () => Math.min(maxAlive(this.wave, this.players.size), 31) - this.foes.filter((o) => o.state !== ST_DYING).length,
      boardOff: (op) => {
        this.boards[op] = Math.max(0, this.boards[op] - 1);
        this.applyWorld();
      },
    };
  }

  private stepFoes(dt: number): void {
    this.fieldCache().tick(dt);
    const ctx = this.foeCtx();
    const waiting = this.foes.filter((f) => f.kind !== KIND_CRAWLER && (f.state === ST_WALK || f.state === ST_TEAR));
    for (const op of OPENINGS) {
      waiting.filter((f) => f.op === op.id).sort((a, b) => a.seq - b.seq).forEach((f, i) => (f.rank = i));
    }
    spreadQueues(waiting, this.activeOpenings());
    for (const f of this.foes) {
      if (listens(this, f)) {
        listen(f, dt);
        continue;
      }
      stepFoe(f, dt, ctx);
      watchProgress(this, f, dt);
      if (f.lost >= LOST_SECONDS) putFoeBack(this, f);
    }
    this.foes = this.foes.filter((f) => f.state !== ST_DYING || f.t < DEAD_MS / 1000);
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