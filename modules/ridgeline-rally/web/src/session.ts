import { COUNTDOWN_MS, COUNT_LEAD_MS, COUNT_STEP_MS, MAX_RACERS, PHASE_COUNTDOWN, PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS, REPORT_HZ, SIM_DT } from './consts.ts';
import { Driver } from './driver.ts';
import { Track as Interp, type Pose } from './interp.ts';
import { remotePoses } from './crowd.ts';
import { Draft } from './draft.ts';
import { HostPump } from './hostpump.ts';
import { applyCmd } from './hostcmds.ts';
import { computeStandings } from './standings.ts';
import type { Fx, Standing } from './sessiontypes.ts';
import { Comeback } from './comeback.ts';
import { Championship, type Tally } from './championship.ts';
import { RaceEvents } from './raceevents.ts';
import { GRID_FIRST, GRID_ROW, KartViews, type KartView } from './kartviews.ts';
import { ItemUse } from './itemuse.ts';
import { threatFor, type Threat } from './items.ts';
import { bump, giveBoost, LEGACY_TOP_SPEED, RULES_VERSION, type Controls } from './kart.ts';
import { SlickHits } from './slickhits.ts';
import type { PeerInfo, Transport, WelcomeInfo } from '../../../../web-shared/src/net.ts';
import { Race } from './race.ts';
import { Track } from './track.ts';
import { trackDef, type TrackDef } from './trackdefs.ts';
import { cleanName } from './util.ts';
import { reportOf } from './kartflags.ts';
import { HostSeat, type SeatHost } from './hostrole.ts';
import { SenderLimits } from './senderlimits.ts';
import { StateGather } from './stategather.ts';
import {
  encodeCmd, FLAG_DONE, ITEM_BITS, ITEM_MAX, ITEM_NONE, ITEM_SHIFT, ITEM_SLICK,
  parseCmd, parseEvents, parseMeta, parseState, type Cmd, type KartRec, type MetaMsg, type PodRec, type RacerMeta, type SlickRec, type StateMsg,
} from './wire.ts';

export type { Fx, KartView, Standing };
export type { Tally } from './championship.ts';




const REPORT_MS = 1000 / REPORT_HZ;
// A wall hit is felt above this speed at the old top speed, and the bar rises with the top; a kart pressed into a wall is felt once a while, not every step.
const WALL_HIT = 3;
const WALL_COOLDOWN_MS = 250;
const PERFECT_START_MS = 650;

export class Session {
  selfId = '';
  hostId = '';
  maxPlayers = MAX_RACERS;
  readonly peers = new Map<string, string>();
  private readonly members = new Map<string, string>();
  private readonly limits = new SenderLimits();
  private readonly seat = new HostSeat(() => this.seatHost());
  private hidden = false;
  meta: MetaMsg | null = null;
  phase = PHASE_LOBBY;
  race: Race | null = null;
  track: Track;
  def: TrackDef;
  driver: Driver;
  mySlot = -1;
  slicks: SlickRec[] = [];
  pods: PodRec[] = [];
  podsAt = 0;
  boxes = 0xffffffff;
  // The host's own end time for the race on its clock, or -1 from a host that does not say.
  endsAt = -1;
  input: Controls = { throttle: 0, steer: 0, drift: false };
  watchSlot = -1;
  // Lets the bot driver steer this page's kart; used by tests and after the finish.
  autopilot = false;
  online = false;
  lapMs = 0;
  bestMs = -1;
  raceMs = 0;
  toast = '';
  toastAt = 0;
  readonly champ = new Championship();
  private clockAt = 0;
  private readonly interps = new Map<number, Interp>();
  private readonly draft = new Draft();
  private readonly recs = new Map<number, KartRec>();
  private readonly slickHits = new SlickHits();
  private lastState: StateMsg | null = null;
  private placed = false;
  private wasDown = false;
  private readonly back = new Comeback((n) => this.sendCmd({ c: 'ping', n }));
  private reportAt = 0;
  private metaDirty = true;
  private readonly pump: HostPump;
  private acc = 0;
  private throttleSince = -1;
  private verKey = '';
  private wallAt = -1e9;
  private readonly items = new ItemUse({
    racing: () => this.phase === PHASE_RACING && this.mySlot >= 0, rec: () => this.rec(), clock: () => this.clock(), kart: () => this.driver.k,
    fire: (item) => {
      this.fx.use?.(this.mySlot, item, true);
      this.sendCmd({ c: 'u', item });
    },
  });
  private lapStartMs = 0;
  private lastCount = -1;
  private colorPref = -1;
  private readonly kartViews: KartViews;
  private readonly events: RaceEvents;
  private readonly sink: Pose = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  private nowMs = 0;

