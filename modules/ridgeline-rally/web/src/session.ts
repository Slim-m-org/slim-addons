import { COUNTDOWN_MS, MAX_RACERS, POINTS, PHASE_COUNTDOWN, PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS, REPORT_HZ, STATE_HZ, SIM_DT } from './consts.ts';
import { Driver } from './driver.ts';
import { Track as Interp, type Pose } from './interp.ts';
import { Draft } from './draft.ts';
import { bump, giveBoost, SHIELD_S, SLICK_R, BOOST_ITEM_S, SPIN_S, type Controls } from './kart.ts';
import type { PeerInfo, Transport, WelcomeInfo } from './net.ts';
import { adopt, Race } from './race.ts';
import { Track, type Near } from './track.ts';
import { trackDef, type TrackDef } from './trackdefs.ts';
import { clamp, cleanName } from './util.ts';
import {
  encodeCmd, encodeEvents, encodeMeta, encodeState, FLAG_BOOST, FLAG_BOT, FLAG_DONE, FLAG_DRIFT_L, FLAG_DRIFT_R, FLAG_GHOST, FLAG_SHIELD, FLAG_SPIN, ITEM_BOOST, ITEM_NONE, ITEM_SHIELD, ITEM_SHIFT, ITEM_SLICK,
  parseCmd, parseEvents, parseMeta, parseState, type Cmd, type EventMsg, type KartRec, type MetaMsg, type RacerMeta, type SlickRec, type StateMsg,
} from './wire.ts';

export interface Fx {
  count?(n: number): void;
  go?(perfect: boolean): void;
  pick?(item: number): void;
  use?(slot: number, item: number, mine: boolean): void;
  hit?(slot: number, mine: boolean): void;
  lap?(lap: number, ms: number, best: boolean): void;
  finished?(place: number, ms: number): void;
  someoneFinished?(name: string, place: number): void;
  wall?(speed: number): void;
  driftStart?(): void;
  turbo?(level: number): void;
  pad?(): void;
  respawned?(): void;
  phase?(phase: number, was: number): void;
  notice?(text: string): void;
  shieldBlock?(): void;
  bump?(): void;
}

export interface KartView {
  slot: number;
  id: string;
  name: string;
  color: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  pitch: number;
  speed: number;
  flags: number;
  me: boolean;
  bot: boolean;
  steer: number;
  wheel: number;
  // 0..1 through a spin-out, or -1 when not spinning.
  spin: number;
  drift: number;
  driftLevel: number;
  boost: boolean;
  shield: boolean;
  parked: boolean;
}

export interface Tally { id: string; name: string; pts: number; wins: number; races: number }

export interface Standing { slot: number; id: string; name: string; color: number; bot: boolean; place: number; lap: number; finishMs: number; best: number; me: boolean; prog: number; present: boolean }

interface Vis { hint: number; lastYaw: number; steer: number; wheel: number; spinAt: number; wasSpin: boolean; pitch: number; y: number }

const REPORT_MS = 1000 / REPORT_HZ;
const STATE_MS = 1000 / STATE_HZ;
const META_MS = 500;
const PERFECT_START_MS = 650;
const GRID_FIRST = 7;
const GRID_ROW = 8.5;

export class Session {
  selfId = '';
  hostId = '';
  maxPlayers = MAX_RACERS;
  readonly peers = new Map<string, string>();
  meta: MetaMsg | null = null;
  phase = PHASE_LOBBY;
  race: Race | null = null;
  track: Track;
  def: TrackDef;
  driver: Driver;
  mySlot = -1;
  slicks: SlickRec[] = [];
  boxes = 0xffffffff;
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
  // Points over the races this page has watched finish, so a room can play a small championship.
  readonly tally = new Map<string, Tally>();
  races = 0;
  private clockAt = 0;
  private readonly interps = new Map<number, Interp>();
  private readonly draft = new Draft();
  private readonly recs = new Map<number, KartRec>();
  private readonly vis = new Map<number, Vis>();
  private readonly seen = new Map<number, number>();
  private readonly hitSlicks = new Set<number>();
  private lastState: StateMsg | null = null;
  private placed = false;
  private reportAt = 0;
  private stateAt = 0;
  private metaAt = 0;
  private metaDirty = true;
  private acc = 0;
  private throttleSince = -1;
  private pendingUse = { item: 0, at: -1e9 };
  private slickUsedAt = -1e9;
  private lapStartMs = 0;
  private lastCount = -1;
  private colorPref = -1;
  private readonly sink: Pose = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  private readonly near = {} as Near;
  private nowMs = 0;

