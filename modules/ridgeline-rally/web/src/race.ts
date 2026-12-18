import { botDrive, newBotMem, SKILL, type BotCfg, type BotMem } from './bot.ts';
import { BOT_FILL, COLORS, COUNTDOWN_MS, FINISH_GRACE_MS, GHOST_AFTER_MS, LAP_CHOICES, MAX_RACERS, PHASE_COUNTDOWN, PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS, RESULTS_AUTO_MS, SIM_DT } from './consts.ts';
import { groundAt, newGround } from './ground.ts';
import { bump, BOOST_ITEM_S, BOX_R, giveBoost, KART_R, newKart, SHIELD_S, SLICK_R, spinOut, stepKart, type Controls, type Ground, type Kart } from './kart.ts';
import { Track, loopDelta, type Near } from './track.ts';
import { trackDef, TRACKS, type TrackDef } from './trackdefs.ts';
import { clamp, cleanName, mulberry32 } from './util.ts';
import {
  FLAG_BOOST, FLAG_BOT, FLAG_DONE, FLAG_DRIFT_L, FLAG_DRIFT_R, FLAG_GHOST, FLAG_SHIELD, FLAG_SPIN, ITEM_BOOST, ITEM_NONE, ITEM_SHIELD, ITEM_SLICK, ITEM_SHIFT, REPORT_MASK,
  type KartRec, type MetaMsg, type PersonMeta, type RacerMeta, type Report, type SlickRec, type StateMsg,
} from './wire.ts';

export interface Person { id: string; name: string; color: number }

export interface Racer {
  slot: number;
  id: string;
  name: string;
  bot: boolean;
  color: number;
  grid: number;
  present: boolean;
  quit: boolean;
  k: Kart;
  flags: number;
  hint: number;
  lastS: number;
  prog: number;
  lap: number;
  lapMark: number;
  lastLap: number;
  best: number;
  finishMs: number;
  place: number;
  item: number;
  itemAge: number;
  heardAt: number;
  moveAt: number;
  cfg: BotCfg;
  mem: BotMem;
}

export interface Slick { id: number; x: number; z: number; owner: number; age: number }

export interface RaceEvent { e: string; a: number[] }

const SLICK_LIFE_S = 25;
const BOTS_FINISH_WAIT_MS = 7000;
const IDLE_MS = 8000;
const IDLE_SPEED = 1.5;
const BOX_RESPAWN_S = 6;
const BOX_LANES = [-4.5, 0, 4.5];
const GRID_FIRST = 7;
const GRID_ROW = 8.5;

// The race as the host runs it: who is in, the bots, items, laps and results. Plain data and no clock of its own.
export class Race {
  phase = PHASE_LOBBY;
  trackId = 0;
  laps = 3;
  botMode = 1;
  botLevel = 1;
  clock = 0;
  seq = 0;
  track: Track;
  def: TrackDef;
  readonly people = new Map<string, Person>();
  racers: Racer[] = [];
  watchers = new Set<string>();
  slicks: Slick[] = [];
  boxT: number[] = [];
  events: RaceEvent[] = [];
  nowMs = 0;
  private firstFinishAt = -1;
  private humansDoneAt = -1;
  nextSlick = 1;
  private rnd: () => number;
  private readonly ground: Ground = newGround();
  private readonly near = {} as Near;
  private readonly ctl: Controls = { throttle: 0, steer: 0, drift: false };

  constructor(seed = 1) {
    this.rnd = mulberry32(seed);
    this.def = trackDef(0);
    this.track = new Track(this.def.ctl);
    this.boxT = new Array(this.def.boxes.length * BOX_LANES.length).fill(0);
  }

  setTrack(id: number): void {
    if (this.phase !== PHASE_LOBBY || id === this.trackId || !TRACKS[id]) return;
    this.trackId = id;
    this.def = trackDef(id);
    this.track = new Track(this.def.ctl);
    this.boxT = new Array(this.def.boxes.length * BOX_LANES.length).fill(0);
  }

  setLaps(n: number): void {
    if (this.phase === PHASE_LOBBY && LAP_CHOICES.includes(n)) this.laps = n;
  }

