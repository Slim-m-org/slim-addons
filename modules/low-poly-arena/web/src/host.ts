import { Ballots, type Plan } from './ballot.ts';
import { BotBrain, type Other } from './bot.ts';
import { LEVEL_NORMAL, profileOf } from './botlevel.ts';
import { Bombs } from './bombs.ts';
import { BLADE, cadence, damageAt, partMul, eyeHeight, lineOfSight, loadedBy, MELEE, MELEE_KINDS, pelletDirs, reloadFor, reloadSeconds, raycastWorld, SHOT_ANGLE, shotGap, SNIPER, STAB, strikeDirs, WEAPONS } from './combat.ts';
import { BACKSTAB_DAMAGE, swingTarget } from './meleehit.ts';
import {
  BOT_FILL_TOTAL, BOT_NAMES, BOTS_ALONE, BOTS_FILL, BOTS_OFF, DUEL_SEATS, FRAME_BUDGET, HISTORY_MS, INTERMISSION_MS, MAP_COOLDOWN_MS, COUNT_MAX, ROUND_MAX, MAX_HP, MAX_HUMANS, MAX_SLOTS, PICKUP_RADIUS,
  PICKUP_RESPAWN_MS, PROTECT_MS, RESPAWN_MS, REWIND_MS, SIM_DT, STRESS_BOTS,
} from './consts.ts';
import { GRENADE_KILL, GRENADE_WIRE_W, GRENADES_PER_LIFE, lobTo, type GrenadeThrow } from './grenades.ts';
import { easeStance, rayEntity, STRIDE, UPRIGHT, type Pose, type Stance } from './hitbox.ts';
import { camoOf, setCamo } from './camowire.ts';
import { Seats } from './seats.ts';
import { Limiter } from './succession.ts';
import { setTeamOfEnt, teamOfEnt } from './teams.ts';
import { chooseKit } from './loadout.ts';
import { acceptsMap, levelOf, mapOwner, modeOf, MODE_BOMB, MODE_FFA, type GameMode } from './modes.ts';
import { activateLayout, FROSTLINE_MAP, SQUARE_MAP } from './survival/layout.ts';
import { instanceOf, navOf } from './maps.ts';
import { BOMB_MAP } from './bomb/map.ts';
import { JUNCTION_MAP } from './bomb/junction.ts';
import { PINE_MAP } from './creek.ts';
import { Streaks, type KsState, type Sentry } from './streaks.ts';
import { EMPTY_STREAKS, streakJson, type StreakFrame } from './streakwire.ts';
import { MAX_DMG, MAX_SPEED, WIRE_SLACK } from './consts.ts';
import { newBody, overlapping, bodyHeight, type Body } from './physics.ts';
import { dirFrom, cleanName, lerpAngle, TAU, wrapAngle } from './util.ts';
import { mulberry32, lerp } from '../../../../web-shared/src/util.ts';
import {
  encode, PROTO, PROTO_JUNCTION, PROTO_PINE, PROTO_SQUARE, MAPS_BEFORE_MK, PINE_REV, SQUARE_REV, BOMB_REV, FLAG_ZIP, GRENADE_SHIFT, throwToWire, FLAG_ALIVE, FLAG_PLAYING, FLAG_WATCH, FLAG_BOT, FLAG_CROUCH, FLAG_GROUND, FLAG_PROTECT, FLAG_QUEUE, FLAG_RELOAD, FLAG_SCOPE, shotToWire,
  type CmdMsg, type EntRec, type GameEvent, type RosterMsg, type ShotClaim, type ShotRec, type StateMsg,
} from './wire.ts';
import { groundAt, type World } from './world.ts';
import { onCable, ZIP_SPEED } from './zipline.ts';

interface Sample extends Pose { t: number }

export interface HostEnt {
  // The page reported itself hidden: it counts as away for votes until it speaks again.
  away?: boolean;
  // Shots in a row of the gun that spins up.
  row?: number;
  slot: number;
  kind: 0 | 1;
  peer: string;
  name: string;
  body: Body;
  yaw: number;
  pitch: number;
  hp: number;
  alive: boolean;
  weapon: number;
  kills: number;
  deaths: number;
  respawnAt: number;
  protectUntil: number;
  rc: number;
  lastFire: number[];
  // When each weapon is next due by the claimed rate; a late burst of claims may run this far ahead.
  fireTat: number[];
  // Metres the body may still cover before it counts as too fast.
  ground: number;
  mag: number[];
  reloadUntil: number[];
  reloadFrom: number[];
  hist: Sample[];
  stance: Stance;
  phase: number;
  lastStateT: number;
  // Whether the page has sent a state yet, and whether it said it can play the Square.
  stated?: boolean;
  sq?: boolean;
  bz?: boolean;
  // How many maps the page knows, by wire id.
  mk?: number;
  // The page knows Pine Ridge's river valley.
  pr?: boolean;
  rejects: number;
  seen: number[];
  reloading: boolean;
  reloads: number;
  // A shot has been fired since the guns were last filled.
  spent: boolean;
  scoped: boolean;
  brain?: BotBrain;
  fireLeft: number;
  waiting: boolean;
  // Playing, but both seats of a duel are taken.
  queued: boolean;
  seatOrder: number;
  nades: number;
  lastThrow: number;
  seenThrows: number[];
  zip: boolean;
  // Where a mode that ranks players keeps its place for them, and the killstreak state.
  level?: number;
  ks?: KsState;
}

// A bad line delivers a stalled second's claims in one go, and this is how many of them are believed at once.
// A page may send a burst of commands, then a few a second; states come at 20 a second.
const CMD_BURST = 12;
const CMD_PER_SECOND = 4;
const STATE_BURST = 60;
const STATE_PER_SECOND = 40;
const FIRE_SLACK_MS = 550;
// A bot trigger finger is slower than a person's; a shotgun is pumped as fast, and a spooling gun is never held hot.
function botGap(w: typeof WEAPONS[number]): number {
  if (w.spool) return w.spool.slow + w.interval;
  return w.pellets > 1 ? w.interval * 1.2 : cadence(w) * 1.8;
}
const MELEE_SLACK_MS = 150;
const SLOW_GUN_SLACK_MS = 300;

export interface HostOptions { rnd?: () => number; bots?: number; level?: number }

// How far a frozen body may seem to drift in a state before the state is refused.
const FROZEN_SLACK = 0.5;
// Where a room goes when a page that cannot play Pine Ridge is in it, and how long the roster says why after a refusal.
const PINE_FALLBACK = 0;
const PINE_NOTICE_MS = 5000;

export class Host {
  t = 0;
  readonly ents = new Map<number, HostEnt>();
  phase: 0 | 1 = 0;
  round = 1;
  roundWinner = -1;
  clockMs: number;
  stress = false;
  bots: number;
  level = LEVEL_NORMAL;
  mode = MODE_FFA;
  // What a mode keeps for itself, by name.
  readonly ext: Record<string, unknown> = {};
  private pkAvail: boolean[] = [];
  private pkRespawn: number[] = [];
  private seatSeq = 0;
  private mapChangedAt = -1e9;
  private modeChangedAt = -Infinity;
  // A switch asked for too soon after the last one; only the newest is kept.
  readonly ballots = new Ballots(this);
  private later: { at: number; go: () => void } | null = null;
  private pineRefusedAt = -1e9;
  private events: GameEvent[] = [];
  readonly streaks = new Streaks(this);
  private shots: ShotRec[] = [];
  private tick = 0;
  private readonly bombs = new Bombs({
    now: () => this.t,
    world: () => this.world,
    open: () => this.phase === 0 && !this.rules.fixedLoadout && this.rules.frozen?.(this) !== true,
    ents: () => this.ents.values(),
    blast: (by, at) => {
      this.rules.blast?.(this, by, at);
      return this.rules.noPvp === true;
    },
    hurt: (victim, amount, by, x, z) => this.damage(victim, amount, by, GRENADE_KILL, false, [x, 0, z]),
  });
  readonly seats = new Seats();
  // Which host's game this is; a host that takes over carries on from one above the newest it found.
  epoch = 0;
  private readonly cmdLimit = new Limiter(CMD_BURST, CMD_PER_SECOND);
  private readonly stateLimit = new Limiter(STATE_BURST, STATE_PER_SECOND);
  rosterDirty = true;
  private rosterTimer = 0;
  private snapAcc = 0;
  private readonly rnd: () => number;
  readonly stats = { shotsAccepted: 0, shotsRejected: 0, stateRejected: 0 };