  constructor(private readonly net: Transport, private readonly fx: Fx = {}, private readonly clock: () => number = () => performance.now()) {
    this.def = trackDef(0);
    this.track = new Track(this.def.ctl);
    this.driver = new Driver(this.track, this.def);
  }

  get isHost(): boolean {
    return this.selfId !== '' && this.hostId === this.selfId;
  }

  // ---- connection events ----

  onWelcome(w: WelcomeInfo & { maxPlayers: number }): void {
    this.selfId = w.you;
    this.hostId = w.host;
    this.maxPlayers = w.maxPlayers;
    this.online = true;
    this.peers.clear();
    for (const p of w.peers) this.peers.set(p.id, cleanName(p.name));
    if (this.isHost && !this.race) this.becomeHost();
    else if (!this.isHost) this.sendCmd({ c: 'me', color: Math.max(0, this.colorPref) }, this.colorPref >= 0);
  }

  onJoin(p: PeerInfo): void {
    this.peers.set(p.id, cleanName(p.name));
    if (this.isHost && this.race) {
      this.race.join(p.id, p.name);
      this.metaDirty = true;
    }
  }

  onLeave(id: string): void {
    this.peers.delete(id);
    if (this.isHost && this.race) {
      this.race.leave(id);
      this.metaDirty = true;
    }
  }

  onHost(id: string): void {
    const was = this.isHost;
    this.hostId = id;
    if (this.isHost && !was) this.becomeHost();
    else if (!this.isHost) this.race = null;
  }

  private becomeHost(): void {
    if (this.meta && this.meta.phase !== PHASE_LOBBY) {
      this.race = adopt(this.meta, this.lastState, new Set(this.peers.keys()), this.clock(), this.peers);
    } else {
      this.race = new Race(Math.floor(this.clock()) + 1);
      if (this.meta) {
        this.race.setTrack(this.meta.track);
        this.race.setLaps(this.meta.laps);
        this.race.setBots(this.meta.bots);
        this.race.setLevel(this.meta.level);
      }
      for (const [id, name] of this.peers) this.race.join(id, name, id === this.selfId ? this.colorPref : -1);
    }
    this.metaDirty = true;
    this.notice(this.meta ? 'You are the host now' : '');
  }

  onMsg(from: string, d: unknown): void {
    if (typeof d !== 'object' || d === null) return;
    const o = d as Record<string, unknown>;
    if (typeof o.t === 'string') {
      if (from !== this.hostId) return;
      if (o.t === 'S') {
        const s = parseState(o);
        if (s) this.ingestState(s);
      } else if (o.t === 'M') {
        const m = parseMeta(o);
        if (m) this.ingestMeta(m);
      } else if (o.t === 'E') {
        for (const e of parseEvents(o)) this.handleEvent(e);
      }
      return;
    }
    if (!this.isHost) return;
    const c = parseCmd(d);
    if (c) this.apply(from, c);
  }

  // ---- host side ----

  private apply(from: string, c: Cmd): void {
    const race = this.race;
    if (!race) return;
    switch (c.c) {
      case 'p': race.report(from, c.r); break;
      case 'u': race.use(from, c.item); break;
      case 'h': race.slickHit(from, c.id); break;
      case 'set':
        if (c.track !== undefined) race.setTrack(c.track);
        if (c.laps !== undefined) race.setLaps(c.laps);
        if (c.bots !== undefined) race.setBots(c.bots);
        if (c.level !== undefined) race.setLevel(c.level);
        this.metaDirty = true;
        break;
      case 'go':
        if (race.start()) this.metaDirty = true;
        break;
      case 'again':
        race.toLobby();
        this.metaDirty = true;
        break;
      case 'me':
        race.setColor(from, c.color);
        this.metaDirty = true;
        break;
    }
  }

  // A command from this page: the host runs it itself, anyone else sends it.
  sendCmd(c: Cmd, really = true): void {
    if (!really) return;
    if (this.isHost) this.apply(this.selfId, c);
    else if (this.hostId) this.net.send('host', encodeCmd(c));
  }

