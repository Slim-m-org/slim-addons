import { cut } from '../../../../web-shared/src/util.ts';
import { ALLIES, EXPERT, newMind, think } from './bots.ts';
import type { Mind, Plan } from './bots.ts';
import * as C from './consts.ts';
import { ENEMIES } from './content.ts';
import { seatOrder } from './seating.ts';
import { Sim } from './sim.ts';
import type { Res } from './sim.ts';
import { flagsOf } from './sim.ts';
import { EV_FAIL } from './sim-types.ts';
import type { Checkpoint, Ev } from './sim-types.ts';
import { bossFactor, hpScale } from './waves.ts';
import {
  DEFAULT_SETTINGS, PH_LOBBY, PH_PLAY, PH_RESULTS, cleanName, decodeCmd, encodeMines, encodeSnap, encodeState, memberKey,
} from './wire.ts';
import type { Cmd, Member, MineRow, Settings, Snap, StateMsg } from './wire.ts';

export interface HostDeps {
  send(to: string, json: string): boolean;
  events(list: Ev[]): void;
  seed?: number;
}

// An away player's seat is kept for them this long before a spectator may take it.
const SEAT_HOLD = 20;
// A newcomer has this long to say nobody is looking at its page before it is given a seat.
const SETTLE = 1.5;
const MINES_EVERY = 2;
const BOT_EVERY = 0.6;
// Commands from one guest: a steady rate with a short burst, the rest dropped.
const CMD_RATE = 20;
const CMD_BURST = 30;
// Refusals are told to a guest a few times a second at most, so a flood cannot push the host over its own send budget.
const REPLY_RATE = 4;
const REPLY_BURST = 6;
// A tab hidden this long stops counting for speed votes and ready checks.
const HIDDEN_GRACE = 6;

export class Host {
  sim: Sim | null = null;
  members: Member[] = [];
  settings: Settings = { ...DEFAULT_SETTINGS };
  ph = PH_LOBBY;
  v = 1;
  crew = 1;
  seed: number;
  speed = 1;
  resultT = 0;
  readonly ready = new Set<number>();
  readonly votes = new Map<number, number>();
  private minds = new Map<number, Mind>();
  private awaySince = new Map<string, number>();
  private hiddenSince = new Map<string, number>();
  private arrived = new Map<string, number>();
  private budget = new Map<string, number>();
  private replies = new Map<string, number>();
  private sat = new Set<string>();
  private starts = 0;
  private pending: Ev[] = [];
  private acc = 0;
  private botAt = 0;
  private snapAcc = 0;
  private stAcc = 0;
  private n = 0;
  private dirty = true;
  private touched = false;
  private botSeq = 0;
  private clock = 0;
  private minesAt = 0;
  private lastMines: string | null = null;

  constructor(readonly selfId: string, private readonly deps: HostDeps, public ep = 1) {
    this.seed = deps.seed ?? (Date.now() & 0xffffff);
  }

  humans(): Member[] { return this.members.filter((m) => !m.bot); }
  byId(id: string): Member | undefined { return this.members.find((m) => m.id === id); }
  bySlot(slot: number): Member | undefined { return this.members.find((m) => m.slot === slot); }
  private present(): Member[] { return this.members.filter((m) => !m.bot && !m.away && m.slot >= 0); }

  // The previous host went quiet: treat it as hidden until it says otherwise, never as gone.
  markHidden(id: string): void {
    if (!this.hiddenSince.has(id)) this.hiddenSince.set(id, this.clock);
  }

  isHidden(id: string): boolean {
    const m = this.byId(id);
    return m ? this.hiddenLong(m) : false;
  }

  private hiddenLong(m: Member): boolean {
    const since = this.hiddenSince.get(m.id);
    return since !== undefined && this.clock - since >= HIDDEN_GRACE;
  }

  private engaged(): Member[] {
    const here = this.present().filter((m) => !this.hiddenLong(m));
    return here.length ? here : this.present();
  }

  state(): StateMsg {
    const sim = this.sim;
    const members = sim ? this.members.map((m) => { const p = m.slot >= 0 ? sim.players[m.slot] : undefined; return p ? { ...m, kills: p.kills, dealt: p.dealt } : m; }) : this.members;
    return { ep: this.ep, v: this.v, ph: this.ph, crew: this.crew, seed: this.seed, settings: this.settings, members, towers: sim?.towerRows() ?? [], leaks: sim?.leaked ?? [], money: sim ? sim.players.map((p) => Math.floor(p.money)) : [], sn: this.n };
  }