  constructor(private readonly net: Transport, private readonly fx: Fx = {}, private readonly clock: () => number = () => performance.now()) {
    this.def = trackDef(0);
    this.track = new Track(this.def.ctl);
    this.driver = new Driver(this.track, this.def);
    this.pump = new HostPump({
      send: (to, json) => this.net.send(to, json), selfId: () => this.selfId, metaSeq: () => this.meta?.seq ?? -1,
      meta: (m) => this.ingestMeta(m), state: (st) => this.ingestState(st), event: (e) => this.events.handle(e),
      takeDirty: () => {
        const d = this.metaDirty;
        this.metaDirty = false;
        return d;
      },
    });
    this.events = new RaceEvents({
      fx, meta: () => this.meta, mySlot: () => this.mySlot, driver: () => this.driver,
      lapDone: (ms) => {
        const best = this.bestMs < 0 || ms < this.bestMs;
        if (best) this.bestMs = ms;
        this.lapStartMs = this.clockMs();
        return best;
      },
    });
    this.kartViews = new KartViews({
      meta: () => this.meta, phase: () => this.phase, track: () => this.track, driver: () => this.driver, mySlot: () => this.mySlot, selfId: () => this.selfId,
      placed: () => this.placed, interp: (slot) => this.interps.get(slot), rec: (slot) => this.recs.get(slot), now: () => this.clock(),
    });
  }

  views(alpha: number): KartView[] { return this.kartViews.views(alpha); }

  get isHost(): boolean { return this.selfId !== '' && this.hostId === this.selfId; }

  // ---- connection events ----

  onWelcome(w: WelcomeInfo & { maxPlayers: number }): void {
    this.selfId = w.you;
    this.hostId = w.host;
    this.verKey = '';
    this.maxPlayers = w.maxPlayers;
    const reconnect = this.wasDown;
    this.setLine(true);
    this.wasDown = false;
    this.peers.clear();
    this.members.clear();
    for (const p of w.peers) this.remember(p);
    if (this.isHost && !this.race) this.seat.claim('', reconnect);
    else if (this.isHost) this.seat[reconnect ? 'reclaim' : 'reconcile']();
    else {
      this.stepDown();
      this.back.welcome();
      this.sendCmd({ c: 'me', color: Math.max(0, this.colorPref) }, this.colorPref >= 0);
    }
  }

  // No longer the host: the room's game is the host's, and a kart that was driven elsewhere is taken back from its first frame.
  private stepDown(): void {
    this.race = null;
    this.seat.drop();
    if (this.back.away && this.phase === PHASE_RACING) {
      this.placed = false;
      this.back.pend();
    }
    this.sendCmd({ c: 'away', on: this.hidden }, this.hidden || this.back.away);
  }

  private remember(p: PeerInfo): void {
    this.peers.set(p.id, cleanName(p.name));
    if (p.member) this.members.set(p.id, p.member);
  }

  onJoin(p: PeerInfo): void {
    this.remember(p);
    if (this.isHost && this.race) {
      this.race.join(p.id, p.name, -1, p.member);
      this.metaDirty = true;
    }
  }

  onLeave(id: string): void {
    this.peers.delete(id);
    this.members.delete(id);
    this.limits.forget(id);
    if (this.isHost && this.race) {
      this.race.leave(id);
      this.metaDirty = true;
    }
  }

  onHost(id: string): void {
    const was = this.isHost;
    const prev = this.hostId;
    this.hostId = id;
    if (this.isHost && !was) this.seat.claim(prev);
    else if (!this.isHost) this.stepDown();
  }

  private seatHost(): SeatHost {
    const s = this;
    return {
      peers: s.peers, members: s.members, selfId: s.selfId, colorPref: s.colorPref, send: (to, j) => s.net.send(to, j), clock: () => s.clock(),
      changed: () => { s.metaDirty = true; }, retake: () => { if (s.back.away) s.placed = false; }, notice: (t) => s.notice(t),
      get meta() { return s.meta; }, set meta(m) { s.meta = m; },
      get lastState() { return s.lastState; }, set lastState(v) { s.lastState = v; },
      get race() { return s.race; }, set race(r) { s.race = r; },
    };
  }

  // The socket is down or back: a host on a dead line stops stepping the room.
  setLine(up: boolean): void { this.online = up; this.wasDown ||= !up; }