  private pumpHost(nowMs: number, dtMs: number): void {
    const race = this.race;
    if (!race) return;
    if (this.mySlot >= 0 && race.phase === PHASE_RACING) {
      const k = this.driver.k;
      let flags = (k.drift < 0 ? FLAG_DRIFT_L : k.drift > 0 ? FLAG_DRIFT_R : 0) | (k.boostT > 0 ? FLAG_BOOST : 0) | (k.shieldT > 0 ? FLAG_SHIELD : 0) | (k.spinT > 0 ? FLAG_SPIN : 0);
      flags &= 0xff;
      race.report(this.selfId, { x: k.x, z: k.z, yaw: k.yaw, vx: k.vx, vz: k.vz, flags });
    }
    race.step(dtMs, nowMs);
    const events = race.drain();
    if (events.length) {
      this.net.send('all', encodeEvents(events));
      for (const e of events) this.handleEvent(e);
      if (events.some((e) => e.e === 'lap' || e.e === 'fin')) this.metaDirty = true;
    }
    if (race.seq !== (this.meta?.seq ?? -1)) this.metaDirty = true;
    if (this.metaDirty || nowMs - this.metaAt > META_MS) {
      const m = race.meta();
      this.net.send('all', encodeMeta(m));
      this.ingestMeta(m);
      this.metaAt = nowMs;
      this.metaDirty = false;
    }
    if (nowMs - this.stateAt >= STATE_MS) {
      const s = race.frame();
      this.net.send('all', encodeState(s));
      this.ingestState(s);
      this.stateAt = nowMs;
    }
  }

  // ---- ingest ----

  private ingestMeta(m: MetaMsg): void {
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
    this.vis.clear();
  }

