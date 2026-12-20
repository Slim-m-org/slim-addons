import type { Person, Racer, RaceEvent, Slick } from './racetypes.ts';
import { botDrive, newBotMem, SKILL, type BotCfg } from './bot.ts';
import { BOT_FILL, COLORS, COUNTDOWN_MS, FINISH_GRACE_MS, GHOST_AFTER_MS, LAP_CHOICES, MAX_RACERS, PHASE_COUNTDOWN, PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS, RESULTS_AUTO_MS, SIM_DT } from './consts.ts';
import { groundAt, newGround } from './ground.ts';
import { botWants, PodField, rollItem } from './items.ts';
import { bump, BOX_R, KART_R, LEGACY_TOP_SPEED, newKart, RULES_VERSION, TOP_SPEED, SLICK_R, spinOut, stepKart, type Controls, type Ground } from './kart.ts';
import { Track, loopDelta, type Near } from './track.ts';
import { trackDef, TRACKS, type TrackDef } from './trackdefs.ts';
import { cleanName } from './util.ts';
import { clamp, mulberry32 } from '../../../../web-shared/src/util.ts';
import { reportFlags } from './kartflags.ts';
import { baseName, memberKey, uniqueName } from './member.ts';
import {
  FLAG_BOT, FLAG_DONE, FLAG_GHOST, ITEM_BITS, ITEM_NONE, ITEM_SLICK, ITEM_SHIFT, REPORT_MASK,
  type KartRec, type MetaMsg, type PersonMeta, type RacerMeta, type Report, type SlickRec, type StateMsg,
} from './wire.ts';

export type { Person, Racer, RaceEvent, Slick };

const SLICK_LIFE_S = 25;
const BOTS_FINISH_WAIT_MS = 7000;
const IDLE_MS = 8000;
const IDLE_SPEED = 1.5;
export const BOX_RESPAWN_S = 6;
export const BOX_LANES = [-4.5, 0, 4.5];
export const GRID_FIRST = 7;
export const GRID_ROW = 8.5;

// The race as the host runs it: who is in, the bots, items, laps and results. Plain data and no clock of its own.
export class Race {
  phase = PHASE_LOBBY;
  trackId = 0;
  laps = 3;
  botMode = 1;
  botLevel = 1;
  // The room's top speed, fixed when the race starts: the fast karts only when every page in the room knows them.
  top = TOP_SPEED;
  clock = 0;
  seq = 0;
  track: Track;
  def: TrackDef;
  readonly people = new Map<string, Person>();
  racers: Racer[] = [];
  watchers = new Set<string>();
  slicks: Slick[] = [];
  readonly pods = new PodField();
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

  // A returning page takes back its own seat: by the relay's member key, or by name only when that is unambiguous.
  private awaySeat(key: string, name: string): Racer | undefined {
    const away = this.racers.filter((r) => !r.bot && !r.present);
    if (key) return away.find((r) => r.member === key);
    const named = away.filter((r) => baseName(r.name) === name);
    const present = [...this.people.values()].some((p) => baseName(p.name) === name);
    return named.length === 1 && !present ? named[0] : undefined;
  }

  join(id: string, rawName: string, colorPref = -1, member?: string): void {
    if (this.people.has(id)) return;
    const name = cleanName(rawName);
    const key = memberKey(member);
    const back = this.racerOf(id) ?? (this.phase === PHASE_LOBBY ? undefined : this.awaySeat(key, name));
    if (back && !back.bot) {
      back.id = id;
      back.present = true;
      back.heardAt = this.nowMs;
      if (key) back.member = key;
      this.people.set(id, { id, name: back.name, color: back.color, member: back.member, ver: this.vers.get(id) ?? 1 });
      return;
    }
    const taken = this.takenColors();
    let color = colorPref >= 0 && colorPref < MAX_RACERS && !taken.has(colorPref) ? colorPref : -1;
    for (let c = 0; color < 0 && c < MAX_RACERS; c++) if (!taken.has(c)) color = c;
    const shown = uniqueName(name, [...this.people.values()].map((p) => p.name).concat(this.racers.filter((r) => !r.bot).map((r) => r.name)));
    this.people.set(id, { id, name: shown, color: Math.max(0, color), member: key, ver: this.vers.get(id) ?? 1 });
    const racing = this.phase === PHASE_COUNTDOWN || this.phase === PHASE_RACING || this.phase === PHASE_RESULTS;
    if (racing && !this.racers.some((r) => r.id === id)) this.watchers.add(id);
  }