  setBots(mode: number): void {
    if (this.phase === PHASE_LOBBY && mode >= 0 && mode < BOT_FILL.length) this.botMode = mode;
  }

  setLevel(level: number): void {
    if (this.phase === PHASE_LOBBY && level >= 0 && level <= 2) this.botLevel = level;
  }

  private takenColors(): Set<number> {
    return new Set([...this.people.values()].map((p) => p.color));
  }

  // A new connection takes back the kart of an absent player with the same name, since the relay hands out a fresh id each time.
  join(id: string, rawName: string, colorPref = -1): void {
    if (this.people.has(id)) return;
    const name = cleanName(rawName);
    const back = this.racerOf(id) ?? (this.phase === PHASE_LOBBY ? undefined : this.racers.find((r) => !r.bot && !r.present && r.name === name));
    if (back && !back.bot) {
      back.id = id;
      back.present = true;
      back.heardAt = this.nowMs;
      this.people.set(id, { id, name, color: back.color });
      return;
    }
    const taken = this.takenColors();
    let color = colorPref >= 0 && colorPref < MAX_RACERS && !taken.has(colorPref) ? colorPref : -1;
    for (let c = 0; color < 0 && c < MAX_RACERS; c++) if (!taken.has(c)) color = c;
    this.people.set(id, { id, name, color: Math.max(0, color) });
    const racing = this.phase === PHASE_COUNTDOWN || this.phase === PHASE_RACING || this.phase === PHASE_RESULTS;
    if (racing && !this.racers.some((r) => r.id === id)) this.watchers.add(id);
  }

  setColor(id: string, color: number): void {
    const p = this.people.get(id);
    if (!p || color < 0 || color >= MAX_RACERS) return;
    for (const o of this.people.values()) if (o !== p && o.color === color) return;
    p.color = color;
  }

  leave(id: string): void {
    this.people.delete(id);
    this.watchers.delete(id);
    if (this.phase === PHASE_LOBBY) return;
    const gone = this.racerOf(id);
    if (!gone || gone.bot) return;
    gone.present = false;
    if (gone.finishMs < 0) gone.quit = true;
    gone.heardAt = this.nowMs - GHOST_AFTER_MS * 4;
  }

  private fillBots(): number {
    const want = BOT_FILL[this.botMode] ?? 0;
    return Math.max(0, Math.min(MAX_RACERS, want) - this.people.size);
  }

  // Who would be on the grid if the race began now.
  previewCount(): number {
    return Math.min(MAX_RACERS, this.people.size + this.fillBots());
  }

  start(): boolean {
    if (this.phase !== PHASE_LOBBY || this.people.size === 0) return false;
    const humans = [...this.people.values()].slice(0, MAX_RACERS);
    const list: Array<{ id: string; name: string; color: number; bot: boolean }> = humans.map((p) => ({ ...p, bot: false }));
    const used = new Set(list.map((p) => p.color));
    const free = COLORS.map((_, i) => i).filter((i) => !used.has(i));
    const names = ['Pip', 'Juno', 'Moth', 'Ember', 'Quill', 'Rook', 'Tansy', 'Wick'];
    const bots = Math.min(this.fillBots(), MAX_RACERS - list.length);
    for (let b = 0; b < bots; b++) list.push({ id: `bot-${b + 1}`, name: `${names[(b + this.trackId * 3) % names.length]} (bot)`, color: free[b % free.length] ?? b, bot: true });
    const order = list.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const lanes = [-3.2, 3.2];
    this.racers = list.map((p, slot) => {
      const grid = order[slot];
      const s = -(GRID_FIRST + GRID_ROW * Math.floor(grid / 2));
      const at = this.track.at(s, lanes[grid % 2]);
      const k = newKart(at.x, at.z, at.yaw, at.y);
      const near = this.track.nearest(at.x, at.z, 0, {} as Near);
      return {
        slot, id: p.id, name: p.name, bot: p.bot, color: p.color, grid, present: true, quit: false, k, flags: 0, hint: near.i, lastS: near.s, prog: s,
        lap: 0, lapMark: 0, lastLap: -1, best: -1, finishMs: -1, place: 0, item: ITEM_NONE, itemAge: 0, heardAt: 0, moveAt: 0,
        cfg: { skill: SKILL[this.botLevel] * (0.97 + this.rnd() * 0.05), lane: (this.rnd() - 0.5) * 8 }, mem: newBotMem(near.i),
      };
    });
    this.watchers.clear();
    this.slicks = [];
    this.boxT.fill(0);
    this.clock = 0;
    this.firstFinishAt = -1;
    this.humansDoneAt = -1;
    this.phase = PHASE_COUNTDOWN;
    this.seq++;
    return true;
  }