  // A hidden page cannot play: the host drives its kart at once, and on return it takes the kart over where the host left it.
  setHidden(on: boolean): void {
    this.hidden = on;
    if (on) this.back.hid();
    else if (!this.isHost && this.phase === PHASE_RACING && this.mySlot >= 0) {
      this.placed = false;
      this.back.pend();
    }
    this.sendCmd({ c: 'away', on });
  }

  onMsg(from: string, d: unknown): void {
    if (typeof d !== 'object' || d === null) return;
    const o = d as Record<string, unknown>;
    if (typeof o.t === 'string') {
      if (o.t === 'R' && this.isHost && this.peers.has(from)) this.seat.offer(from, o);
      if (from !== this.hostId) return;
      if (o.t === '?') for (const f of StateGather.answer(this.meta, this.lastState)) this.net.send('host', f);
      if (o.t === 'G' && typeof o.n === 'number') this.back.pong(o.n);
      else if (o.t === 'S') {
        const s = parseState(o);
        if (s) this.ingestState(s);
      } else if (o.t === 'M') {
        const m = parseMeta(o);
        if (m) this.ingestMeta(m);
      } else if (o.t === 'E') {
        for (const e of parseEvents(o)) this.events.handle(e);
      }
      return;
    }
    if (!this.isHost) return;
    const c = parseCmd(d);
    if (c) this.apply(from, c);
  }

  // ---- host side ----
  private apply(from: string, c: Cmd): void {
    if (from !== this.selfId && !this.limits.allow(from, c.c, this.clock())) return;
    if (c.c === 'ping') {
      if (from !== this.selfId) this.net.send(from, `{"t":"G","n":${c.n}}`);
      return;
    }
    if (!this.race) {
      if (c.c === 'ver' && this.earlyVers.size < 16) this.earlyVers.set(from, c.v);
      return;
    }
    if (applyCmd(this.race, from, c, this.selfId)) this.metaDirty = true;
  }

  // A page that told the new host its rules before the host had a race: the news is kept until there is one.
  private readonly earlyVers = new Map<string, number>();

  private drainEarlyVers(): void {
    if (!this.race || this.earlyVers.size === 0) return;
    for (const [id, v] of this.earlyVers) this.race.setVersion(id, v);
    this.earlyVers.clear();
  }

  // A command from this page: the host runs it itself, anyone else sends it.
  sendCmd(c: Cmd, really = true): boolean {
    if (!really) return false;
    if (this.isHost) {
      this.apply(this.selfId, c);
      return true;
    }
    return this.hostId ? this.net.send('host', encodeCmd(c)) : false;
  }

  // A host on a dead line stops stepping the room, unless nobody else is in it.
  private get hosting(): boolean { return this.isHost && this.race !== null && (this.online || this.peers.size < 2) && !this.seat.waiting; }


  private ingestMeta(m: MetaMsg): void {
    const prev = this.meta;
    const sameRace = prev && (prev.phase === PHASE_COUNTDOWN || prev.phase === PHASE_RACING) && m.phase !== PHASE_LOBBY && m.track === prev.track;
    if (m.noTop && sameRace) m.top = prev.top;
    this.meta = m;
    const was = this.phase;
    const me = m.racers.find((r) => r.id === this.selfId);
    this.mySlot = me ? me.slot : -1;
    const next = m.phase;
    if (next !== this.phase) this.changePhase(next, was);
    if (m.track !== this.def.id) this.loadTrack(m.track);
  }

  private loadTrack(id: number): void {
    this.def = trackDef(id);
    this.track = new Track(this.def.ctl);
    this.driver.setTrack(this.track, this.def);
    this.kartViews.clear();
  }

  private ingestState(s: StateMsg): void {
    this.lastState = s;
    this.back.state();
    const now = this.clock();
    this.boxes = s.boxes;
    this.endsAt = s.endsAt ?? -1;
    this.slickHits.ingest(s.slicks, now);
    this.slicks = s.slicks;
    this.pods = s.pods;
    this.podsAt = now;
    this.raceMs = s.clock;
    this.clockAt = now;
    for (const k of s.karts) {
      this.recs.set(k.slot, k);
      let t = this.interps.get(k.slot);
      if (!t) this.interps.set(k.slot, (t = new Interp()));
      t.push(now, k);
    }
    if (s.phase !== this.phase && this.meta && this.meta.phase === s.phase) this.changePhase(s.phase, this.phase);
  }