  private ingestState(s: StateMsg): void {
    this.lastState = s;
    const now = this.clock();
    this.boxes = s.boxes;
    for (const sl of s.slicks) if (!this.seen.has(sl.id)) this.seen.set(sl.id, now);
    this.slicks = s.slicks;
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
    if (next === PHASE_RESULTS && was !== PHASE_RESULTS) this.scoreRace();
    this.fx.phase?.(next, was);
    if (next === PHASE_COUNTDOWN) {
      this.draft.reset();
      this.placed = false;
      this.interps.clear();
      this.recs.clear();
      this.seen.clear();
      this.hitSlicks.clear();
      this.vis.clear();
      this.throttleSince = -1;
      this.pendingUse = { item: 0, at: -1e9 };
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

  private scoreRace(): void {
    const racers = this.meta?.racers ?? [];
    if (!racers.some((r) => !r.bot && r.finishMs >= 0)) return;
    this.races++;
    for (const r of racers) {
      if (r.bot) continue;
      const row = this.tally.get(r.name) ?? { id: r.id, name: r.name, pts: 0, wins: 0, races: 0 };
      row.id = r.id;
      row.races++;
      if (r.finishMs >= 0) row.pts += POINTS[r.place - 1] ?? 0;
      if (r.place === 1 && r.finishMs >= 0) row.wins++;
      this.tally.set(r.name, row);
    }
  }

  // The room's points table, best first, once a race has been scored.
  roomTable(): Tally[] {
    return [...this.tally.values()].filter((t) => [...this.peers.values()].includes(t.name)).sort((a, b) => b.pts - a.pts || b.wins - a.wins);
  }

  private handleEvent(e: EventMsg): void {
    const slot = e.a[0];
    const mine = slot === this.mySlot;
    const who = this.meta?.racers.find((r) => r.slot === slot);
    switch (e.e) {
      case 'pick': if (mine) this.fx.pick?.(e.a[1]); break;
      case 'use': this.fx.use?.(slot, e.a[1], mine); break;
      case 'hit': this.fx.hit?.(slot, mine); break;
      case 'lap':
        if (mine) {
          const timed = e.a[2] > 0;
          const best = timed && (this.bestMs < 0 || e.a[2] < this.bestMs);
          if (best) this.bestMs = e.a[2];
          this.lapStartMs = this.clockMs();
          this.fx.lap?.(e.a[1], e.a[2], best);
        }
        break;
      case 'fin':
        if (mine) this.fx.finished?.(e.a[1], e.a[2]);
        else if (who) this.fx.someoneFinished?.(who.name, e.a[1]);
        break;
      default:
    }
  }

  // ---- per frame ----

  notice(text: string): void {
    this.toast = text;
    this.toastAt = this.clock();
  }

  myItem(): number {
    const rec = this.recs.get(this.mySlot);
    const item = rec ? (rec.flags >> ITEM_SHIFT) & 3 : 0;
    if (item !== 0 && item === this.pendingUse.item && this.clock() - this.pendingUse.at < 1500) return 0;
    return item;
  }

  useItem(): void {
    if (this.phase !== PHASE_RACING || this.mySlot < 0) return;
    const item = this.myItem();
    if (item === ITEM_NONE || ((this.rec()?.flags ?? 0) & FLAG_DONE) !== 0) return;
    this.pendingUse = { item, at: this.clock() };
    const k = this.driver.k;
    if (item === ITEM_BOOST) giveBoost(k, BOOST_ITEM_S, 1.5);
    else if (item === ITEM_SHIELD) k.shieldT = SHIELD_S;
    else if (item === ITEM_SLICK) this.slickUsedAt = this.clock();
    this.fx.use?.(this.mySlot, item, true);
    this.sendCmd({ c: 'u', item });
  }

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
    const s = -(GRID_FIRST + GRID_ROW * Math.floor(me.grid / 2));
    this.driver.place(s, me.grid % 2 === 0 ? -3.2 : 3.2);
    this.placed = true;
  }

  // A page that comes back mid race takes its kart over from where the host kept driving it.
  private rejoin(): void {
    const rec = this.rec();
    const me = this.myRacer();
    if (!rec || !me) return;
    this.driver.resume(rec.x, rec.z, rec.yaw, rec.vx, rec.vz, rec.prog);
    this.placed = true;
    this.bestMs = me.best;
    this.lapStartMs = this.clockMs();
    this.notice('Welcome back, you are in the race');
  }

  // Advance the game by `dt` seconds of real time.
  update(dt: number): void {
    const now = this.clock();
    this.nowMs = now;
    dt = Math.min(dt, 0.25);
    if (this.phase === PHASE_COUNTDOWN && !this.placed && this.mySlot >= 0 && this.meta?.phase === PHASE_COUNTDOWN) this.place();
    const countdown = this.phase === PHASE_COUNTDOWN;
    if (this.phase === PHASE_RACING && !this.placed && this.mySlot >= 0) this.rejoin();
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
      }
      if (steps === 16) this.acc = 0;
      if (!this.isHost && racing && now - this.reportAt >= REPORT_MS) {
        this.reportAt = now;
        const k = this.driver.k;
        const flags = (k.drift < 0 ? FLAG_DRIFT_L : k.drift > 0 ? FLAG_DRIFT_R : 0) | (k.boostT > 0 ? FLAG_BOOST : 0) | (k.shieldT > 0 ? FLAG_SHIELD : 0) | (k.spinT > 0 ? FLAG_SPIN : 0);
        this.net.send('host', encodeCmd({ c: 'p', r: { x: k.x, z: k.z, yaw: k.yaw, vx: k.vx, vz: k.vz, flags } }));
      }
      if (racing) this.localRules(now);
    } else {
      this.acc = 0;
    }
    if (this.isHost) this.pumpHost(now, dt * 1000);
    this.updateClocks(now);
  }

  private driverStep(countdown: boolean, done: boolean): void {
    const n = this.driver.step(SIM_DT, this.input, countdown, done || this.autopilot);
    if (n.wall > 3) this.fx.wall?.(n.wall);
    if (n.driftStarted) this.fx.driftStart?.();
    if (n.turbo > 0) this.fx.turbo?.(n.turbo);
    if (n.pad) this.fx.pad?.();
    if (n.respawned) this.fx.respawned?.();
    if (n.recovered) this.notice('Back on the road');
  }

  private announceCount(): void {
    const clock = this.raceMs + (this.nowMs - this.clockAt);
    const n = clock < 1200 ? 4 : clock < 2400 ? 3 : clock < 3600 ? 2 : 1;
    if (n !== this.lastCount) {
      this.lastCount = n;
      this.fx.count?.(n);
    }
  }

  private localRules(now: number): void {
    const k = this.driver.k;
    for (const s of this.slicks) {
      if (this.hitSlicks.has(s.id)) continue;
      if (Math.hypot(s.x - k.x, s.z - k.z) > SLICK_R) continue;
      const fresh = now - (this.seen.get(s.id) ?? 0) < 1400;
      if (fresh && now - this.slickUsedAt < 2200) continue;
      this.hitSlicks.add(s.id);
      const spun = this.driver.hitSlick();
      if (spun) this.fx.hit?.(this.mySlot, true);
      else this.fx.shieldBlock?.();
      this.sendCmd({ c: 'h', id: s.id });
    }
    const poses = this.remotePoses(now);
    for (const v of poses) {
      if (bump(k, v.x, v.z, v.vx, v.vz, 0.5)) this.fx.bump?.();
    }
    if (this.draft.update(k, poses, now)) this.notice('Slipstream');
  }

  private remotePoses(now: number): Array<Pose & { slot: number }> {
    const out: Array<Pose & { slot: number }> = [];
    for (const [slot, t] of this.interps) {
      if (slot === this.mySlot) continue;
      if (t.sample(now, this.sink)) out.push({ slot, ...this.sink });
    }
    return out;
  }

  private updateClocks(now: number): void {
    if (this.toast && now - this.toastAt > 2200) this.toast = '';
    if (this.phase === PHASE_RACING) this.lapMs = this.raceMs + (now - this.clockAt) - this.lapStartMs;
  }

  // The time into the race on the host's clock, in ms.
  clockMs(): number {
    return this.raceMs + (this.clock() - this.clockAt);
  }

  // ---- reading the state ----

  racerList(): RacerMeta[] {
    return this.meta?.racers ?? [];
  }

  // Everyone's place right now, from the host's progress with this page's own kart in place of its report.
  standings(): Standing[] {
    const m = this.meta;
    if (!m) return [];
    const rows: Standing[] = m.racers.map((r) => {
      const rec = this.recs.get(r.slot);
      const me = r.slot === this.mySlot;
      const done = r.finishMs >= 0 || ((rec?.flags ?? 0) & FLAG_DONE) !== 0;
      const prog = me && this.phase === PHASE_RACING && !done ? this.driver.prog : rec?.prog ?? -1000;
      return { slot: r.slot, id: r.id, name: r.name, color: r.color, bot: r.bot, place: 0, lap: me && this.phase === PHASE_RACING ? Math.min(m.laps, this.driver.lap) : r.lap, finishMs: r.finishMs, best: r.best, me, prog, present: r.bot || r.present };
    });
    rows.sort((a, b) => {
      const af = a.finishMs >= 0;
      const bf = b.finishMs >= 0;
      if (af || bf) return af && bf ? a.finishMs - b.finishMs : af ? -1 : 1;
      return b.prog - a.prog;
    });
    rows.forEach((r, i) => (r.place = this.phase === PHASE_RESULTS ? (m.racers.find((x) => x.slot === r.slot)?.place || i + 1) : i + 1));
    return rows;
  }

  views(alpha: number): KartView[] {
    const now = this.clock();
    const m = this.meta;
    const out: KartView[] = [];
    if (!m) return out;
    if (this.phase === PHASE_LOBBY) return this.lobbyViews(m);
    for (const r of m.racers) {
      const me = r.slot === this.mySlot;
      const rec = this.recs.get(r.slot);
      let vis = this.vis.get(r.slot);
      if (!vis) this.vis.set(r.slot, (vis = { hint: 0, lastYaw: 0, steer: 0, wheel: 0, spinAt: -1e9, wasSpin: false, pitch: 0, y: 0 }));
      let x: number;
      let z: number;
      let yaw: number;
      let speed: number;
      let flags = rec?.flags ?? 0;
      let y: number;
      let pitch: number;
      let steer: number;
      let spin = -1;
      let wheel: number;
      let drift: number;
      let boost: boolean;
      let shield: boolean;
      if (me && this.placed) {
        const d = this.driver.alpha(alpha);
        const k = this.driver.k;
        x = d.x; z = d.z; yaw = d.yaw; y = d.y; pitch = k.pitch; steer = k.steerV; speed = Math.hypot(k.vx, k.vz) * Math.sign(k.vx * Math.sin(k.yaw) + k.vz * Math.cos(k.yaw) || 1);
        wheel = k.wheel; drift = k.drift; boost = k.boostT > 0; shield = k.shieldT > 0;
        if (k.spinT > 0) spin = 1 - k.spinT / SPIN_S;
      } else {
        const t = this.interps.get(r.slot);
        if (t && t.sample(now, this.sink)) {
          x = this.sink.x; z = this.sink.z; yaw = this.sink.yaw; speed = Math.hypot(this.sink.vx, this.sink.vz);
        } else {
          const g = this.gridPose(r.grid);
          x = g.x; z = g.z; yaw = g.yaw; speed = 0;
        }
        this.track.nearest(x, z, vis.hint, this.near);
        vis.hint = this.near.i;
        const hi = (this.near.i + 1) % this.track.n;
        y = this.near.y;
        pitch = Math.atan(((this.track.py[hi] - this.track.py[this.near.i]) / this.track.step) * (this.near.tx * Math.sin(yaw) + this.near.tz * Math.cos(yaw)));
        const dy = Math.atan2(Math.sin(yaw - vis.lastYaw), Math.cos(yaw - vis.lastYaw));
        vis.steer += (clamp(-dy * 22, -1, 1) - vis.steer) * 0.25;
        vis.lastYaw = yaw;
        steer = vis.steer;
        vis.wheel += speed * 0.016;
        wheel = vis.wheel;
        const sp = (flags & FLAG_SPIN) !== 0;
        if (sp && !vis.wasSpin) vis.spinAt = now;
        vis.wasSpin = sp;
        if (sp && now - vis.spinAt < SPIN_S * 1000) spin = (now - vis.spinAt) / (SPIN_S * 1000);
        drift = flags & FLAG_DRIFT_L ? -1 : flags & FLAG_DRIFT_R ? 1 : 0;
        boost = (flags & FLAG_BOOST) !== 0;
        shield = (flags & FLAG_SHIELD) !== 0;
      }
      out.push({
        slot: r.slot, id: r.id, name: r.name, color: r.color, x, z, y, yaw, pitch, speed, flags, me, bot: r.bot, steer, wheel, spin, drift,
        driftLevel: me ? this.localDriftLevel() : drift !== 0 ? 1 : 0, boost, shield, parked: this.phase === PHASE_COUNTDOWN && !me,
      });
    }
    return out;
  }

  private localDriftLevel(): number {
    const k = this.driver.k;
    return k.drift === 0 ? 0 : k.driftT >= 1.9 ? 3 : k.driftT >= 0.9 ? 2 : 1;
  }

  private gridPose(grid: number): { x: number; z: number; yaw: number; y: number } {
    const s = -(GRID_FIRST + GRID_ROW * Math.floor(grid / 2));
    return this.track.at(s, grid % 2 === 0 ? -3.2 : 3.2);
  }

  private lobbyViews(m: MetaMsg): KartView[] {
    const out: KartView[] = [];
    const bots = Math.max(0, [0, 4, 8][m.bots] - m.people.length);
    const total = Math.min(MAX_RACERS, m.people.length + bots);
    const used = new Set(m.people.map((p) => p.color));
    const free = [...Array(MAX_RACERS).keys()].filter((c) => !used.has(c));
    for (let i = 0; i < total; i++) {
      const p = m.people[i];
      const g = this.gridPose(i);
      out.push({
        slot: i, id: p?.id ?? `bot-${i}`, name: p ? p.name : 'Bot', color: p ? p.color : free[(i - m.people.length) % Math.max(1, free.length)] ?? 0, x: g.x, z: g.z, y: g.y, yaw: g.yaw, pitch: 0, speed: 0, flags: 0,
        me: p?.id === this.selfId, bot: !p, steer: 0, wheel: 0, spin: -1, drift: 0, driftLevel: 0, boost: false, shield: false, parked: true,
      });
    }
    return out;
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

  countdownLeft(): number {
    return Math.max(0, COUNTDOWN_MS - this.clockMs());
  }

  get spectating(): boolean {
    return this.mySlot < 0 && this.phase !== PHASE_LOBBY;
  }

  setColorPref(c: number): void {
    this.colorPref = c;
    this.sendCmd({ c: 'me', color: c });
  }

  isWatching(id: string): boolean {
    return !!this.meta?.watchers.includes(id);
  }
}