  toLobby(): void {
    if (this.phase === PHASE_LOBBY) return;
    this.phase = PHASE_LOBBY;
    this.racers = [];
    this.slicks = [];
    this.watchers.clear();
    this.clock = 0;
    this.seq++;
  }

  racerOf(id: string): Racer | undefined {
    return this.racers.find((r) => r.id === id);
  }

  report(id: string, r: Report): void {
    const me = this.racerOf(id);
    if (!me || me.bot || !this.people.has(id) || this.phase === PHASE_LOBBY) return;
    me.heardAt = this.nowMs;
    if (Math.hypot(r.vx, r.vz) > IDLE_SPEED) me.moveAt = this.nowMs;
    me.present = true;
    me.k.x = r.x;
    me.k.z = r.z;
    me.k.yaw = r.yaw;
    me.k.vx = r.vx;
    me.k.vz = r.vz;
    me.flags = r.flags & REPORT_MASK;
  }

  use(id: string, item: number): void {
    const me = this.racerOf(id);
    if (!me || this.phase !== PHASE_RACING || item === ITEM_NONE || me.item !== item) return;
    me.item = ITEM_NONE;
    this.events.push({ e: 'use', a: [me.slot, item] });
    if (item === ITEM_SLICK) this.dropSlick(me);
  }

  private dropSlick(r: Racer): void {
    if (this.slicks.length >= 12) this.slicks.shift();
    const back = 4.2;
    this.slicks.push({ id: this.nextSlick++, x: r.k.x - Math.sin(r.k.yaw) * back, z: r.k.z - Math.cos(r.k.yaw) * back, owner: r.slot, age: 0 });
  }

  slickHit(id: string, slickId: number): void {
    const me = this.racerOf(id);
    const at = this.slicks.findIndex((s) => s.id === slickId);
    if (!me || at < 0) return;
    this.slicks.splice(at, 1);
    this.events.push({ e: 'hit', a: [me.slot, ITEM_SLICK] });
  }

  rank(): Racer[] {
    return [...this.racers].sort((a, b) => {
      if (a.finishMs >= 0 || b.finishMs >= 0) {
        if (a.finishMs >= 0 && b.finishMs >= 0) return a.finishMs - b.finishMs;
        return a.finishMs >= 0 ? -1 : 1;
      }
      return b.prog - a.prog;
    });
  }

  private pickItem(r: Racer): number {
    const order = this.rank();
    const t = order.length > 1 ? order.indexOf(r) / (order.length - 1) : 0.5;
    const wBoost = 0.3 + 0.5 * t;
    const wShield = 0.34;
    const wSlick = 0.36 - 0.25 * t;
    const roll = this.rnd() * (wBoost + wShield + wSlick);
    return roll < wBoost ? ITEM_BOOST : roll < wBoost + wShield ? ITEM_SHIELD : ITEM_SLICK;
  }

  private boxPos(i: number): { x: number; z: number } {
    const row = Math.floor(i / BOX_LANES.length);
    return this.track.at(this.def.boxes[row] * this.track.length, BOX_LANES[i % BOX_LANES.length]);
  }

  boxMask(): number {
    let m = 0;
    for (let i = 0; i < this.boxT.length; i++) if (this.boxT[i] <= 0) m |= 1 << i;
    return m;
  }

  step(dtMs: number, nowMs = this.nowMs + dtMs): void {
    this.nowMs = nowMs;
    let left = Math.min(dtMs, 250) / 1000;
    while (left > 1e-6) {
      const dt = Math.min(left, SIM_DT);
      left -= dt;
      this.tick(dt);
    }
    if (this.phase === PHASE_RESULTS && this.clock > RESULTS_AUTO_MS) this.toLobby();
  }