  rdBits(): number {
    let r = 0;
    for (const s of this.ready) r |= 1 << s;
    for (const [s, v] of this.votes) r |= v << (4 + s * 2);
    return r;
  }

  snap(): Snap {
    const s = this.sim;
    const rows: number[] = [];
    if (s) {
      for (const e of s.enemies.slice(0, C.MAX_ENEMIES)) rows.push(e.id, e.type * 4 + e.route, Math.round(e.s * 10), Math.max(1, Math.round((100 * e.hp) / e.maxhp)), flagsOf(e));
    }
    return {
      ep: this.ep, n: this.n, ph: this.ph, phase: s?.phase ?? 'build', wave: s?.wave ?? 0, lives: s?.lives ?? 0, buildT: s?.buildT ?? 0, spawned: s?.spawned ?? 0,
      speed: this.speed, ready: this.rdBits(), money: s ? s.players.map((p) => p.money) : [], rows, events: this.pending,
    };
  }

  // Two people can share a name, so the second one is told apart on screen.
  private uniqueName(name: string, self: Member | undefined): string {
    const taken = new Set(this.members.filter((m) => m !== self).map((m) => m.name));
    if (!taken.has(name)) return name;
    const base = cut(name, 21);
    for (let n = 2; n < 20; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
    return name;
  }

  addHuman(id: string, name: string, member?: string): void {
    const clean = cleanName(name);
    const mk = memberKey(member);
    const known = this.byId(id);
    if (known) {
      known.away = false;
      known.name = this.uniqueName(clean, known);
      if (mk) known.mk = mk;
      this.awaySince.delete(id);
    } else {
      const fresh: Member = { id, slot: -1, name: clean, bot: false, away: false, mk, kills: 0, dealt: 0 };
      this.members.push(fresh);
      this.arrived.set(id, this.clock);
      this.claim(id);
      if (this.byId(id) === fresh) fresh.name = this.uniqueName(clean, fresh);
    }
    this.sortLobby();
    this.dirty = true;
    // A page that just arrived has not seen the mines, and they are only sent when they change.
    this.minesAt = 0;
    this.lastMines = null;
  }

  // A returning player gets their own seat back: by member id, or by a name that only one away seat has.
  private claim(id: string): void {
    const m = this.byId(id);
    if (!m || this.ph === PH_LOBBY) return;
    const seats = this.members.filter((x) => x !== m && x.slot >= 0 && !x.bot);
    let held = m.mk ? seats.find((x) => x.mk === m.mk) : undefined;
    if (!held && !m.mk) {
      const named = seats.filter((x) => x.name === m.name || x.name.replace(/ \d+$/, '') === m.name);
      const away = named.filter((x) => x.away && !x.mk);
      if (away.length === 1 && named.length === 1) held = away[0];
    }
    if (!held) return;
    this.members = this.members.filter((x) => x !== m);
    this.awaySince.delete(held.id);
    Object.assign(held, { id, away: false, mk: m.mk || held.mk, name: this.uniqueName(m.name, held) });
    this.checkReady();
  }

  // The first spectator takes a bot's seat, or a seat whose owner has stayed away long enough, or between waves a new seat.
  private seatSpectators(): void {
    if (this.ph !== PH_PLAY || !this.sim) return;
    for (const m of this.members) {
      if (m.slot >= 0 || m.bot || m.away || this.hiddenSince.has(m.id) || this.clock - (this.arrived.get(m.id) ?? 0) < SETTLE) continue;
      const seat = this.members.find((x) => x.bot && x.slot >= 0)
        ?? this.members.find((x) => x.away && !x.bot && x.slot >= 0 && this.clock - (this.awaySince.get(x.id) ?? this.clock) >= SEAT_HOLD);
      if (!seat) {
        this.openSeat(m);
        continue;
      }
      this.awaySince.delete(seat.id);
      this.minds.delete(seat.slot);
      this.members = this.members.filter((x) => x !== m);
      Object.assign(seat, { id: m.id, name: this.uniqueName(m.name, seat), bot: false, away: false, mk: m.mk });
      this.dirty = true;
    }
  }

  // Opening a seat makes the waves bigger, so it never doubles a seat that is being kept.
  private openSeat(m: Member): void {
    if (this.members.some((x) => x.away && !x.bot && x.slot >= 0)) return;
    const slot = this.sim!.addSeat();
    if (slot === null) return;
    m.slot = slot;
    this.crew = this.sim!.players.length;
    this.dirty = true;
    // The new crew size and the snapshot must go out together, or a new host would replay the finished wave at the bigger size.
    this.snapAcc = 1 / C.SNAP_HZ;
  }

  removeHuman(id: string): void {
    this.arrived.delete(id);
    this.hiddenSince.delete(id);
    this.budget.delete(id);
    this.replies.delete(id);
    const m = this.byId(id);
    if (!m) return;
    if (this.ph === PH_LOBBY || m.slot < 0) this.members = this.members.filter((x) => x !== m);
    else if (!m.away) {
      m.away = true;
      this.awaySince.set(id, this.clock);
      this.ready.delete(m.slot);
      this.votes.delete(m.slot);
      this.setSpeed();
    }
    this.sortLobby();
    this.dirty = true;
    this.checkReady();
  }

  // In the lobby the roster is the order the next start seats people in, so the lobby can say who will watch.
  private sortLobby(): void {
    if (this.ph !== PH_LOBBY) return;
    const ordered = seatOrder(this.members, this.sat);
    this.members = [...ordered, ...this.members.filter((m) => !ordered.includes(m))];
  }

  handle(from: string, d: unknown): void {
    if (typeof d !== 'object' || d === null) return;
    const o = d as Record<string, unknown>;
    if (o.m !== 'cmd') return;
    const left = this.budget.get(from) ?? CMD_BURST;
    if (left < 1) return;
    this.budget.set(from, left - 1);
    const c = decodeCmd(o);
    if (c) this.command(c, from);
  }

  // Nothing has happened yet that a late answer from the old host would overwrite.
  pristine(): boolean { return this.ph === PH_LOBBY && !this.touched; }

  command(c: Cmd, from = this.selfId): void {
    const m = this.byId(from);
    if (!m) return;
    if (c.c !== 'vis') this.touched = true;
    const isHost = from === this.selfId;
    if (!(c.c === 'vis' && c.hidden)) {
      this.hiddenSince.delete(from);
      if (m.away && !m.bot) {
        m.away = false;
        this.awaySince.delete(from);
        this.dirty = true;
      }
    }
    const fail = (why: string): void => {
      if (isHost) { this.deps.events([[EV_FAIL, whyCode(why)]]); return; }
      const left = this.replies.get(from) ?? REPLY_BURST;
      if (left < 1) return;
      this.replies.set(from, left - 1);
      this.deps.send(from, JSON.stringify({ m: 'r', c: whyCode(why) }));
    };
    switch (c.c) {
      case 'start':
      case 'again':
        if (isHost && (this.ph === PH_LOBBY || (this.ph === PH_RESULTS && c.c === 'again'))) this.start();
        return;
      case 'lobby':
        if (isHost && this.ph !== PH_LOBBY) this.toLobby();
        return;
      case 'set':
        if (isHost && this.ph === PH_LOBBY) this.configure(c);
        return;
      case 'vis':
        if (c.hidden) { if (!this.hiddenSince.has(from)) this.hiddenSince.set(from, this.clock); } else this.hiddenSince.delete(from);
        this.setSpeed();
        this.dirty = true;
        return;
      default:
    }
    if (this.ph !== PH_PLAY || !this.sim || m.slot < 0) return;
    const res = this.play(m.slot, c);
    if (res && !res.ok) fail(res.why);
    this.dirty = true;
  }

  private play(slot: number, c: Cmd): Res | null {
    const s = this.sim!;
    switch (c.c) {
      case 'place': return s.place(slot, c.kind, c.cx, c.cy);
      case 'up': {
        const t = s.tower(c.id);
        if (t && (c.path === 1 ? t.b : t.a) !== c.lvl) return null;
        return s.upgrade(slot, c.id, c.path);
      }
      case 'sell': return s.sell(slot, c.id);
      case 'tgt': s.setTarget(slot, c.id, c.mode); return null;
      case 'give': {
        const to = this.bySlot(c.to);
        if (to && !to.away) s.give(slot, c.to, c.amt);
        return null;
      }
      case 'cover': {
        const gone = this.bySlot(c.slot);
        if (gone?.away && !gone.bot) gone.cov = true;
        return null;
      }
      case 'ready':
        if (c.on) this.ready.add(slot);
        else this.ready.delete(slot);
        this.checkReady();
        return null;
      case 'speed':
        this.votes.set(slot, c.v);
        this.setSpeed();
        return null;
      default: return null;
    }
  }

  private setSpeed(): void {
    const votes = this.engaged().map((m) => this.votes.get(m.slot) ?? 0).filter((v) => v > 0);
    this.speed = votes.length ? Math.min(...votes) : 1;
  }

  private checkReady(): void {
    const s = this.sim;
    if (!s || s.phase !== 'build') return;
    const hs = this.engaged();
    if (hs.length > 0 && hs.every((m) => this.ready.has(m.slot)) && s.startWave()) this.ready.clear();
  }

  private configure(c: Extract<Cmd, { c: 'set' }>): void {
    const next = { ...this.settings };
    if (c.level !== undefined) next.level = c.level;
    if (c.diff !== undefined) next.diff = c.diff;
    if (c.endless !== undefined) next.endless = c.endless;
    if (c.bots !== undefined) next.bots = c.bots;
    this.settings = next;
    this.dirty = true;
  }

  start(): void {
    const humans = seatOrder(this.members, this.sat);
    this.sat.clear();
    this.members = this.members.filter((m) => !m.bot && (!m.away || this.ph === PH_LOBBY));
    humans.slice(0, C.MAX_SEATS).forEach((m, i) => { m.slot = i; m.kills = 0; m.dealt = 0; });
    for (const m of this.humans()) if (m.slot >= humans.length || !humans.includes(m)) m.slot = -1;
    const seated = this.members.filter((m) => m.slot >= 0).length;
    const want = Math.min(this.settings.bots, C.MAX_SEATS - seated);
    for (let i = 0; i < want; i++) this.members.push({ id: `bot${this.botSeq++}`, slot: seated + i, name: C.BOT_NAMES[i % C.BOT_NAMES.length], bot: true, away: false, mk: '', kills: 0, dealt: 0 });
    this.crew = Math.max(1, seated + want);
    this.seed = ((this.deps.seed ?? Date.now()) ^ (this.ep << 8) ^ (this.starts++ << 16)) & 0xffffff;
    this.sim = new Sim({ ...this.settings, crew: this.crew, seed: this.seed }, this.members.filter((m) => m.slot >= 0).sort((a, b) => a.slot - b.slot).map((m) => m.bot));
    this.minds.clear();
    this.ready.clear();
    this.votes.clear();
    this.awaySince.clear();
    this.speed = 1;
    this.acc = 0;
    this.botAt = 0;
    this.ph = PH_PLAY;
    this.dirty = true;
  }

  private toLobby(): void {
    this.sat = new Set(this.members.filter((m) => !m.bot && m.slot >= 0).map((m) => m.id));
    this.ph = PH_LOBBY;
    this.sim = null;
    this.members = this.members.filter((m) => !m.bot && !m.away).map((m) => ({ ...m, slot: -1, kills: 0, dealt: 0 }));
    this.pending = [];
    this.sortLobby();
    this.dirty = true;
  }

  private plan(slot: number): Plan { return slot === 0 ? EXPERT : ALLIES[slot % ALLIES.length]; }

  private runBots(): void {
    const s = this.sim!;
    if (s.t < this.botAt) return;
    this.botAt = s.t + BOT_EVERY;
    for (const m of this.members) {
      if (m.cov && !m.away) m.cov = undefined;
      // A person's seat and money are theirs, unless they left and a teammate let a bot play on.
      if (m.slot < 0 || !(m.bot || m.cov)) continue;
      let mind = this.minds.get(m.slot);
      if (!mind) { mind = newMind(); this.minds.set(m.slot, mind); }
      think(s, m.slot, this.plan(m.slot), mind);
    }
  }

  update(dt: number): void {
    this.clock += dt;
    for (const [id, v] of this.budget) { if (v + dt * CMD_RATE >= CMD_BURST) this.budget.delete(id); else this.budget.set(id, v + dt * CMD_RATE); }
    for (const [id, v] of this.replies) { if (v + dt * REPLY_RATE >= REPLY_BURST) this.replies.delete(id); else this.replies.set(id, v + dt * REPLY_RATE); }
    if (this.hiddenSince.size) { this.setSpeed(); this.checkReady(); }
    if (this.ph === PH_PLAY && this.sim) {
      this.runSim(dt);
      this.seatSpectators();
    } else if (this.ph === PH_RESULTS) {
      this.resultT += dt;
      if (this.resultT > C.RESULT_IDLE) this.toLobby();
    }
    this.snapAcc += dt;
    this.stAcc += dt;
    if (this.snapAcc >= 1 / C.SNAP_HZ) {
      this.snapAcc = 0;
      this.n++;
      if (this.ph === PH_PLAY || this.pending.length) {
        this.deps.send('all', encodeSnap(this.snap()));
        this.pending = [];
      }
    }
    if (this.ph === PH_PLAY && this.sim && this.clock >= this.minesAt) this.shareMines();
    if (this.dirty || this.stAcc >= 1) {
      this.dirty = false;
      this.stAcc = 0;
      this.v++;
      this.deps.send('all', encodeState(this.state()));
    }
  }

  private shareMines(): void {
    this.minesAt = this.clock + MINES_EVERY;
    const rows = this.sim!.mineRows();
    const key = rows.join(',');
    if (key === this.lastMines) return;
    this.lastMines = key;
    this.deps.send('all', encodeMines(rows));
  }

  private runSim(dt: number): void {
    const s = this.sim!;
    s.timeScale = this.speed;
    this.acc += Math.min(dt, 0.25) * this.speed;
    let steps = 0;
    const was = s.wave;
    while (this.acc >= C.STEP && steps < 12 && !s.over) {
      this.acc -= C.STEP;
      steps++;
      this.runBots();
      s.step(C.STEP);
      if (s.events.length) {
        this.deps.events(s.events);
        for (const e of s.events) if (this.pending.length < 60) this.pending.push(e);
        s.events = [];
      }
    }
    if (s.wave !== was) { this.ready.clear(); this.dirty = true; }
    if (s.over) {
      this.ph = PH_RESULTS;
      this.resultT = 0;
      for (const p of s.players) { const m = this.bySlot(p.slot); if (m) { m.kills = p.kills; m.dealt = p.dealt; } }
      this.dirty = true;
    }
  }

  restore(st: StateMsg, snap: Snap | null, mines: MineRow[] = []): void {
    this.settings = st.settings;
    this.crew = st.crew;
    this.seed = st.seed;
    this.members = st.members.map((m) => ({ ...m }));
    this.ph = st.ph;
    if (st.ph === PH_LOBBY || !snap) { this.ph = PH_LOBBY; this.members = this.members.filter((m) => !m.bot).map((m) => ({ ...m, slot: -1 })); return; }
    const bots = Array.from({ length: st.crew }, (_, i) => this.members.find((m) => m.slot === i)?.bot ?? false);
    const sim = new Sim({ ...st.settings, crew: st.crew, seed: st.seed ^ this.ep }, bots);
    const scale = hpScale(snap.wave, st.settings.diff, st.crew);
    const enemies: Checkpoint['enemies'] = [];
    for (let i = 0; i < snap.rows.length; i += 5) {
      const type = Math.floor(snap.rows[i + 1] / 4);
      const max = ENEMIES[type].hp * scale * bossFactor(type, st.crew);
      enemies.push({ id: snap.rows[i], type, route: snap.rows[i + 1] % 4, s: snap.rows[i + 2] / 10, hp: (max * snap.rows[i + 3]) / 100, maxhp: max });
    }
    const nextId = Math.max(1, ...st.towers.map((t) => t[0] + 1), ...enemies.map((e) => e.id + 1));
    sim.restore({ wave: snap.wave, phase: snap.phase, lives: snap.lives, buildT: snap.buildT, spawned: snap.spawned, nextId, money: sim.players.map((p, i) => (st.sn >= snap.n ? st.money[i] ?? snap.money[i] : snap.money[i] ?? st.money[i]) ?? p.money), stats: Array.from({ length: st.crew }, (_, i) => { const m = st.members.find((x) => x.slot === i); return [m?.kills ?? 0, m?.dealt ?? 0]; }), enemies, towers: st.towers });
    for (const m of this.members) if (m.away && !m.bot) this.awaySince.set(m.id, this.clock);
    sim.restoreMines(mines);
    if (st.leaks.length === sim.leaked.length) sim.leaked = [...st.leaks];
    this.sim = sim;
    for (let s = 0; s < C.MAX_SEATS; s++) {
      if (snap.ready & (1 << s)) this.ready.add(s);
      const vote = (snap.ready >> (4 + s * 2)) & 3;
      if (vote > 0) this.votes.set(s, vote);
    }
    this.speed = snap.speed;
    this.dirty = true;
  }
}

const WHY = ['nope', 'cash', 'spot', 'cap', 'max', 'owner', 'phase'];
export const whyCode = (w: string): number => Math.max(0, WHY.indexOf(w));
export const whyText = (code: number): string => ['That is not possible.', 'Not enough money.', 'That spot is taken or on the road.', 'You have the most towers you can run.', 'Already fully upgraded.', 'That tower is not yours.', 'Not now.'][code] ?? 'That is not possible.';