  // The page that runs this race; it always knows the current rules.
  selfId = '';
  private readonly vers = new Map<string, number>();

  setVersion(id: string, ver: number): void {
    this.vers.set(id, ver);
    const p = this.people.get(id);
    if (p) p.ver = ver;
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
  previewCount(): number { return Math.min(MAX_RACERS, this.people.size + this.fillBots()); }

  start(): boolean {
    if (this.phase !== PHASE_LOBBY || this.people.size === 0) return false;
    if (this.selfId) this.setVersion(this.selfId, RULES_VERSION);
    const humans = [...this.people.values()].slice(0, MAX_RACERS);
    this.top = humans.every((p) => p.ver >= RULES_VERSION) ? TOP_SPEED : LEGACY_TOP_SPEED;
    const list: Array<{ id: string; name: string; color: number; bot: boolean; member: string }> = humans.map((p) => ({ ...p, bot: false }));
    const used = new Set(list.map((p) => p.color));
    const free = COLORS.map((_, i) => i).filter((i) => !used.has(i));
    const names = ['Pip', 'Juno', 'Moth', 'Ember', 'Quill', 'Rook', 'Tansy', 'Wick'];
    const bots = Math.min(this.fillBots(), MAX_RACERS - list.length);
    for (let b = 0; b < bots; b++) list.push({ id: `bot-${b + 1}`, name: `${names[(b + this.trackId * 3) % names.length]} (bot)`, color: free[b % free.length] ?? b, bot: true, member: '' });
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
      const k = newKart(at.x, at.z, at.yaw, at.y, this.top);
      const near = this.track.nearest(at.x, at.z, 0, {} as Near);
      return {
        slot, id: p.id, name: p.name, bot: p.bot, member: p.member, color: p.color, grid, present: true, quit: false, k, flags: 0, hint: near.i, lastS: near.s, prog: s,
        lap: 0, lapMark: 0, lastLap: -1, best: -1, finishMs: -1, place: 0, item: ITEM_NONE, itemAge: 0, heardAt: 0, away: false, moveAt: 0,
        cfg: { skill: SKILL[this.botLevel] * (0.97 + this.rnd() * 0.05), lane: (this.rnd() - 0.5) * 8 }, mem: newBotMem(near.i),
      };
    });
    this.watchers.clear();
    this.slicks = [];
    this.pods.clear();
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
    this.pods.clear();
    this.watchers.clear();
    this.clock = 0;
    this.seq++;
  }

  racerOf(id: string): Racer | undefined { return this.racers.find((r) => r.id === id); }

  report(id: string, r: Report): void {
    const me = this.racerOf(id);
    if (!me || me.bot || !this.people.has(id) || this.phase === PHASE_LOBBY) return;
    me.heardAt = this.nowMs;
    me.away = false;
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
    this.pods.activate(this, me, item);
  }

  // Karts the host steers itself: bots, players it has lost touch with, and anyone who has finished.
  driven(r: Racer): boolean { return r.bot || r.finishMs >= 0 || this.ghost(r); }

  // A human who is hidden, or has gone quiet, is steered by the host so the race goes on without waiting for them.
  private ghost(r: Racer): boolean { return !r.bot && (r.away || this.nowMs - r.heardAt > GHOST_AFTER_MS); }

  // A page tells the host the moment it is hidden or shown again, rather than leaving it to a silence timer.
  setAway(id: string, away: boolean): void {
    const me = this.racerOf(id);
    if (!me || me.bot) return;
    me.away = away;
    if (!away) me.heardAt = this.nowMs;
  }

  // After a host change the first finisher's grace period keeps counting from when they finished.
  restoreFinishTimer(): void {
    const times = this.racers.filter((r) => r.finishMs >= 0).map((r) => r.finishMs);
    if (times.length > 0) this.firstFinishAt = Math.min(...times);
  }

  dropSlick(r: Racer): void {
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
    return rollItem(order.length > 1 ? order.indexOf(r) / (order.length - 1) : 0.5, this.rnd());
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
      const ghost = this.ghost(r);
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
    this.pods.step(this, dt);
    for (const s of this.slicks) s.age += dt;
    this.slicks = this.slicks.filter((s) => s.age < SLICK_LIFE_S);
    this.checkEnd();
  }

  private drive(r: Racer, dt: number): void {
    const k = r.k;
    const c = this.ctl;
    const cfg = r.finishMs >= 0 || this.ghost(r) ? { ...r.cfg, skill: r.cfg.skill * 0.7 } : this.banded(r);
    botDrive(k, this.track, r.mem, cfg, dt, this.near, c);
    groundAt(this.track, k.x, k.z, r.mem.hint, k.yaw, this.ground, this.near);
    stepKart(k, c, dt, this.ground);
    r.flags = reportFlags(k);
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
    if (r.itemAge < 1.5 + (r.slot % 3) * 0.8 || !botWants(this, this.pods, r)) return;
    const item = r.item;
    r.item = ITEM_NONE;
    this.pods.activate(this, r, item);
  }

  private slickCheck(r: Racer): void {
    if (!r.bot && !this.ghost(r)) return;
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
  idle(r: Racer): boolean { return !r.bot && this.phase === PHASE_RACING && !this.ghost(r) && this.nowMs - r.moveAt > IDLE_MS; }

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
      const ghost = this.phase === PHASE_RACING && this.ghost(r);
      const flags = r.flags | (r.bot ? FLAG_BOT : 0) | (ghost ? FLAG_GHOST : 0) | (r.finishMs >= 0 ? FLAG_DONE : 0) | (r.item << ITEM_SHIFT);
      return { slot: r.slot, x: r.k.x, z: r.k.z, yaw: r.k.yaw, vx: r.k.vx, vz: r.k.vz, flags, prog: r.prog };
    });
    const slicks: SlickRec[] = this.slicks.map((s) => ({ id: s.id, x: s.x, z: s.z }));
    return { phase: this.phase, clock: this.clock, karts, slicks, pods: this.pods.recs(), boxes: this.boxMask(), endsAt: this.endsAtMs() };
  }

  // When checkEnd will close the race if nothing changes, on the race clock; -1 when nothing is known.
  endsAtMs(): number {
    if (this.phase !== PHASE_RACING) return -1;
    let end = this.firstFinishAt >= 0 ? this.firstFinishAt + FINISH_GRACE_MS : Infinity;
    let humansIn = 0;
    for (const r of this.racers) {
      if (r.bot || r.finishMs >= 0 || !r.present) continue;
      humansIn = this.ghost(r) ? Infinity : Math.max(humansIn, this.moveAtLeft(r));
    }
    const humansDone = this.humansDoneAt >= 0 ? this.humansDoneAt : this.clock + humansIn;
    end = Math.min(end, humansDone + BOTS_FINISH_WAIT_MS);
    return Number.isFinite(end) ? end : -1;
  }

  private moveAtLeft(r: Racer): number { return Math.max(0, r.moveAt + IDLE_MS - this.nowMs); }

  meta(): MetaMsg {
    const racers: RacerMeta[] = this.racers.map((r) => ({
      slot: r.slot, id: r.id, name: r.name, bot: r.bot, color: r.color, grid: r.grid, lap: r.lap, finishMs: r.finishMs, place: r.place, best: r.best, last: r.lastLap, present: r.present, member: r.member,
    }));
    const people: PersonMeta[] = [...this.people.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, member: p.member, ver: p.ver }));
    return { phase: this.phase, track: this.trackId, laps: this.laps, bots: this.botMode, level: this.botLevel, clock: this.clock, top: this.top, racers, people, watchers: [...this.watchers], seq: this.seq };
  }

  drain(): RaceEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}