  private tick(dt: number): void {
    const ms = dt * 1000;
    this.clock += ms;
    if (this.phase === PHASE_COUNTDOWN) {
      if (this.clock >= COUNTDOWN_MS) {
        this.phase = PHASE_RACING;
        this.clock = 0;
        this.seq++;
        for (const r of this.racers) r.heardAt = r.moveAt = this.nowMs;
        this.events.push({ e: 'go', a: [] });
      }
      return;
    }
    if (this.phase !== PHASE_RACING) return;
    for (const r of this.racers) {
      const ghost = !r.bot && this.nowMs - r.heardAt > GHOST_AFTER_MS;
      if (r.bot || ghost || r.finishMs >= 0) this.drive(r, dt);
      if (r.bot || ghost) this.itemAi(r, dt);
      this.slickCheck(r);
      this.progress(r);
      this.boxCheck(r);
    }
    for (let i = 0; i < this.racers.length; i++) {
      const a = this.racers[i];
      if (!a.bot && a.finishMs < 0) continue;
      for (let j = 0; j < this.racers.length; j++) if (i !== j) bump(a.k, this.racers[j].k.x, this.racers[j].k.z, this.racers[j].k.vx, this.racers[j].k.vz, 0.5);
    }
    for (let i = this.boxT.length - 1; i >= 0; i--) if (this.boxT[i] > 0) this.boxT[i] -= dt;
    for (const s of this.slicks) s.age += dt;
    this.slicks = this.slicks.filter((s) => s.age < SLICK_LIFE_S);
    this.checkEnd();
  }

  private drive(r: Racer, dt: number): void {
    const k = r.k;
    const c = this.ctl;
    const cfg = r.finishMs >= 0 ? { ...r.cfg, skill: r.cfg.skill * 0.7 } : this.banded(r);
    botDrive(k, this.track, r.mem, cfg, dt, this.near, c);
    groundAt(this.track, k.x, k.z, r.mem.hint, k.yaw, this.ground, this.near);
    stepKart(k, c, dt, this.ground);
    r.flags = (k.drift < 0 ? FLAG_DRIFT_L : k.drift > 0 ? FLAG_DRIFT_R : 0) | (k.boostT > 0 ? FLAG_BOOST : 0) | (k.shieldT > 0 ? FLAG_SHIELD : 0) | (k.spinT > 0 ? FLAG_SPIN : 0);
  }

  // Bots at the back push a little harder and bots at the front ease off, so a race stays close.
  private banded(r: Racer): BotCfg {
    const lead = Math.max(0, ...this.racers.filter((o) => !o.bot).map((o) => o.prog));
    const gap = clamp((lead - r.prog) / 150, -1, 1);
    return { ...r.cfg, skill: clamp(r.cfg.skill + gap * 0.05, 0.7, 1.04) };
  }

  private itemAi(r: Racer, dt: number): void {
    if (r.item === ITEM_NONE) {
      r.itemAge = 0;
      return;
    }
    r.itemAge += dt;
    if (r.itemAge < 1.5 + (r.slot % 3) * 0.8) return;
    if (r.item === ITEM_BOOST) {
      if (Math.abs(this.track.curv[this.track.index(r.lastS + 20)]) > 0.012 && r.itemAge < 6) return;
      giveBoost(r.k, BOOST_ITEM_S, 1.5);
    } else if (r.item === ITEM_SHIELD) {
      r.k.shieldT = SHIELD_S;
    } else {
      const chaser = this.racers.some((o) => o !== r && Math.hypot(o.k.x - r.k.x, o.k.z - r.k.z) < 24 && o.prog < r.prog);
      if (!chaser && r.itemAge < 9) return;
      this.dropSlick(r);
    }
    this.events.push({ e: 'use', a: [r.slot, r.item] });
    r.item = ITEM_NONE;
  }

  private slickCheck(r: Racer): void {
    if (!r.bot && this.nowMs - r.heardAt <= GHOST_AFTER_MS) return;
    for (let i = this.slicks.length - 1; i >= 0; i--) {
      const s = this.slicks[i];
      if (s.owner === r.slot && s.age < 1.2) continue;
      if (Math.hypot(s.x - r.k.x, s.z - r.k.z) > SLICK_R) continue;
      this.slicks.splice(i, 1);
      if (r.k.shieldT > 0) r.k.shieldT = 0;
      else spinOut(r.k);
      this.events.push({ e: 'hit', a: [r.slot, ITEM_SLICK] });
    }
  }