  constructor(public world: World, opts: HostOptions = {}) {
    activateLayout(world.id);
    this.rnd = opts.rnd ?? Math.random;
    this.bots = opts.bots ?? BOTS_FILL;
    this.level = opts.level ?? LEVEL_NORMAL;
    this.clockMs = world.matchMs;
    this.stockPickups();
  }

  private stockPickups(): void {
    this.pkAvail = this.world.pickups.map(() => true);
    this.pkRespawn = this.world.pickups.map(() => 0);
  }

  get random(): () => number {
    return this.rnd;
  }

  pushEvent(e: GameEvent): void {
    this.events.push(e);
  }

  // A seated or watching page that has spoken and does not know the Square, so Long Night has to stay on Frostline for it.
  oldPageHere(): boolean {
    return this.humans().some((e) => e.stated === true && e.sq !== true);
  }

  // A page from before the 5v5 mode cannot read its rooms, so the mode is not started while one is here.
  bombWaits(): boolean {
    return this.humans().some((e) => e.stated === true && e.bz !== true);
  }

  // Every seated or watching page that has spoken knows this map.
  allKnow(id: number): boolean {
    return this.humans().every((e) => e.stated !== true || (e.mk ?? MAPS_BEFORE_MK) > id);
  }

  // Pine Ridge is left, or was just refused, for a page that cannot play it: the roster says so for a few seconds.
  private pineWaits(): boolean {
    return (this.world.id === PINE_MAP || this.t - this.pineRefusedAt < PINE_NOTICE_MS) && this.oldPineHere();
  }

  // A page from before Pine Ridge's river, which would walk the old valley in a room on the new one.
  oldPineHere(): boolean {
    return this.humans().some((e) => e.stated === true && e.pr !== true);
  }

  private playable(id: number): number {
    if (id === SQUARE_MAP && this.oldPageHere()) return FROSTLINE_MAP;
    if (id === PINE_MAP && this.oldPineHere()) {
      this.pineRefusedAt = this.t;
      // Already on Pine Ridge the round under way finishes; only newRound() moves it.
      return this.world.id;
    }
    return id === JUNCTION_MAP && !this.allKnow(JUNCTION_MAP) ? BOMB_MAP : id;
  }

  // The version the roster says: the map's own when an older page cannot follow it, else the mode's.
  private protoNow(): number {
    if (this.world.id === SQUARE_MAP) return PROTO_SQUARE;
    if (this.world.id === JUNCTION_MAP) return PROTO_JUNCTION;
    if (this.world.id === PINE_MAP) return PROTO_PINE;
    return this.rules.proto ?? PROTO;
  }

  humans(): HostEnt[] {
    return [...this.ents.values()].filter((e) => e.kind === 0);
  }

  byPeer(peer: string): HostEnt | undefined {
    return this.humans().find((e) => e.peer === peer);
  }

  private freeSlot(): number {
    for (let i = 0; i < MAX_SLOTS; i++) if (!this.ents.has(i)) return i;
    return -1;
  }

  private makeEnt(kind: 0 | 1, peer: string, name: string, slot: number): HostEnt {
    const ent: HostEnt = {
      slot, kind, peer, name, body: newBody(0, 0, 0), yaw: 0, pitch: 0, hp: MAX_HP, alive: true, weapon: this.world.loadout[0], kills: 0, deaths: 0,
      respawnAt: 0, protectUntil: 0, rc: 1, lastFire: WEAPONS.map(() => -1e9), fireTat: WEAPONS.map(() => 0), ground: MAX_SPEED, mag: WEAPONS.map((w) => w.mag), reloadUntil: WEAPONS.map(() => 0), reloadFrom: WEAPONS.map(() => 0),
      hist: [], stance: { ...UPRIGHT }, phase: 0, lastStateT: this.t, rejects: 0, seen: [], reloading: false, reloads: -1, spent: true, scoped: false, fireLeft: 0, waiting: false, queued: false, seatOrder: 0,
      nades: GRENADES_PER_LIFE, lastThrow: -1e9, seenThrows: [], zip: false,
    };
    this.ents.set(slot, ent);
    this.rules.joined?.(this, ent);
    return ent;
  }

  // Players the mode puts on one team never hurt each other.
  allied(a: HostEnt, b: HostEnt): boolean {
    const teamOf = this.rules.teamOf;
    if (!teamOf || a === b) return false;
    const t = teamOf(this, a);
    return t >= 0 && t === teamOf(this, b);
  }

  alliedSlots(a: number, b: number): boolean {
    const x = this.ents.get(a);
    const y = this.ents.get(b);
    return x !== undefined && y !== undefined && this.allied(x, y);
  }

  dirtyRoster(): void {
    this.rosterDirty = true;
  }

  addHuman(peer: string, name: string): HostEnt | null {
    const existing = this.byPeer(peer);
    if (existing) {
      existing.name = name;
      return existing;
    }
    if (this.humans().length >= MAX_HUMANS) return null;
    if (this.humans().length + this.botCount() >= MAX_SLOTS) this.dropBots(1);
    const slot = this.freeSlot();
    if (slot < 0) return null;
    const ent = this.makeEnt(0, peer, cleanName(name), slot);
    ent.waiting = true;
    ent.alive = false;
    this.returnSeat(ent);
    this.rebalanceBots();
    this.rosterDirty = true;
    return ent;
  }

  // A person who is back gets their score, team and ladder place; somebody new never gets another's.
  private returnSeat(ent: HostEnt): void {
    const others = this.humans().filter((e) => e !== ent).map((e) => e.name);
    const seat = this.seats.claim(this.seats.keyOf(ent.peer), ent.name, others);
    if (!seat) return;
    ent.kills = seat.kills;
    ent.deaths = seat.deaths;
    if (modeOf(this.mode).ladder) ent.level = seat.level;
    if (seat.team >= 0 && this.rules.teamOf) setTeamOfEnt(ent, seat.team);
  }

  removeHuman(peer: string): void {
    const ent = this.byPeer(peer);
    if (!ent) return;
    this.cmdLimit.forget(peer);
    this.stateLimit.forget(peer);
    const key = this.seats.keyOf(peer);
    this.seats.leave(ent, ent.level ?? 0, this.rules.teamOf ? teamOfEnt(ent) : -1);
    const twin = key === '' ? undefined : this.humans().find((e) => e !== ent && this.seats.keyOf(e.peer) === key);
    const fresh = twin !== undefined && twin.kills === 0 && twin.deaths === 0 && (twin.level ?? 0) === 0;
    if (twin && fresh) this.returnSeat(twin);
    this.ents.delete(ent.slot);
    this.reseat();
    this.rosterDirty = true;
    this.ballots.settle();
  }

  private botCount(): number {
    return [...this.ents.values()].filter((e) => e.kind === 1).length;
  }

  // Returns how many went; a mode of rounds keeps the bots it cannot lose mid-round for later.
  private dropBots(n: number): number {
    const rank = (e: HostEnt): number | null => (this.rules.botDropRank ? this.rules.botDropRank(this, e) : 0);
    const bots = [...this.ents.values()]
      .filter((e) => e.kind === 1 && rank(e) !== null)
      .sort((a, b) => (rank(b) ?? 0) - (rank(a) ?? 0) || a.kills - b.kills)
      .slice(0, n);
    for (const b of bots) this.ents.delete(b.slot);
    return bots.length;
  }