  private changePhase(next: number, was: number): void {
    this.phase = next;
    if (next === PHASE_RESULTS && was !== PHASE_RESULTS) this.champ.score(this.meta?.racers ?? []);
    this.fx.phase?.(next, was);
    if (next === PHASE_COUNTDOWN) {
      this.draft.reset();
      this.placed = false;
      this.interps.clear();
      this.recs.clear();
      this.slickHits.reset();
      this.kartViews.clear();
      this.throttleSince = -1;
      this.items.reset();
      this.lapMs = 0;
      this.bestMs = -1;
      this.lastCount = -1;
      this.lapStartMs = 0;
      this.watchSlot = -1;
    } else if (next === PHASE_RACING && was === PHASE_COUNTDOWN) {
      this.lapStartMs = 0;
      const since = this.throttleSince;
      const perfect = since >= 0 && this.clock() - since <= PERFECT_START_MS && this.mySlot >= 0;
      if (perfect) {
        giveBoost(this.driver.k, 1.0, 1.45);
        this.notice('Perfect start');
      }
      this.fx.go?.(perfect);
    }
  }

  // The warning for this kart from what is in the air, or null.
  threat(): Threat | null {
    if (this.phase !== PHASE_RACING || this.mySlot < 0) return null;
    return threatFor(this.pods, this.mySlot, this.driver.k.x, this.driver.k.z);
  }

  roomTable(): Tally[] { return this.champ.table(this.meta?.people.map((p) => p.name) ?? [...this.peers.values()]); }

  get races(): number { return this.champ.races; }

  notice(text: string): void {
    this.toast = text;
    this.toastAt = this.clock();
  }

  myItem(): number { return this.items.held(); }

  useItem(): void { this.items.use(); }

  respawn(): void {
    if (this.phase === PHASE_RACING && this.mySlot >= 0) {
      this.driver.respawn();
      this.fx.respawned?.();
    }
  }

  private rec(): KartRec | undefined {
    return this.recs.get(this.mySlot);
  }

  private myRacer(): RacerMeta | undefined {
    return this.meta?.racers.find((r) => r.slot === this.mySlot);
  }

  private place(): void {
    const me = this.myRacer();
    if (!me) return;
    this.driver.place(-(GRID_FIRST + GRID_ROW * Math.floor(me.grid / 2)), me.grid % 2 === 0 ? -3.2 : 3.2);
    this.placed = true;
    this.back.seated();
  }

  // A page that comes back mid race takes its kart over from where the host kept driving it.
  private rejoin(): void {
    const own = this.race?.racerOf(this.selfId);
    const rec = own ? { ...own.k, prog: own.prog } : this.rec();
    const me = this.myRacer();
    if (!rec || !me) return;
    this.driver.resume(rec.x, rec.z, rec.yaw, rec.vx, rec.vz, rec.prog);
    this.placed = true;
    this.back.seated();
    this.bestMs = me.best;
    this.lapStartMs = this.clockMs();
    this.notice('Welcome back, you are in the race');
  }

  // Advance the game by `dt` seconds of real time.
  update(dt: number): void {
    const now = this.clock();
    this.nowMs = now;
    dt = Math.min(dt, 0.25);
    this.seat.step();
    this.drainEarlyVers();
    this.syncRules();
    if (this.phase === PHASE_COUNTDOWN && !this.placed && this.mySlot >= 0 && this.meta?.phase === PHASE_COUNTDOWN) this.place();
    const countdown = this.phase === PHASE_COUNTDOWN;
    if (this.phase === PHASE_RACING && !this.placed && !(this.isHost ? this.seat.waiting : this.back.waiting(now)) && this.mySlot >= 0) this.rejoin();
    if (countdown) {
      if (this.input.throttle > 0.5) {
        if (this.throttleSince < 0) this.throttleSince = now;
      } else this.throttleSince = -1;
      this.announceCount();
    }
    const racing = this.phase === PHASE_RACING;
    if (this.mySlot >= 0 && (racing || countdown) && this.placed) {
      const done = ((this.rec()?.flags ?? 0) & FLAG_DONE) !== 0;
      this.acc += dt;
      let steps = 0;
      while (this.acc >= SIM_DT && steps < 16) {
        this.acc -= SIM_DT;
        steps++;
        this.driverStep(countdown, done);
        if (racing) this.slickStep(now);
      }
      if (steps === 16) this.acc = 0;
      if (!this.isHost && racing && now - this.reportAt >= REPORT_MS) {
        this.reportAt = now;
        this.net.send('host', encodeCmd({ c: 'p', r: reportOf(this.driver.k) }));
      }
      if (racing) this.localRules(now);
    } else {
      this.acc = 0;
    }
    if (this.hosting) this.pump.step(this.race!, now, dt * 1000, this.mySlot >= 0 && this.placed ? reportOf(this.driver.k) : null);
    this.updateClocks(now);
  }