  private boxCheck(r: Racer): void {
    if (r.item !== ITEM_NONE || r.finishMs >= 0) return;
    for (let i = 0; i < this.boxT.length; i++) {
      if (this.boxT[i] > 0) continue;
      const b = this.boxPos(i);
      if (Math.hypot(b.x - r.k.x, b.z - r.k.z) > BOX_R + KART_R * 0.5) continue;
      this.boxT[i] = BOX_RESPAWN_S;
      r.item = this.pickItem(r);
      this.events.push({ e: 'pick', a: [r.slot, r.item] });
      return;
    }
  }

  private progress(r: Racer): void {
    this.track.nearest(r.k.x, r.k.z, r.hint, this.near);
    r.hint = this.near.i;
    const L = this.track.length;
    const before = r.prog;
    r.prog += loopDelta(r.lastS, this.near.s, L);
    r.lastS = this.near.s;
    if (r.finishMs >= 0) return;
    const lapNow = Math.min(this.laps, Math.max(0, Math.floor(r.prog / L)));
    if (lapNow > r.lap && r.prog > before) {
      const crossed = lapNow * L;
      const u = (crossed - before) / (r.prog - before);
      const at = this.clock - (1 - clamp(u, 0, 1)) * 16.7;
      for (let l = r.lap + 1; l <= lapNow; l++) {
        const timed = r.lapMark >= 0;
        const took = timed ? at - r.lapMark : 0;
        if (timed) {
          r.lastLap = took;
          r.best = r.best < 0 ? took : Math.min(r.best, took);
        }
        r.lapMark = at;
        this.events.push({ e: 'lap', a: [r.slot, l, Math.round(took)] });
      }
      r.lap = lapNow;
      if (r.lap >= this.laps) {
        r.finishMs = at;
        r.place = this.racers.filter((o) => o.finishMs >= 0).length;
        if (this.firstFinishAt < 0) this.firstFinishAt = this.clock;
        this.events.push({ e: 'fin', a: [r.slot, r.place, Math.round(at)] });
      }
    } else if (lapNow === 0 && r.prog >= 0 && r.lapMark === 0) {
      r.lapMark = this.clock;
    }
  }

  // A connected human who has not moved for a while does not hold the finish.
  idle(r: Racer): boolean {
    return !r.bot && this.phase === PHASE_RACING && this.nowMs - r.heardAt <= GHOST_AFTER_MS && this.nowMs - r.moveAt > IDLE_MS;
  }

  private checkEnd(): void {
    const humans = this.racers.filter((r) => !r.bot);
    const done = humans.length === 0 || humans.every((r) => r.finishMs >= 0 || !r.present || this.idle(r));
    if (done && this.humansDoneAt < 0) this.humansDoneAt = this.clock;
    const everyone = this.racers.every((r) => r.finishMs >= 0);
    const settled = done && (everyone || this.clock - this.humansDoneAt > BOTS_FINISH_WAIT_MS);
    const late = this.firstFinishAt >= 0 && this.clock - this.firstFinishAt > FINISH_GRACE_MS;
    if (!settled && !late) return;
    for (const r of this.racers) if (r.quit && !r.present) r.finishMs = -1;
    const order = this.rank();
    order.forEach((r, i) => (r.place = i + 1));
    this.phase = PHASE_RESULTS;
    this.clock = 0;
    this.seq++;
    this.events.push({ e: 'end', a: [] });
  }

  frame(): StateMsg {
    const karts: KartRec[] = this.racers.map((r) => {
      const ghost = !r.bot && this.phase === PHASE_RACING && this.nowMs - r.heardAt > GHOST_AFTER_MS;
      const flags = r.flags | (r.bot ? FLAG_BOT : 0) | (ghost ? FLAG_GHOST : 0) | (r.finishMs >= 0 ? FLAG_DONE : 0) | (r.item << ITEM_SHIFT);
      return { slot: r.slot, x: r.k.x, z: r.k.z, yaw: r.k.yaw, vx: r.k.vx, vz: r.k.vz, flags, prog: r.prog };
    });
    const slicks: SlickRec[] = this.slicks.map((s) => ({ id: s.id, x: s.x, z: s.z }));
    return { phase: this.phase, clock: this.clock, karts, slicks, boxes: this.boxMask() };
  }