  private wantedBots(): number {
    const people = this.humans();
    const playing = people.filter((e) => !e.waiting).length;
    if (this.rules.noBots) return 0;
    const extra = this.stress && !this.world.duel ? STRESS_BOTS : 0;
    if (this.bots === BOTS_OFF || (this.bots === BOTS_ALONE && playing > 1)) return extra;
    if (this.world.duel) return Math.max(0, DUEL_SEATS - Math.max(1, playing));
    const here = this.rules.fillByPlayers ? people.filter((e) => !e.waiting && !e.queued).length : people.length;
    return Math.max(0, (this.rules.botFill ?? BOT_FILL_TOTAL) - here) + extra;
  }

  // Seats people in the order they pressed Play. A duel that gets a new pair of people starts over for them.
  private reseat(): void {
    const playing = this.humans().filter((e) => !e.waiting).sort((a, b) => a.seatOrder - b.seatOrder);
    const seats = this.world.duel ? DUEL_SEATS : this.rules.seats ?? MAX_HUMANS;
    const seated = playing.filter((e) => !e.queued);
    for (const e of seated.slice(seats)) {
      e.queued = true;
      e.alive = false;
    }
    let called = 0;
    for (const e of playing.filter((p) => p.queued).slice(0, Math.max(0, seats - seated.length))) {
      e.queued = false;
      called++;
      this.enter(e);
    }
    this.rebalanceBots();
    if (called > 0 && this.world.duel && this.phase === 0) this.newRound();
  }

  private contenders(): HostEnt[] {
    return [...this.ents.values()].filter((e) => !e.waiting && !e.queued);
  }

  setBots(mode: number): void {
    if (this.bots === mode) return;
    this.bots = mode;
    this.rebalanceBots();
  }

  get rules(): GameMode {
    return modeOf(this.mode);
  }

  loadoutOf(ent: HostEnt): number[] {
    return this.rules.loadoutFor?.(this, ent) ?? this.world.loadout;
  }

  plan(): Plan {
    return { mode: this.mode, map: this.world.id, bots: this.bots, level: this.level };
  }

  // Everything at once, without the pauses that keep a single player's quick clicks apart.
  applyPlan(p: Plan): void {
    this.setBots(p.bots);
    this.setLevel(p.level);
    this.modeChangedAt = this.mapChangedAt = -1e9;
    this.setMode(p.mode);
    this.mapChangedAt = -1e9;
    if (this.rules.map === undefined || (acceptsMap(this.rules, p.map) && p.map !== this.world.id)) this.setMap(p.map);
  }

  // `onMap` is the map the change is for, when it is a mode's map other than its first.
  setMode(mode: number, onMap?: number): void {
    if (mode === MODE_BOMB && this.bombWaits()) return;
    this.later = null;
    if (this.mode === mode) return;
    const ready = this.modeChangedAt + MAP_COOLDOWN_MS;
    if (this.t < ready) {
      this.later = { at: ready, go: () => this.setMode(mode, onMap) };
      return;
    }
    this.modeChangedAt = this.t;
    const left = this.rules;
    this.mode = mode;
    this.phase = 0;
    const misfit = acceptsMap(left, this.world.id) || (this.world.duel && this.rules.noDuel);
    const asked = onMap !== undefined && acceptsMap(this.rules, onMap) ? onMap : this.rules.map;
    const wanted = asked === undefined ? undefined : this.playable(asked);
    const map = wanted ?? (misfit ? 0 : undefined);
    if (map !== undefined && map !== this.world.id) this.setMap(map, true);
    else {
      this.newRound();
      this.round = 1;
    }
    this.rosterDirty = true;
  }

  setMap(want: number, force = false): void {
    const id = this.playable(want);
    if (!force) this.later = null;
    if (id === this.world.id) return;
    const ready = this.mapChangedAt + MAP_COOLDOWN_MS;
    if (!force && this.t < ready) {
      this.later = { at: ready, go: () => this.setMap(id) };
      return;
    }
    const owner = mapOwner(id);
    if (owner >= 0 && owner !== this.mode) {
      this.setMode(owner, id);
      return;
    }
    this.mapChangedAt = this.t;
    this.phase = 0;
    if (this.rules.map !== undefined && !acceptsMap(this.rules, id)) this.mode = MODE_FFA;
    this.world = instanceOf(id);
    if (this.world.duel && this.rules.noDuel) this.mode = MODE_FFA;
    this.stockPickups();
    this.shots = [];
    this.events = [];
    this.bombs.clear();
    for (const e of [...this.ents.values()]) if (e.kind === 1) this.ents.delete(e.slot);
    for (const e of this.ents.values()) e.weapon = this.rules.weaponFor?.(this, e) ?? this.world.loadout[0];
    for (const e of this.humans()) e.queued = e.queued && this.world.duel;
    this.reseat();
    this.newRound();
    this.round = 1;
    this.rosterDirty = true;
  }

  rebalanceBots(): void {
    const want = this.wantedBots();
    let have = this.botCount();
    while (have > want) {
      if (this.dropBots(1) === 0) break;
      have--;
    }
    while (have < want) {
      const slot = this.freeSlot();
      if (slot < 0) break;
      this.addBot(slot);
      have++;
    }
    this.rosterDirty = true;
  }

  private addBot(slot: number, name?: string): HostEnt {
    const used = new Set([...this.ents.values()].map((e) => e.name));
    const free = BOT_NAMES.filter((n) => !used.has(n));
    const nm = name ?? free[Math.floor(this.rnd() * free.length)] ?? `Bot${slot}`;
    const ent = this.makeEnt(1, '', nm, slot);
    ent.brain = this.newBrain();
    this.enter(ent);
    return ent;
  }

  private newBrain(): BotBrain {
    const p = profileOf(this.level);
    const skill = p.skillMin + this.rnd() * (p.skillMax - p.skillMin);
    return new BotBrain(this.world, navOf(this.world.id), mulberry32(Math.floor(this.rnd() * 0xffffffff)), skill, 0, this.level);
  }

  setLevel(level: number): void {
    if (this.level === level) return;
    this.level = level;
    for (const e of this.ents.values()) if (e.kind === 1) e.brain = this.newBrain();
    this.rosterDirty = true;
  }

  adoptNades(flying: Array<{ slot: number; th: GrenadeThrow; leftMs: number }>): void {
    for (const g of flying) {
      const by = this.ents.get(g.slot);
      if (by) this.bombs.adopt(by, g.th, g.leftMs);
    }
  }

  setStress(on: boolean): void {
    if (this.stress === on) return;
    this.stress = on;
    this.rebalanceBots();
  }

  handleCmd(peer: string, cmd: CmdMsg): void {
    if (cmd.c === 'vis') return this.setAway(peer, cmd.v === 0);
    const sender = this.byPeer(peer);
    if (sender) sender.away = false;
    if (cmd.c === 'suggest' || cmd.c === 'vote') {
      const ent = this.byPeer(peer);
      if (ent && cmd.c === 'suggest') this.ballots.suggest(ent, cmd.plan);
      else if (ent && cmd.c === 'vote') this.ballots.vote(ent, cmd.id, cmd.yes);
      return;
    }
    if (cmd.c === 'camo') {
      const ent = this.byPeer(peer);
      if (ent && camoOf(ent) !== cmd.v) {
        setCamo(ent, cmd.v);
        this.rosterDirty = true;
      }
      return;
    }
    // With company, what everyone plays is put to a vote instead of changed by whoever clicks last.
    if (this.humans().length > 1 && ['stress', 'map', 'mode', 'level', 'bots'].includes(cmd.c)) return;
    if (cmd.c === 'stress') this.setStress(cmd.v === 1);
    else if (cmd.c === 'map') this.setMap(cmd.v);
    else if (cmd.c === 'mode') this.setMode(cmd.v);
    else if (cmd.c === 'kit') {
      const ent = this.byPeer(peer);
      if (ent) chooseKit(this, ent, cmd.p, cmd.s, cmd.h);
    }
    else if (cmd.c === 'level') this.setLevel(cmd.v);
    else if (cmd.c === 'buy') {
      const ent = this.byPeer(peer);
      if (ent) this.rules.buy?.(this, ent, cmd.v);
    }
    else if (cmd.c === 'streak') {
      const ent = this.byPeer(peer);
      if (ent) this.streaks.use(ent, cmd.v);
    }
    else this.setBots(cmd.v);
  }