  // The room's top speed is the host's call; this page tells the host which rules it knows, once for each host it has.
  get top(): number { return this.isHost && this.race ? this.race.top : this.meta?.top ?? LEGACY_TOP_SPEED; }

  private syncRules(): void {
    this.driver.top = this.top;
    this.announceRules();
  }

  private announceRules(): void {
    const key = this.isHost ? (this.race ? 'self' : '') : this.hostId;
    if (!key || key === this.verKey) return;
    if (this.sendCmd({ c: 'ver', v: RULES_VERSION })) this.verKey = key;
  }

  private driverStep(countdown: boolean, done: boolean): void {
    const n = this.driver.step(SIM_DT, this.input, countdown, done || this.autopilot);
    if (n.wall > WALL_HIT * (this.driver.top / LEGACY_TOP_SPEED) && this.nowMs - this.wallAt > WALL_COOLDOWN_MS) {
      this.wallAt = this.nowMs;
      this.fx.wall?.(n.wall);
    }
    if (n.driftStarted) this.fx.driftStart?.();
    if (n.turbo > 0) this.fx.turbo?.(n.turbo);
    if (n.pad) this.fx.pad?.();
    if (n.respawned) this.fx.respawned?.();
    if (n.recovered) this.notice('Back on the road');
  }

  private announceCount(): void {
    const clock = this.raceMs + (this.nowMs - this.clockAt);
    const n = clock < COUNT_LEAD_MS ? 4 : clock < COUNT_LEAD_MS + COUNT_STEP_MS ? 3 : clock < COUNT_LEAD_MS + 2 * COUNT_STEP_MS ? 2 : 1;
    if (n !== this.lastCount) {
      this.lastCount = n;
      this.fx.count?.(n);
    }
  }

  // Once a physics step, so a fast kart cannot jump clean over a slick between two frames.
  private slickStep(now: number): void {
    const k = this.driver.k;
    for (const id of this.slickHits.touched(this.slicks, k, now, this.items.slickAt)) {
      const spun = this.driver.hitSlick();
      if (spun) this.fx.hit?.(this.mySlot, true, ITEM_SLICK, k.x, k.z, '');
      else this.fx.shieldBlock?.();
      this.sendCmd({ c: 'h', id });
    }
  }

  private localRules(now: number): void {
    const k = this.driver.k;
    const poses = remotePoses(this.interps, this.mySlot, now, this.sink);
    for (const v of poses) {
      if (bump(k, v.x, v.z, v.vx, v.vz, 0.5)) this.fx.bump?.();
    }
    if (this.draft.update(k, poses, now)) this.notice('Slipstream');
  }

  private updateClocks(now: number): void {
    if (this.toast && now - this.toastAt > 2200) this.toast = '';
    if (this.phase === PHASE_RACING) this.lapMs = this.raceMs + (now - this.clockAt) - this.lapStartMs;
  }

  // The time into the race on the host's clock, in ms.
  clockMs(): number { return this.raceMs + (this.clock() - this.clockAt); }

  racerList(): RacerMeta[] { return this.meta?.racers ?? []; }

  standings(): Standing[] {
    if (!this.meta) return [];
    return computeStandings({ meta: this.meta, recs: this.recs, mySlot: this.mySlot, phase: this.phase, driver: this.driver });
  }

  // Raw pose of one slot for the camera when watching.
  poseOf(slot: number): { x: number; z: number; yaw: number } | null {
    const t = this.interps.get(slot);
    if (!t || !t.sample(this.clock(), this.sink)) return null;
    return { x: this.sink.x, z: this.sink.z, yaw: this.sink.yaw };
  }

  cycleWatch(dir: number): void {
    const list = this.racerList();
    if (!list.length) return;
    const at = list.findIndex((r) => r.slot === this.watchSlot);
    this.watchSlot = list[(at + dir + list.length * 2) % list.length].slot;
  }

  countdownLeft(): number { return Math.max(0, COUNTDOWN_MS - this.clockMs()); }

  get spectating(): boolean { return this.mySlot < 0 && this.phase !== PHASE_LOBBY; }

  setColorPref(c: number): void {
    this.colorPref = c;
    this.sendCmd({ c: 'me', color: c });
  }

  isWatching(id: string): boolean { return !!this.meta?.watchers.includes(id); }
}