  meta(): MetaMsg {
    const racers: RacerMeta[] = this.racers.map((r) => ({
      slot: r.slot, id: r.id, name: r.name, bot: r.bot, color: r.color, grid: r.grid, lap: r.lap, finishMs: r.finishMs, place: r.place, best: r.best, last: r.lastLap, present: r.present,
    }));
    const people: PersonMeta[] = [...this.people.values()].map((p) => ({ id: p.id, name: p.name, color: p.color }));
    return { phase: this.phase, track: this.trackId, laps: this.laps, bots: this.botMode, level: this.botLevel, clock: this.clock, racers, people, watchers: [...this.watchers], seq: this.seq };
  }

  drain(): RaceEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}

// A lap in progress at a host handoff has no known start, so it is not timed.
const UNTIMED_LAP = -1;

// Takes over a race from what a player's page last heard: the new host after the old one left.
export function adopt(meta: MetaMsg, state: StateMsg | null, peers: Set<string>, nowMs: number, peerNames: ReadonlyMap<string, string> = new Map()): Race {
  const race = new Race(nowMs | 0);
  race.trackId = meta.track;
  race.def = trackDef(meta.track);
  race.track = new Track(race.def.ctl);
  race.boxT = new Array(race.def.boxes.length * BOX_LANES.length).fill(0);
  race.laps = meta.laps;
  race.botMode = meta.bots;
  race.botLevel = meta.level;
  race.phase = meta.phase;
  race.clock = state?.clock ?? meta.clock;
  race.seq = meta.seq + 1;
  race.nowMs = nowMs;
  for (const p of meta.people) if (peers.has(p.id)) race.people.set(p.id, { ...p });
  for (const id of peers) if (!race.people.has(id)) race.join(id, peerNames.get(id) ?? 'Driver');
  for (const w of meta.watchers) if (peers.has(w)) race.watchers.add(w);
  const rnd = mulberry32(nowMs | 0);
  race.racers = meta.racers.map((m) => {
    const rec = state?.karts.find((k) => k.slot === m.slot);
    const k = newKart(rec?.x ?? 0, rec?.z ?? 0, rec?.yaw ?? 0);
    k.vx = rec?.vx ?? 0;
    k.vz = rec?.vz ?? 0;
    const near = race.track.nearest(k.x, k.z, 0, {} as Near);
    k.y = near.y;
    const item = ((rec?.flags ?? 0) >> ITEM_SHIFT) & 3;
    return {
      slot: m.slot, id: m.id, name: m.name, bot: m.bot, color: m.color, grid: m.grid, present: m.bot || peers.has(m.id), quit: !m.bot && !peers.has(m.id) && m.finishMs < 0, k, flags: (rec?.flags ?? 0) & REPORT_MASK, hint: near.i, lastS: near.s,
      prog: rec?.prog ?? near.s, lap: m.lap, lapMark: race.phase === PHASE_RACING && m.lap < race.laps ? UNTIMED_LAP : race.clock, lastLap: m.last, best: m.best, finishMs: m.finishMs, place: m.place, item, itemAge: 0, moveAt: nowMs, heardAt: m.bot || peers.has(m.id) ? nowMs : nowMs - GHOST_AFTER_MS * 4,
      cfg: { skill: SKILL[meta.level] * (0.97 + rnd() * 0.05), lane: (rnd() - 0.5) * 8 }, mem: newBotMem(near.i),
    };
  });
  const open = state?.boxes ?? 0xffffffff;
  for (let i = 0; i < race.boxT.length; i++) race.boxT[i] = open & (1 << i) ? 0 : BOX_RESPAWN_S / 2;
  race.slicks = (state?.slicks ?? []).map((s) => ({ id: s.id, x: s.x, z: s.z, owner: -1, age: 0 }));
  race.nextSlick = Math.max(1, ...race.slicks.map((s) => s.id + 1));
  return race;
}