  private pickSpawn(ent: HostEnt): number {
    const others = [...this.ents.values()].filter((e) => e !== ent && e.alive && !this.allied(ent, e));
    const scored = this.world.spawns.map((s, i) => {
      let nearest = 1e9;
      for (const o of others) nearest = Math.min(nearest, Math.hypot(o.body.x - s.x, o.body.z - s.z, (o.body.y - s.y) * 2));
      const seen = (this.world.duel || this.rules.teamOf !== undefined) && others.some((o) => lineOfSight(this.world, o.body.x, o.body.y + 1.6, o.body.z, s.x, s.y + 1.2, s.z));
      return { i, score: Math.min(nearest, this.world.spawnFar) + this.rnd() * 6 - (seen ? 60 : 0) };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[Math.floor(this.rnd() * Math.min(3, scored.length))].i;
  }

  // Somebody new to the match: on their feet at once, or out until the next round in a mode of rounds.
  private enter(ent: HostEnt): void {
    if (this.rules.lateSpawn?.(this) === false) {
      ent.alive = false;
      return;
    }
    this.spawn(ent);
  }

  spawn(ent: HostEnt): void {
    const s = this.rules.spawnAt?.(this, ent) ?? this.world.spawns[this.pickSpawn(ent)];
    ent.body = newBody(s.x, s.y, s.z);
    ent.yaw = s.yaw;
    ent.pitch = 0;
    ent.hp = MAX_HP;
    ent.weapon = this.rules.weaponFor?.(this, ent) ?? ent.weapon;
    ent.alive = true;
    ent.protectUntil = this.rules.noRespawn ? 0 : this.t + PROTECT_MS;
    ent.rc = (ent.rc + 1) & 255;
    ent.mag = WEAPONS.map((w) => w.mag);
    ent.spent = false;
    ent.reloadUntil = WEAPONS.map(() => 0);
    ent.reloadFrom = WEAPONS.map(() => 0);
    ent.scoped = false;
    ent.nades = GRENADES_PER_LIFE;
    ent.zip = false;
    ent.hist = [];
    ent.stance = { ...UPRIGHT };
    ent.rejects = 0;
    ent.brain?.respawn(s.yaw);
    this.rules.spawned?.(this, ent);
  }

  // One sender's commands and states are limited; the excess is dropped, never queued.
  admit(peer: string, kind: 'cmd' | 'state'): boolean {
    return (kind === 'cmd' ? this.cmdLimit : this.stateLimit).take(peer, this.t);
  }

  setAway(peer: string, away: boolean): void {
    const ent = this.byPeer(peer);
    if (!ent || ent.away === away) return;
    ent.away = away;
    this.ballots.settle();
  }

  // Where everybody was last, for a page that is about to take over.
  records(): EntRec[] {
    return [...this.ents.values()].map((e) => this.recordOf(e));
  }

  handleState(peer: string, msg: StateMsg): void {
    const ent = this.byPeer(peer);
    if (!ent) return;
    ent.stated = true;
    ent.sq = msg.sq === SQUARE_REV;
    ent.bz = msg.bz === BOMB_REV;
    ent.mk = msg.mk ?? MAPS_BEFORE_MK;
    ent.pr = msg.pr === PINE_REV;
    // A page that cannot show the map stands in it without anybody at the keys, so nothing waits for it.
    ent.away = (this.world.id === SQUARE_MAP && !ent.sq) || (this.world.id === PINE_MAP && !ent.pr) || ent.mk <= this.world.id;
    this.rules.onState?.(this, ent, msg);
    const dtMs = Math.max(this.t - ent.lastStateT, 16);
    ent.lastStateT = this.t;
    if (ent.waiting) {
      if ((msg.f & FLAG_PLAYING) === 0) return;
      ent.waiting = false;
      ent.seatOrder = ++this.seatSeq;
      if (this.world.duel) ent.queued = true;
      else this.enter(ent);
      this.reseat();
      this.rosterDirty = true;
      return;
    }
    if (ent.queued) return;
    if (this.loadoutOf(ent).includes(msg.w)) ent.weapon = msg.w;
    if (msg.rc !== ent.rc) return;
    const crouch = (msg.f & FLAG_CROUCH) !== 0;
    const reloading = (msg.f & FLAG_RELOAD) !== 0;
    // A page from before the count can begin a second reload without ever saying it stopped.
    const unseen = !ent.reloading || (ent.mag[ent.weapon] <= 0 && ent.reloadUntil[ent.weapon] === 0);
    const begun = reloading && (msg.rl === undefined ? unseen : msg.rl !== ent.reloads);
    ent.reloading = reloading;
    ent.reloads = msg.rl ?? ent.reloads;
    ent.scoped = (msg.f & FLAG_SCOPE) !== 0;
    if (ent.alive) this.applyPosition(ent, msg, crouch, dtMs);
    // The shots come first: the one that emptied the gun is in the same message as the reload it set off.
    for (const shot of msg.sh) this.handleShot(ent, shot);
    if (begun && !WEAPONS[ent.weapon].melee) {
      ent.reloadFrom[ent.weapon] = this.t;
      ent.reloadUntil[ent.weapon] = this.t + reloadSeconds(WEAPONS[ent.weapon], ent.mag[ent.weapon]) * 1000 * 0.8 * (this.rules.reloadScale?.(this, ent) ?? 1);
    }
    for (const th of msg.g ?? []) this.bombs.claim(ent, th);
  }

  private applyPosition(ent: HostEnt, msg: StateMsg, crouch: boolean, dtMs: number): void {
    const x = msg.p[0] / 100;
    const y = msg.p[1] / 100;
    const z = msg.p[2] / 100;
    if (this.rules.frozen?.(this) === true) {
      this.holdFrozen(ent, msg, crouch, x, y, z);
      return;
    }
    // Only somebody hanging within reach of a cable may move at its speed; the posts and the cable's own pull are why the body test is skipped.
    const rider = msg.z === 1 && onCable(this.world, x, y, z);
    const rate = rider ? Math.max(MAX_SPEED * 1.1, ZIP_SPEED * 1.2) : MAX_SPEED * 1.1;
    const maxH = rate * (dtMs / 1000) + 1.2;
    const moved = Math.hypot(x - ent.body.x, z - ent.body.z);
    // The slack of a single message would add up to a lot of speed, so the ground covered over a second is counted too.
    ent.ground = Math.min(rate + 1.2, ent.ground + rate * (dtMs / 1000));
    const maxV = 14 * (dtMs / 1000) + 1.2;
    const bad = moved > maxH || moved > ent.ground || Math.abs(y - ent.body.y) > maxV
      || Math.abs(x) > this.world.half || Math.abs(z) > this.world.half || y < groundAt(this.world, x, z) - 0.5 || (!rider && overlapping(this.world, x, y + 0.05, z, bodyHeight({ crouch }) - 0.1, WIRE_SLACK));
    if (bad) {
      this.rejectState(ent);
      return;
    }
    ent.rejects = 0;
    ent.ground -= moved;
    ent.zip = rider;
    ent.body.x = x;
    ent.body.y = y;
    ent.body.z = z;
    ent.body.crouch = crouch;
    ent.body.onGround = (msg.f & FLAG_GROUND) !== 0;
    ent.yaw = msg.p[3] / 1000;
    ent.pitch = msg.p[4] / 1000;
  }

  private rejectState(ent: HostEnt): void {
    this.stats.stateRejected++;
    if (++ent.rejects >= 4) {
      ent.rc = (ent.rc + 1) & 255;
      ent.rejects = 0;
    }
  }

  // While a mode freezes everyone the body stays where it is; only looking round is taken, and a claim of movement is refused like any other.
  private holdFrozen(ent: HostEnt, msg: StateMsg, crouch: boolean, x: number, y: number, z: number): void {
    if (Math.hypot(x - ent.body.x, z - ent.body.z) > FROZEN_SLACK || Math.abs(y - ent.body.y) > FROZEN_SLACK) {
      this.rejectState(ent);
      return;
    }
    ent.rejects = 0;
    ent.body.crouch = crouch;
    ent.yaw = msg.p[3] / 1000;
    ent.pitch = msg.p[4] / 1000;
  }

  private handleShot(ent: HostEnt, claim: ShotClaim): void {
    if (!ent.alive || this.phase !== 0 || this.rules.frozen?.(this) === true || ent.seen.includes(claim.n) || (claim.w !== MELEE && !this.loadoutOf(ent).includes(claim.w === STAB ? BLADE : claim.w))) return;
    ent.seen.push(claim.n);
    if (ent.seen.length > 24) ent.seen.shift();
    const w = WEAPONS[claim.w];
    // The blade and the quick strike are one pair of hands.
    const tat = Math.max(w.melee ? Math.max(...MELEE_KINDS.map((k) => ent.fireTat[k])) : ent.fireTat[claim.w], this.t);
    const slack = w.melee ? MELEE_SLACK_MS : cadence(w) > 0.5 ? SLOW_GUN_SLACK_MS : FIRE_SLACK_MS;
    const o: [number, number, number] = [claim.o[0] / 100, claim.o[1] / 100, claim.o[2] / 100];
    const eye = { x: ent.body.x, y: ent.body.y + eyeHeight(ent.body.crouch), z: ent.body.z };
    const tooFar = Math.hypot(o[0] - eye.x, o[1] - eye.y, o[2] - eye.z) > 1.4;
    if (ent.reloadUntil[claim.w] > 0 && this.t >= ent.reloadUntil[claim.w]) {
      ent.mag[claim.w] = w.mag;
      ent.reloadUntil[claim.w] = 0;
    } else if (ent.reloadUntil[claim.w] > 0 && w.shell) {
      ent.mag[claim.w] += loadedBy(w, ent.mag[claim.w], (this.t - ent.reloadFrom[claim.w]) / (800 * (this.rules.reloadScale?.(this, ent) ?? 1)));
      ent.reloadUntil[claim.w] = 0;
    }
    const unlimited = w.melee || this.rules.infiniteAmmo;
    // Two blade blows at once would kill outright, so a late bunch only counts for guns.
    if (tat - this.t > slack || tooFar || (!unlimited && ent.mag[claim.w] <= 0)) {
      this.stats.shotsRejected++;
      return;
    }
    if (!unlimited) {
      ent.mag[claim.w] -= 1;
      ent.spent = true;
    }
    // A spinning gun is held to its spin-up, counted in shots since the last pause.
    const row = w.spool && this.t - ent.lastFire[claim.w] < w.spool.slow * 2000 ? (ent.row ?? 0) + 1 : 0;
    ent.row = row;
    ent.lastFire[claim.w] = this.t;
    const gap = w.spool ? shotGap(w, row, 0) : cadence(w);
    for (const i of w.melee ? MELEE_KINDS : [claim.w]) ent.fireTat[i] = tat + gap * 1000 * 0.8;
    this.stats.shotsAccepted++;
    this.shots.push({ slot: ent.slot, w: claim.w, o: claim.o, yaw: claim.yaw, pitch: claim.pitch, seed: claim.seed });
    this.resolveShot(ent, o, claim.yaw / SHOT_ANGLE, claim.pitch / SHOT_ANGLE, claim.seed, claim.w, claim.at);
  }

  private resolveShot(shooter: HostEnt, o: [number, number, number], yaw: number, pitch: number, seed: number, wi: number, at: number): void {
    const w = WEAPONS[wi];
    const seen = Math.max(this.t - REWIND_MS, Math.min(this.t, at));
    const dmg = new Map<number, { dmg: number; head: boolean }>();
    const posts = new Map<Sentry, number>();
    const targets = [...this.ents.values()].filter((e) => !this.rules.noPvp && e !== shooter && e.alive && this.t >= e.protectUntil && !this.allied(shooter, e)).map((e) => ({ e, pose: poseAt(e, this.t, seen) }));
    for (const d of w.melee ? strikeDirs(yaw, pitch) : pelletDirs(yaw, pitch, seed, w)) {
      const wall = raycastWorld(this.world, o[0], o[1], o[2], d[0], d[1], d[2], w.range);
      const limit = wall ? wall.t : w.range;
      let best = limit;
      let bestEnt: HostEnt | null = null;
      let bestHead = false;
      let bestLimb = false;
      let bestSentry: Sentry | null = null;
      for (const { e, pose } of w.melee ? [] : targets) {
        const hit = rayEntity(o[0], o[1], o[2], d[0], d[1], d[2], pose);
        if (hit && hit.t < best) {
          best = hit.t;
          bestEnt = e;
          bestHead = hit.head;
          bestLimb = hit.limb;
        }
      }
      const post = this.streaks.rayHit(o[0], o[1], o[2], d[0], d[1], d[2], shooter.slot);
      if (post && post.t < best) {
        best = post.t;
        bestEnt = null;
        bestSentry = post.sentry;
      }
      const extra = this.rules.pellet?.(this, shooter, o, d, best, seen, wi);
      if (extra !== undefined && extra < best) {
        best = extra;
        bestEnt = null;
        bestSentry = null;
      }
      if (bestSentry) {
        const had = posts.get(bestSentry) ?? 0;
        posts.set(bestSentry, w.melee ? Math.max(had, damageAt(w, best)) : had + damageAt(w, best));
      }
      else if (bestEnt) {
        const cur = dmg.get(bestEnt.slot) ?? { dmg: 0, head: false };
        cur.dmg = w.melee ? Math.max(cur.dmg, damageAt(w, best)) : cur.dmg + damageAt(w, best) * partMul(w, bestHead ? 'head' : bestLimb ? 'limb' : 'body');
        cur.head = cur.head || bestHead;
        dmg.set(bestEnt.slot, cur);
      }
    }
    if (w.melee) this.swingAt(shooter, o, yaw, wi, targets, dmg);
    for (const [post, d] of posts) this.streaks.hurtSentry(post, d, shooter);
    for (const [slot, d] of dmg) {
      const victim = this.ents.get(slot);
      if (victim) this.damage(victim, d.dmg, shooter, wi, d.head, o);
    }
    this.rules.shotEnd?.(this, shooter, wi);
  }

  // One blow lands on the nearest body inside its cone that is not behind a wall; from behind it kills.
  private swingAt(shooter: HostEnt, o: [number, number, number], yaw: number, wi: number, targets: Array<{ e: HostEnt; pose: Pose }>, dmg: Map<number, { dmg: number; head: boolean }>): void {
    const w = WEAPONS[wi];
    const hit = swingTarget(this.world, o, yaw, w, targets.map((t) => ({ who: t.e, pose: t.pose })));
    if (hit) dmg.set(hit.who.slot, { dmg: hit.contact.behind ? BACKSTAB_DAMAGE : w.damage, head: false });
  }

  private damage(victim: HostEnt, amount: number, attacker: HostEnt, wi: number, head: boolean, o: [number, number, number]): void {
    if (!victim.alive || this.phase !== 0 || this.t < victim.protectUntil || this.allied(attacker, victim)) return;
    const dmg = Math.max(1, Math.round(this.rules.absorb?.(this, victim, amount, head) ?? this.streaks.absorb(victim, amount)));
    victim.hp = Math.max(0, victim.hp - dmg);
    if (attacker !== victim) this.events.push({ k: 'hit', shooter: attacker.slot, victim: victim.slot, dmg: Math.min(MAX_DMG, dmg), head });
    this.events.push({ k: 'hurt', victim: victim.slot, attacker: attacker.slot, dmg: Math.min(MAX_DMG, dmg), ox: Math.round(o[0] * 100), oz: Math.round(o[2] * 100) });
    if (victim.hp > 0) return;
    victim.alive = false;
    victim.deaths++;
    victim.respawnAt = this.t + RESPAWN_MS;
    if (attacker !== victim) attacker.kills++;
    this.events.push({ k: 'kill', killer: attacker.slot, victim: victim.slot, w: wi, head });
    if (attacker === victim) {
      this.streaks.lost(victim);
      return;
    }
    this.rules.onKill?.(this, attacker, victim, wi);
    this.streaks.onKill(attacker, victim, wi);
    if (this.rules.won?.(this, attacker) ?? attacker.kills >= this.world.scoreLimit) this.endRound(attacker);
  }

  // The charge of a mode of rounds going off: the victim's own blast, so nobody is paid for it.
  blast(victim: HostEnt, amount: number, at: [number, number, number]): void {
    this.damage(victim, amount, victim, GRENADE_KILL, false, at);
  }

  private rank(e: HostEnt): number {
    return levelOf(this.rules, e.weapon);
  }

  endRound(winner?: HostEnt): void {
    this.phase = 1;
    this.clockMs = INTERMISSION_MS;
    const sorted = this.contenders().sort((a, b) => this.rank(b) - this.rank(a) || b.kills - a.kills || a.deaths - b.deaths);
    const tied = sorted.length > 1 && this.rank(sorted[0]) === this.rank(sorted[1]) && sorted[0].kills === sorted[1].kills && sorted[0].deaths === sorted[1].deaths;
    let top = winner ?? (tied ? undefined : sorted[0]);
    if (this.rules.coop) top = undefined;
    else if (this.rules.winnerOf) top = this.rules.winnerOf(this, winner);
    this.roundWinner = top ? top.slot : -1;
    this.events.push({ k: 'round', phase: 1, winner: this.roundWinner });
  }

  // Lets the killstreak sentries use the same shot rules as a player.
  fireFrom(shooter: HostEnt, o: [number, number, number], yaw: number, pitch: number, seed: number, weapon: number): void {
    const cm = (v: number): number => Math.round(v * 100);
    this.shots.push({ slot: shooter.slot, w: weapon, o: [cm(o[0]), cm(o[1]), cm(o[2])], yaw: Math.round(wrapAngle(yaw) * SHOT_ANGLE), pitch: Math.round(pitch * SHOT_ANGLE), seed });
    this.resolveShot(shooter, o, yaw, pitch, seed, weapon, this.t);
  }

  emit(ev: GameEvent): void {
    this.events.push(ev);
  }

  private newRound(): void {
    // A run on the Square is not cut short for an old page that joined, but the next one is played where it can join in.
    if (this.world.id === SQUARE_MAP && this.oldPageHere()) {
      this.setMap(FROSTLINE_MAP, true);
      return;
    }
    // The same for a 5v5 match on Kestrel Junction: the match under way finishes, and the next is on Quarry Gate.
    if (this.world.id === JUNCTION_MAP && !this.allKnow(JUNCTION_MAP)) {
      this.setMap(BOMB_MAP, true);
      return;
    }
    // A duel on Pine Ridge finishes its round, and the next is played where an old page walks the same ground.
    if (this.world.id === PINE_MAP && this.oldPineHere()) {
      this.setMap(PINE_FALLBACK, true);
      return;
    }
    if (this.mode === MODE_BOMB && this.bombWaits()) {
      this.modeChangedAt = -1e9;
      this.setMode(MODE_FFA);
      return;
    }
    if (this.phase === 1) this.rotateDuel();
    this.phase = 0;
    this.bombs.clear();
    this.round = this.round >= ROUND_MAX ? 1 : this.round + 1;
    this.clockMs = this.world.matchMs;
    this.pkAvail.fill(true);
    this.streaks.reset();
    this.rules.onRoundStart?.(this);
    this.seats.clearAway();
    if (!this.world.duel && this.humans().some((e) => e.queued)) this.reseat();
    for (const e of this.ents.values()) {
      e.kills = 0;
      e.deaths = 0;
      if (!e.waiting && !e.queued) this.spawn(e);
    }
    this.roundWinner = -1;
    this.events.push({ k: 'round', phase: 0, winner: -1 });
  }

  // The winner stays on; the loser goes to the back of the queue when somebody is waiting.
  private rotateDuel(): void {
    const line = this.humans().filter((e) => e.queued).sort((a, b) => a.seatOrder - b.seatOrder);
    if (!this.world.duel || line.length === 0) return;
    const seated = this.contenders().filter((e) => e.kind === 0).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    const loser = seated[1];
    if (loser) {
      loser.queued = true;
      loser.alive = false;
      loser.seatOrder = ++this.seatSeq;
    }
    line[0].queued = false;
    this.rosterDirty = true;
  }

  step(dt = SIM_DT): void {
    this.t += dt * 1000;
    if (this.later && this.t >= this.later.at) this.later.go();
    this.ballots.step();
    // With nobody to duel, or only practice bots, a room left on Pine Ridge for an old page waits a whole round or forever.
    if (this.world.id === PINE_MAP && this.phase === 0 && this.contenders().filter((e) => e.kind === 0).length <= 1 && this.oldPineHere()) this.setMap(PINE_FALLBACK, true);
    // One person alone with the bots off is waiting for company, so the match does not run out.
    if (this.phase === 1 || this.contenders().length > 1) this.clockMs -= dt * 1000;
    if (this.clockMs <= 0 && !(this.phase === 0 && this.rules.ownClock)) {
      if (this.phase === 0) this.endRound();
      else this.newRound();
    }
    const list = [...this.ents.values()];
    const others: Other[] = list.filter((e) => e.alive).map((e) => ({ slot: e.slot, x: e.body.x, y: e.body.y, z: e.body.z, crouch: e.body.crouch }));
    const health = this.world.pickups.filter((p, i) => p.kind === 0 && this.pkAvail[i]);
    for (const e of list) {
      if (!e.alive && !e.waiting && !e.queued && this.t >= e.respawnAt && this.phase === 0 && !this.rules.noRespawn) this.spawn(e);
      if (e.kind === 1 && e.alive) this.stepBot(e, dt, others.filter((o) => o.slot !== e.slot && !this.alliedSlots(e.slot, o.slot)), health);
    }
    this.stepPickups(list);
    this.bombs.step();
    this.streaks.step(dt);
    this.rules.step?.(this, dt);
    this.snapAcc += dt;
    this.rosterTimer += dt;
  }

  private stepBot(e: HostEnt, dt: number, others: Other[], health: Array<{ x: number; y: number; z: number }>): void {
    const brain = e.brain!;
    if (this.rules.frozen?.(this) === true) return;
    brain.order = this.rules.botOrder?.(this, e) ?? null;
    const out = brain.think(dt, { x: e.body.x, y: e.body.y, z: e.body.z, crouch: e.body.crouch, hp: e.hp, weapon: e.weapon, mag: e.mag[e.weapon], nades: this.phase === 0 ? e.nades : 0, fixed: this.rules.fixedLoadout === true || this.rules.keepWeapon === true }, others, health);
    if (out.lob) this.botThrow(e, out.lob);
    brain.move(e.body, out, dt);
    e.zip = brain.riding;
    e.yaw = out.input.yaw;
    e.pitch = out.pitch;
    if (out.weapon !== e.weapon && this.t > e.lastFire[e.weapon] + 300 && this.loadoutOf(e).includes(out.weapon)) e.weapon = out.weapon;
    // Its scope catches the light from the moment it has somebody in it, well before the shot.
    e.scoped = e.weapon === SNIPER && out.target >= 0;
    const w = WEAPONS[e.weapon];
    if (e.reloadUntil[e.weapon] > 0 && this.t >= e.reloadUntil[e.weapon]) {
      e.mag[e.weapon] = w.mag;
      e.reloadUntil[e.weapon] = 0;
    }
    if (out.reload && e.reloadUntil[e.weapon] === 0 && !w.melee) e.reloadUntil[e.weapon] = this.t + reloadFor(w, e.mag[e.weapon]) * 1000;
    e.reloading = e.reloadUntil[e.weapon] > 0;
    const unlimited = w.melee || this.rules.infiniteAmmo;
    if (!out.fire || this.phase !== 0 || (!unlimited && e.mag[e.weapon] <= 0) || e.reloading) return;
    if (this.t - e.lastFire[e.weapon] < botGap(w) * 1000) return;
    e.lastFire[e.weapon] = this.t;
    if (!unlimited) e.mag[e.weapon]--;
    const eye: [number, number, number] = [e.body.x, e.body.y + eyeHeight(e.body.crouch), e.body.z];
    const seed = Math.floor(this.rnd() * 0xffffffff);
    this.shots.push({ slot: e.slot, w: e.weapon, o: [Math.round(eye[0] * 100), Math.round(eye[1] * 100), Math.round(eye[2] * 100)], yaw: Math.round(wrapAngle(e.yaw) * SHOT_ANGLE), pitch: Math.round(e.pitch * SHOT_ANGLE), seed });
    this.resolveShot(e, eye, e.yaw, e.pitch, seed, e.weapon, this.t);
  }

  private botThrow(e: HostEnt, at: { x: number; y: number; z: number }): void {
    const from: [number, number, number] = [e.body.x, e.body.y + eyeHeight(e.body.crouch), e.body.z];
    const th = lobTo(this.world, from, [at.x, at.y, at.z], (this.tick * 64 + e.slot) & 0xffffff);
    if (th) this.bombs.launch(e, th);
  }

  private stepPickups(list: HostEnt[]): void {
    this.world.pickups.forEach((p, i) => {
      if (!this.pkAvail[i]) {
        if (this.t >= this.pkRespawn[i]) this.pkAvail[i] = true;
        return;
      }
      for (const e of list) {
        if (!e.alive || Math.hypot(e.body.x - p.x, e.body.z - p.z) > PICKUP_RADIUS || Math.abs(e.body.y - p.y) > 1.2) continue;
        if (p.kind === 0 && e.hp >= MAX_HP) continue;
        if (p.kind === 1 && e.kind === 1) continue;
        if (p.kind === 0) e.hp = Math.min(MAX_HP, e.hp + 50);
        else e.nades = GRENADES_PER_LIFE;
        this.pkAvail[i] = false;
        this.pkRespawn[i] = this.t + PICKUP_RESPAWN_MS;
        this.events.push({ k: 'pickup', idx: i, slot: e.slot });
        break;
      }
    });
  }

  private flagsOf(e: HostEnt): number {
    return (e.alive ? FLAG_ALIVE : 0) | (e.waiting ? FLAG_WATCH : 0) | (e.body.crouch ? FLAG_CROUCH : 0) | (e.body.onGround ? FLAG_GROUND : 0)
      | (this.t < e.protectUntil ? FLAG_PROTECT : 0) | (e.kind === 1 ? FLAG_BOT : 0) | (e.reloading ? FLAG_RELOAD : 0)
      | (e.scoped && e.alive ? FLAG_SCOPE : 0) | (e.queued ? FLAG_QUEUE : 0) | (e.zip && e.alive ? FLAG_ZIP : 0) | (Math.min(3, this.rules.fixedLoadout ? 0 : e.nades) << GRENADE_SHIFT);
  }

  private recordOf(e: HostEnt): EntRec {
    return {
      slot: e.slot, x: Math.round(e.body.x * 100), y: Math.round(e.body.y * 100), z: Math.round(e.body.z * 100),
      yaw: Math.round(wrapAngle(e.yaw) * 1000), pitch: Math.round(e.pitch * 1000), flags: this.flagsOf(e), hp: Math.round(e.hp), w: e.weapon,
      kills: Math.min(e.kills, COUNT_MAX), deaths: Math.min(e.deaths, COUNT_MAX), rc: e.rc, ph: Math.round(e.phase * 100),
    };
  }

  snapshotDue(): boolean {
    return this.snapAcc >= 0.05 - 1e-9;
  }

  rosterDue(): boolean {
    return this.rosterDirty || this.rosterTimer >= 1;
  }

  pickupMask(): number {
    return this.pkAvail.reduce((m, a, i) => (a ? m | (1 << i) : m), 0) >>> 0;
  }

  // Frames are split by size so that a room with many bots stays under the frame limit.
  buildSnapshot(): string[] {
    this.snapAcc = 0;
    this.tick++;
    for (const e of this.ents.values()) {
      const last = e.hist[e.hist.length - 1];
      const gap = last ? Math.max(1, this.t - last.t) : 50;
      const speed = last ? (Math.hypot(e.body.x - last.x, e.body.z - last.z) / gap) * 1000 : 0;
      e.phase = (e.phase + (speed * gap * STRIDE) / 1000) % TAU;
      e.stance = easeStance(e.stance, { crouch: e.body.crouch, ground: e.body.onGround, speed }, gap / 1000);
      e.hist.push({ t: this.t, speed, ...standing(e) });
      while (e.hist.length && this.t - e.hist[0].t > HISTORY_MS) e.hist.shift();
    }
    const recs = [...this.ents.values()].map((e) => encode(shotlessRec(this.recordOf(e))));
    const ev = this.events.splice(0, 24).map(eventToWire);
    const sh = this.shots.splice(0, 30).map(shotToWire);
    const gr = this.bombs.take().map((r) => throwToWire(r.slot, r.th, r.t));
    const sk = streakJson(this.streaks.snapshot());
    const z = this.rules.frame?.(this);
    const ts = this.rules.teamScores?.(this);
    const rf = this.rules.roundFrame?.(this);
    const zText = (z === undefined ? '' : `,"z":${encode(z)}`) + (ts ? `,"ts":${encode(ts)}` : '') + (rf === undefined ? '' : `,"rf":${encode(rf)}`);
    const extra = encode(ev).length + encode(sh).length + encode(gr).length + sk.length + zText.length + 7;
    const chunks: string[][] = [[]];
    let size = extra + 140;
    for (const r of recs) {
      if (size + r.length + 1 > FRAME_BUDGET && chunks[chunks.length - 1].length > 0) {
        chunks.push([]);
        size = 140;
      }
      chunks[chunks.length - 1].push(r);
      size += r.length + 1;
    }
    const m = `[${this.phase},${Math.min(3600000, Math.max(0, Math.round(this.clockMs)))},${Math.min(this.round, ROUND_MAX)}]`;
    return chunks.map((c, i) => `{"t":"w","k":${this.tick},"T":${Math.round(this.t)},"part":${i},"parts":${chunks.length},"e":[${c.join(',')}],"ev":${i === 0 ? encode(ev) : '[]'},"sh":${i === 0 ? encode(sh) : '[]'}${i === 0 && gr.length ? `,"gr":${encode(gr)}` : ''}${i === 0 ? zText : ''},${i === 0 && sk ? `${sk},` : ''}"pk":${this.pickupMask()},"m":${m}}`);
  }

  // `publish` false reads the roster for somebody who asked, leaving the next broadcast due.
  buildRoster(publish = true): string {
    if (publish) {
      this.rosterDirty = false;
      this.rosterTimer = 0;
    }
    const list = [...this.ents.values()];
    const s = list.map((e) => [e.slot, e.kind, e.kind === 0 ? e.peer : e.name]);
    const tm = this.rules.teamRoster?.(this, list);
    const ts = this.rules.teamScores?.(this);
    const pt = this.pkRespawn.map((r, i) => (this.pkAvail[i] ? 0 : Math.max(1, Math.round(r - this.t))));
    const sv = this.rules.save?.(this);
    const rs = this.rules.roundSave?.(this);
    const bl = this.ballots.save();
    const rt = this.ballots.saveRetry();
    const cm = list.map(camoOf);
    const mb = list.map((e) => (e.kind === 0 ? this.seats.keyOf(e.peer) : ''));
    const aw = this.seats.toWire();
    return encode({ t: 'r', pv: this.protoNow(), nh: 1, ...(this.oldPageHere() ? { ol: 1 } : {}), ...(this.mode === MODE_BOMB && !this.allKnow(JUNCTION_MAP) ? { oj: 1 } : {}), ...(this.pineWaits() ? { op: 1 } : {}), k: this.tick, ep: this.epoch, s, m: [this.phase, Math.max(0, Math.round(this.clockMs)), Math.min(this.round, ROUND_MAX)], pt, x: this.stress ? 1 : 0, o: [this.world.id, this.bots, this.mode], ...(this.level === LEVEL_NORMAL ? {} : { dl: this.level }), ...(this.phase === 1 ? { rw: this.roundWinner } : {}), ...(bl ? { bl } : {}), ...(rt ? { rt } : {}), ...(cm.some((c) => c > 0) ? { cm } : {}), ...(mb.some((k) => k !== '') ? { mb } : {}), ...(aw.length > 0 ? { aw } : {}), ...(sv === undefined ? {} : { sv }), ...(rs === undefined ? {} : { rs }), ...(tm ? { tm, ts } : {}) });
  }

  // The next host rebuilds the room from the last roster and the last positions it saw.
  adopt(roster: RosterMsg, recs: Map<number, EntRec>, peers: Map<string, string>, elapsedMs: number, streaks: StreakFrame = EMPTY_STREAKS, seen?: unknown): void {
    this.ents.clear();
    this.bombs.clear();
    if (this.world.id !== roster.o[0]) this.world = instanceOf(roster.o[0]);
    this.bots = roster.o[1];
    this.level = roster.dl ?? LEVEL_NORMAL;
    this.mode = this.world.duel && modeOf(roster.o[2]).noDuel ? MODE_FFA : roster.o[2];
    this.stockPickups();
    this.phase = roster.m[0] as 0 | 1;
    this.clockMs = Math.min(this.phase === 0 ? this.world.matchMs : INTERMISSION_MS, Math.max(1000, roster.m[1] - elapsedMs));
    this.round = Math.min(Math.max(1, roster.m[2]), ROUND_MAX);
    this.roundWinner = this.phase === 1 ? (roster.rw ?? -1) : -1;
    this.stress = roster.x === 1;
    roster.pt.forEach((remaining, i) => {
      if (i < this.pkAvail.length) {
        this.pkAvail[i] = remaining === 0;
        this.pkRespawn[i] = this.t + remaining;
      }
    });
    for (const [at, entry] of roster.s.entries()) {
      const rec = recs.get(entry.slot);
      let ent: HostEnt;
      if (entry.kind === 0) {
        const name = peers.get(entry.ref);
        if (name === undefined || this.byPeer(entry.ref) || this.humans().length >= MAX_HUMANS) continue;
        if (this.seats.keyOf(entry.ref) === '' && roster.mb?.[at]) this.seats.setKey(entry.ref, roster.mb[at]);
        ent = this.makeEnt(0, entry.ref, cleanName(name), entry.slot);
      } else {
        ent = this.addBotAt(entry.slot, entry.ref);
      }
      setCamo(ent, roster.cm?.[at] ?? 0);
      if (rec) {
        ent.body.x = rec.x / 100;
        ent.body.y = rec.y / 100;
        ent.body.z = rec.z / 100;
        ent.body.crouch = (rec.flags & FLAG_CROUCH) !== 0;
        ent.yaw = rec.yaw / 1000;
        ent.pitch = rec.pitch / 1000;
        ent.hp = Math.max(1, rec.hp);
        ent.waiting = entry.kind === 0 && (rec.flags & FLAG_WATCH) !== 0;
        ent.queued = entry.kind === 0 && !ent.waiting && (rec.flags & FLAG_QUEUE) !== 0;
        ent.seatOrder = ent.waiting ? 0 : ++this.seatSeq + (ent.queued ? MAX_SLOTS : 0);
        ent.alive = !ent.waiting && !ent.queued && (rec.flags & FLAG_ALIVE) !== 0;
        ent.kills = Math.min(rec.kills, this.rules.won ? COUNT_MAX : this.world.scoreLimit);
        ent.deaths = Math.min(rec.deaths, COUNT_MAX - 1);
        ent.rc = rec.rc;
        ent.weapon = this.world.loadout.includes(rec.w) ? rec.w : this.world.loadout[0];
        if (!ent.waiting) this.rules.adoptedEnt?.(this, ent, rec.w);
        ent.respawnAt = this.t + (ent.alive || ent.waiting || ent.queued ? 0 : RESPAWN_MS);
      } else if (ent.kind === 0) {
        ent.waiting = true;
        ent.alive = false;
      }
    }
    this.rules.adoptedRoster?.(this, roster);
    // The round comes back before anybody is seated, so seating never sees a match that has not begun.
    if (roster.rs !== undefined) this.rules.roundAdopted?.(this, roster.rs, elapsedMs);
    this.seats.restore((roster.aw ?? []).map(([mb, name, kills, deaths, level, team]) => ({ mb, name, kills, deaths, level, team })));
    this.streaks.restore(streaks);
    for (const [peer, name] of peers) if (!this.byPeer(peer)) this.addHuman(peer, name);
    this.seatSeq += MAX_SLOTS;
    this.reseat();
    if (roster.bl) this.ballots.restore(roster.bl);
    if (roster.rt) this.ballots.restoreRetry(roster.rt);
    this.rosterDirty = true;
    this.rules.adopted?.(this, roster.sv, seen);
  }

  private addBotAt(slot: number, name: string): HostEnt {
    const ent = this.makeEnt(1, '', cleanName(name, 16), slot);
    ent.brain = this.newBrain();
    return ent;
  }

  dirOf(e: HostEnt): [number, number, number] {
    return dirFrom(e.yaw, e.pitch);
  }
}

function standing(e: HostEnt): Omit<Sample, 't' | 'speed'> {
  return { x: e.body.x, y: e.body.y, z: e.body.z, yaw: e.yaw, pitch: e.pitch, phase: e.phase, ...e.stance };
}

// Where somebody was at a past moment, blended between the same samples the shooter's screen was blending.
function poseAt(e: HostEnt, now: number, at: number): Pose {
  const h = e.hist;
  const last = h[h.length - 1];
  const b: Sample = { t: now, speed: last?.speed ?? 0, ...standing(e) };
  if (!last || at >= now) return b;
  if (at <= h[0].t) return h[0];
  const i = h.findIndex((s) => s.t > at);
  const to = i < 0 ? b : h[i];
  const from = i < 0 ? last : h[i - 1];
  const f = (at - from.t) / Math.max(1, to.t - from.t);
  const mix = (k: keyof Omit<Sample, 'yaw' | 'phase'>): number => lerp(from[k], to[k], f);
  return {
    x: mix('x'), y: mix('y'), z: mix('z'), yaw: lerpAngle(from.yaw, to.yaw, f), pitch: mix('pitch'), phase: lerpAngle(from.phase, to.phase, f), speed: to.speed,
    crouch: mix('crouch'), slide: mix('slide'), air: mix('air'), run: mix('run'),
  };
}

function shotlessRec(r: EntRec): number[] {
  return [r.slot, r.x, r.y, r.z, r.yaw, r.pitch, r.flags, r.hp, r.w, r.kills, r.deaths, r.rc, r.ph];
}

export function eventToWire(e: GameEvent): number[] {
  switch (e.k) {
    // Flag 2 marks a grenade kill; an older page ignores the flag and reads weapon 15 as its own grenade id.
    case 'kill': return e.w === GRENADE_KILL ? [1, e.killer, e.victim, GRENADE_WIRE_W, 2] : [1, e.killer, e.victim, e.w, e.head ? 1 : 0];
    case 'hit': return [2, e.shooter, e.victim, e.dmg, e.post ? 4 : (e.head ? 1 : 0) + (e.kill ? 2 : 0)];
    case 'hurt': return [3, e.victim, e.attacker, e.dmg, e.ox, e.oz];
    case 'pickup': return [4, e.idx, e.slot];
    case 'round': return [5, e.phase, e.winner];
    case 'streak': return [6, e.slot, e.kind, e.phase];
  }
}
