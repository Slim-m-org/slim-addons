import * as C from './consts.ts';
import { claimAway, shortKey } from './members.ts';
import { Pads, waitingFor } from './pads.ts';
import { newMind, thinkBot } from './bots.ts';
import type { BotMind } from './bots.ts';
import { ARENAS, ARENA_GEN, arenaById, newestId, playableId } from './arena.ts';
import { TEAM_BASE, assignTeams, callers, clearTeams, isTeamWin, slotsOnTeam, verdict } from './modes.ts';
import { ARENA_RANDOM, MODE_HILL, MODE_TEAMS, MOD_DRAW, MOD_RANDOM, graceFor } from './rules.ts';
import { EV_BUMP, EV_SINK, Sim } from './sim.ts';
import type { Boat, Ev, Input } from './sim.ts';
import { clamp } from '../../../../web-shared/src/util.ts';
import {
  BOTS_ALONE, BOTS_FILL, DEFAULT_SETTINGS, PH_COUNTDOWN, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END,
  RR_NONE, cleanName, decodeCmd, decodeInput, encodeSnap, encodeState,
} from './wire.ts';
import type { Cmd, InputMsg, Member, Settings, Snap, StateMsg } from './wire.ts';

export const BOT_NAMES = ['Bolt', 'Pebble', 'Marlin', 'Dot', 'Kelp', 'Tango', 'Gus', 'Pip'];

export interface HostDeps {
  send(to: string, json: string): boolean;
  // Events for the host's own screen, the moment they happen.
  events(list: Ev[]): void;
  seed?: number;
}

const ACTIVE = [PH_COUNTDOWN, PH_PLAYING, PH_ROUND_END];

export class Host {
  readonly sim: Sim;
  members: Member[] = [];
  away: Member[] = [];
  settings: Settings = { ...DEFAULT_SETTINGS };
  ph = PH_LOBBY;
  phaseT = 0;
  rd = 0;
  rw = -1;
  rr = RR_NONE;
  win = -1;
  // Per seat, whom that seat backs from the water this round, or -1.
  backs: number[] = new Array(C.MAX_PLAYERS).fill(-1);
  // Seats asking for another match on the results screen.
  ready = new Set<number>();
  n = 0;
  clock = 0;
  private pads = new Pads();
  waiting = '';
  private minds = new Map<number, BotMind>();
  private pending: Ev[] = [];
  private stepAcc = 0;
  private snapAcc = 0;
  private stAcc = 0;
  private dirty = true;
  private seed: number;
  private stop = 0;
  private cur = { arena: 0, mod: 0 };

  constructor(readonly selfId: string, private readonly deps: HostDeps, public ep = 1) {
    this.seed = deps.seed ?? (Date.now() & 0xffff);
    this.sim = new Sim(this.seed);
    this.sim.lobby = true;
  }

  state(): StateMsg {
    return { ep: this.ep, ph: this.ph, rd: this.rd, rw: this.rw, win: this.win, ar: this.cur.arena, md: this.cur.mod, settings: this.settings, members: this.members, away: this.away, wait: this.waiting, rr: this.rr, bk: this.backs, rdy: [...this.ready] };
  }

  snap(): Snap {
    return {
      ep: this.ep, n: this.n, t: this.clock, ph: this.ph, pt: this.phaseT, simT: this.sim.t, ring: this.sim.ring,
      boats: this.sim.boats.filter((b): b is Boat => b !== null), pickups: this.sim.pickups, pads: this.sim.pads, hill: this.sim.hillPos(), hillScore: this.sim.hillScore, hillGoal: this.sim.hillGoal, events: this.pending,
    };
  }

  humans(): Member[] { return this.members.filter((m) => !m.bot); }
  byId(id: string): Member | undefined { return this.members.find((m) => m.id === id); }
  bySlot(slot: number): Member | undefined { return this.members.find((m) => m.slot === slot); }

  addHuman(id: string, name: string, member?: string, gen = -1): boolean {
    const clean = cleanName(name);
    const key = shortKey(member);
    const known = this.byId(id);
    if (known) {
      if (known.name !== clean) { known.name = clean; this.dirty = true; }
      if (gen >= 0 && !known.bot) this.pads.setGen(known.slot, gen);
      return true;
    }
    const stale = key ? this.members.find((m) => !m.bot && m.key === key) : undefined;
    if (stale) {
      Object.assign(stale, { id, name: clean });
      this.pads.setGen(stale.slot, gen);
      this.settled();
      return true;
    }
    const back = claimAway(this.away, this.members, clean, key);
    if (back) {
      this.away = this.away.filter((m) => m !== back);
      this.members.push({ ...back, id, name: clean, key, late: ACTIVE.includes(this.ph) });
      this.pads.reset(back.slot, this.clock);
      this.pads.setGen(back.slot, gen);
      this.settled();
      return true;
    }
    if (this.freeSlot() < 0) this.away.shift();
    let slot = this.freeSlot();
    if (slot < 0) {
      const bot = [...this.members].reverse().find((m) => m.bot);
      if (!bot) return false;
      this.sinkBoat(bot.slot);
      this.dropMember(bot);
      slot = this.freeSlot();
    }
    this.members.push({ id, slot, name: clean, bot: false, wins: 0, ko: 0, falls: 0, late: ACTIVE.includes(this.ph), team: -1, key });
    this.pads.reset(slot, this.clock);
    this.pads.setGen(slot, gen);
    this.settled();
    return true;
  }

  removeHuman(id: string): void {
    const m = this.byId(id);
    if (!m) return;
    this.sinkBoat(m.slot);
    if (this.ph !== PH_LOBBY) this.away.push({ ...m, late: false });
    this.dropMember(m);
    this.settled();
  }

  private sinkBoat(slot: number): void {
    const boat = this.sim.boats[slot];
    if (!boat?.alive || !ACTIVE.includes(this.ph) || this.sim.lobby) return;
    boat.alive = false;
    boat.sink = 0.0001;
    this.pending.push([EV_SINK, slot, Math.round(boat.x * 10), Math.round(boat.y * 10), -1]);
  }

  private freeSlot(): number {
    for (let s = 0; s < C.MAX_PLAYERS; s++) if (!this.bySlot(s) && !this.away.some((m) => m.slot === s)) return s;
    return -1;
  }

  private dropMember(m: Member): void {
    this.members = this.members.filter((x) => x !== m);
    this.minds.delete(m.slot);
    this.ready.delete(m.slot);
    this.backs[m.slot] = -1;
    this.backs = this.backs.map((b) => (b === m.slot ? -1 : b));
    if (!ACTIVE.includes(this.ph)) this.sim.boats[m.slot] = null;
    this.dirty = true;
  }

  // Bots only change between rounds, so nobody's match shifts under them.
  private settled(): void {
    if (!ACTIVE.includes(this.ph)) {
      this.fillBots();
      if (this.ph === PH_LOBBY) this.syncLobby();
    }
    this.mapCheck();
    this.dirty = true;
  }

  private wantedBots(): number {
    const humans = this.humans().length;
    const { bots, fill } = this.settings;
    if (bots === BOTS_FILL) return Math.max(0, fill - humans);
    if (bots === BOTS_ALONE && humans === 1) return Math.max(0, fill - 1);
    return 0;
  }

  private fillBots(): void {
    const want = Math.min(this.wantedBots(), C.MAX_PLAYERS - this.humans().length);
    let have = this.members.filter((m) => m.bot);
    while (have.length > want) {
      this.dropMember(have[have.length - 1]);
      have = this.members.filter((m) => m.bot);
    }
    while (have.length < want) {
      const slot = this.freeSlot();
      if (slot < 0) break;
      this.members.push({ id: `bot:${slot}`, slot, name: BOT_NAMES[slot], bot: true, wins: 0, ko: 0, falls: 0, late: false, team: -1, key: '' });
      have = this.members.filter((m) => m.bot);
    }
  }

  private syncLobby(): void {
    const sim = this.sim;
    sim.lobby = true;
    sim.hold = false;
    for (let slot = 0; slot < C.MAX_PLAYERS; slot++) {
      const member = this.bySlot(slot);
      if (!member) sim.boats[slot] = null;
      else if (!sim.boats[slot]) sim.addBoat(slot);
    }
  }

  input(id: string, msg: InputMsg): void {
    const m = this.byId(id);
    if (!m || m.bot) return;
    if (this.pads.take(m.slot, msg, this.clock)) this.mapCheck();
  }

  private otherSlots(): number[] {
    return this.humans().filter((m) => m.id !== this.selfId).map((m) => m.slot);
  }

  // The newest arena set every page here can draw; a page that has not said yet counts as the oldest unless `heardOnly`.
  private roomGen(heardOnly = false): number {
    const others = this.otherSlots();
    return others.length ? Math.min(ARENA_GEN, this.pads.oldestGen(others, heardOnly)) : ARENA_GEN;
  }

  // Run whenever a page comes, goes, takes a seat or says what it can draw: the lobby shows a map every page can draw, and a round on one a page cannot draw is played again on the one it replaced.
  private mapCheck(): void {
    if (this.ph === PH_LOBBY) {
      if (this.pads.heardAll(this.otherSlots())) this.showRules();
      return;
    }
    if (this.ph !== PH_COUNTDOWN && this.ph !== PH_PLAYING) return;
    const id = this.sim.arena.id;
    if (playableId(id, this.roomGen(true)) === id) return;
    this.rd--;
    this.startRound();
  }

  // The map a setting means for this room right now, falling back to the one a map replaced while any page is too old to draw it.
  private arenaFor(setting: number, draw: () => number): number {
    const id = setting === ARENA_RANDOM ? ARENAS[Math.floor(draw() * ARENAS.length)].id : setting;
    return playableId(id, this.roomGen());
  }

  handle(from: string, d: unknown): void {
    if (typeof d !== 'object' || d === null) return;
    const o = d as Record<string, unknown>;
    const m = this.byId(from);
    if (!m || m.bot) return;
    if (o.m === 'in') {
      const i = decodeInput(o);
      if (i) this.input(from, i);
    } else if (o.m === 'cmd') {
      const c = decodeCmd(o);
      if (c) this.command(c, from);
    }
  }

  // Starting, replaying and every lobby setting change the game under everyone, so only the host's page may do them.
  command(c: Cmd, from = this.selfId): void {
    if (c.c === 'back' || c.c === 'ready') {
      this.guestCommand(c, from);
      return;
    }
    if (from !== this.selfId) return;
    const before = this.ph;
    this.apply(c);
    if (this.ph !== before) this.sendNow();
  }

  // A change of phase goes out at once, so a host that leaves before the next frame does not take the start with it.
  private sendNow(): void {
    this.dirty = false;
    this.stAcc = 0;
    this.deps.send('all', encodeState(this.state()));
  }

  private apply(c: Cmd): void {
    if (c.c === 'start' && this.ph === PH_LOBBY && this.members.length >= 2) this.startMatch();
    else if (c.c === 'again' && this.ph === PH_MATCH_END) this.startMatch();
    else if (c.c === 'lobby' && (this.ph === PH_MATCH_END || this.waiting)) this.toLobby();
    else if (c.c === 'set' && (this.ph === PH_LOBBY || this.ph === PH_MATCH_END)) {
      const s = this.settings;
      if (c.bots !== undefined) s.bots = c.bots;
      if (c.fill !== undefined) s.fill = c.fill;
      if (c.target !== undefined) s.target = c.target;
      if (c.arena !== undefined) s.arena = c.arena;
      if (c.mode !== undefined) s.mode = c.mode;
      if (c.mod !== undefined) s.mod = c.mod;
      this.settled();
      if (this.ph === PH_LOBBY) this.showRules();
    }
  }

  // Backing a boat and asking for a rematch change nothing under anyone, so every seated page may.
  private guestCommand(c: Extract<Cmd, { c: 'back' | 'ready' }>, from: string): void {
    const me = this.byId(from);
    if (!me || me.bot) return;
    if (c.c === 'ready') {
      if (this.ph !== PH_MATCH_END) return;
      if (c.on) this.ready.add(me.slot);
      else this.ready.delete(me.slot);
      this.dirty = true;
      return;
    }
    if (this.canBack(me, c.s) && this.backs[me.slot] !== c.s) {
      this.backs[me.slot] = c.s;
      this.dirty = true;
    }
  }

  // Someone who is out (or watching a round they joined late) may back any other boat still afloat.
  private canBack(me: Member, slot: number): boolean {
    if (this.ph !== PH_PLAYING || this.settings.mode === MODE_HILL || slot === me.slot) return false;
    const mine = this.sim.boats[me.slot];
    if (!me.late && mine?.alive) return false;
    return !!this.sim.boats[slot]?.alive;
  }

  // The lobby pond is the arena the match will use, so people can drive around it while they wait.
  private showRules(): void {
    const id = this.arenaFor(this.settings.arena === ARENA_RANDOM ? 0 : this.settings.arena, () => 0);
    this.cur = { arena: id, mod: 0 };
    this.sim.mode = this.settings.mode;
    this.sim.mod = 0;
    if (this.sim.arena.id === id) return;
    this.sim.arena = arenaById(id);
    this.sim.place(this.members.map((m) => m.slot));
    this.dirty = true;
  }

  toLobby(): void {
    this.ph = PH_LOBBY;
    this.phaseT = 0;
    this.rw = -1;
    this.win = -1;
    this.rd = 0;
    this.away = [];
    this.clearPicks();
    for (const m of this.members) { m.late = false; m.wins = 0; m.ko = 0; m.falls = 0; m.calls = 0; }
    this.fillBots();
    clearTeams(this.members);
    this.sim.lobby = true;
    this.sim.hold = false;
    this.sim.arena = arenaById(this.arenaFor(this.settings.arena === ARENA_RANDOM ? 0 : this.settings.arena, () => 0));
    this.sim.mode = this.settings.mode;
    this.sim.mod = 0;
    this.cur = { arena: this.sim.arena.id, mod: 0 };
    this.sim.place(this.members.map((m) => m.slot));
    this.dirty = true;
  }

  startMatch(): void {
    this.away = [];
    for (const m of this.members) { m.wins = 0; m.ko = 0; m.falls = 0; m.calls = 0; }
    this.rd = 0;
    this.win = -1;
    this.startRound();
  }

  private startRound(): void {
    for (const m of this.members) m.late = false;
    this.fillBots();
    if (this.members.length < 2) {
      this.toLobby();
      return;
    }
    this.rd++;
    this.rw = -1;
    this.rr = RR_NONE;
    this.clearPicks();
    this.sim.lobby = false;
    this.sim.hold = false;
    this.pickRules();
    const order = this.settings.mode === MODE_TEAMS ? assignTeams(this.members) : this.members.map((m) => m.slot);
    if (this.settings.mode !== MODE_TEAMS) clearTeams(this.members);
    this.sim.team.fill(-1);
    for (const m of this.members) this.sim.team[m.slot] = m.team;
    this.sim.place(order);
    this.openingRules();
    for (const m of this.members) if (m.bot) this.minds.set(m.slot, newMind(this.seed + m.slot * 977 + this.rd * 13, 0.35 + this.sim.rand() * 0.55));
    this.ph = PH_COUNTDOWN;
    this.phaseT = 0;
    this.dirty = true;
  }

  private clearPicks(): void {
    this.backs.fill(-1);
    this.ready.clear();
  }

  // The calm and the grace of a round's opening; a host that takes over mid-opening must carry them on.
  private openingRules(): void {
    this.sim.calm = this.rd === 1 ? C.OPENING_CALM : 0;
    this.sim.grace = this.settings.mode === MODE_HILL ? 0 : graceFor(this.sim.mod);
  }

  private pickRules(): void {
    const { arena, mod, mode } = this.settings;
    const id = this.arenaFor(arena, () => this.sim.rand());
    const m = mod === MOD_RANDOM ? MOD_DRAW[Math.floor(this.sim.rand() * MOD_DRAW.length)] : mod;
    this.cur = { arena: id, mod: m };
    this.sim.arena = arenaById(id);
    this.sim.mod = m;
    this.sim.mode = mode;
  }

  update(dtIn: number): void {
    const dt = clamp(dtIn, 0, 0.1);
    this.clock += dt;
    this.watch();
    if (!this.waiting) {
      this.phaseT += dt;
      this.stepAcc += dt;
    }
    while (this.stepAcc >= C.STEP) {
      this.stepAcc -= C.STEP;
      this.tick(C.STEP);
    }
    this.snapAcc += dt;
    if (this.snapAcc >= 1 / C.SNAP_HZ) {
      this.snapAcc = Math.min(this.snapAcc - 1 / C.SNAP_HZ, 1 / C.SNAP_HZ);
      this.sendSnap();
    }
    this.stAcc += dt;
    if (this.dirty || this.stAcc >= 1) {
      this.stAcc = 0;
      this.dirty = false;
      this.deps.send('all', encodeState(this.state()));
    }
  }

  private sendSnap(): void {
    const s = this.snap();
    const keep = s.events.length > 40 ? s.events.slice(-40) : s.events;
    this.deps.send('all', encodeSnap({ ...s, events: keep }));
    this.n++;
    this.pending = [];
  }

  // A closed tab stays on the roster until the relay says so; it counts as away once it goes quiet.
  private isGone(m: Member): boolean {
    return !m.bot && m.id !== this.selfId && this.pads.away(m.slot, this.clock);
  }

  // A boat whose page has gone quiet goes down meanwhile.
  private sinkSilent(): void {
    for (const m of this.members) if (!m.late && this.isGone(m)) this.sinkBoat(m.slot);
  }

  // Marks who is away, and pauses the match when the only other person is, so nobody collects free wins.
  private watch(): void {
    let changed = false;
    for (const m of this.members) {
      const gone = this.isGone(m);
      if (m.gone !== gone) { m.gone = gone; changed = true; }
    }
    const who = ACTIVE.includes(this.ph) ? waitingFor(this.members, (m) => this.isGone(m)) : undefined;
    const name = who?.name ?? '';
    if (name !== this.waiting) { this.waiting = name; changed = true; }
    if (changed) this.dirty = true;
  }

  private tick(dt: number): void {
    const sim = this.sim;
    if (this.ph === PH_COUNTDOWN) {
      if (this.phaseT >= C.COUNTDOWN) {
        this.ph = PH_PLAYING;
        this.phaseT = 0;
        sim.t = 0;
        this.dirty = true;
      }
      return;
    }
    if (this.ph === PH_MATCH_END) {
      if (this.phaseT >= C.MATCH_END_IDLE) this.toLobby();
      return;
    }
    if (this.ph === PH_PLAYING && this.stop > 0) {
      this.stop -= dt;
      return;
    }
    const inputs = this.pads.inputs(this.members);
    if (this.ph === PH_PLAYING) {
      this.sinkSilent();
      for (const m of this.members) {
        const b = sim.boats[m.slot];
        if (!m.bot || !b?.alive) continue;
        let mind = this.minds.get(m.slot);
        if (!mind) { mind = newMind(this.seed + m.slot, 0.5); this.minds.set(m.slot, mind); }
        inputs[m.slot] = thinkBot(sim, b, mind, dt);
      }
    }
    sim.step(dt, inputs);
    this.pads.clearPresses();
    this.drain();
    if (this.ph === PH_PLAYING) {
      this.comeBack();
      this.checkRound();
    }
    else if (this.ph === PH_ROUND_END && this.phaseT >= C.ROUND_END) {
      if (this.win >= 0) { this.ph = PH_MATCH_END; this.phaseT = 0; this.sim.hold = false; this.dirty = true; } else this.startRound();
    }
    if (ACTIVE.includes(this.ph) && this.members.filter((m) => !m.late).length < 2) this.toLobby();
  }

  private drain(): void {
    const evs = this.sim.events;
    if (evs.length === 0) return;
    this.sim.events = [];
    for (const e of evs) {
      if (e[0] === EV_BUMP && e[3] >= 55) this.stop = Math.max(this.stop, 0.03 + (e[3] / 100) * 0.055);
      if (e[0] !== EV_SINK) continue;
      const m = this.bySlot(e[1]);
      if (m) m.falls++;
      const by = e[4] >= 0 ? this.bySlot(e[4]) : undefined;
      if (by) by.ko++;
      this.dirty = true;
    }
    this.pending.push(...evs);
    this.deps.events(evs);
  }

  // In king of the raft nobody stays out: a boat that went in comes back after a moment.
  private comeBack(): void {
    if (this.settings.mode !== MODE_HILL) return;
    for (const m of this.members) {
      const b = this.sim.boats[m.slot];
      const silent = this.isGone(m);
      if (b && !b.alive && b.sink > C.RESPAWN_AFTER && !m.late && !silent) this.sim.respawn(m.slot);
    }
  }

  private checkRound(): void {
    const v = verdict(this.settings.mode, this.sim, this.members);
    if (!v.over) return;
    this.rw = v.winner;
    this.rr = v.reason;
    this.score(v.winner);
    for (const slot of callers(this.members, this.backs, v.winner)) {
      const m = this.bySlot(slot);
      if (m) m.calls = (m.calls ?? 0) + 1;
    }
    this.ph = PH_ROUND_END;
    this.phaseT = 0;
    this.sim.hold = true;
    this.dirty = true;
  }

  private score(winner: number): void {
    const winners = isTeamWin(winner) ? slotsOnTeam(this.members, winner - TEAM_BASE) : this.members.filter((m) => m.slot === winner);
    for (const m of winners) {
      m.wins++;
      if (m.wins >= this.settings.target) this.win = isTeamWin(winner) ? winner : m.slot;
    }
  }

  // Takes a match over from the last thing the old host said, when it went away.
  restore(st: StateMsg, snap: Snap | null, peers: ReadonlySet<string>, joiners: Array<{ id: string; name: string; member?: string }> = []): void {
    this.members = st.members.filter((m) => m.bot || peers.has(m.id)).map((m) => ({ ...m }));
    this.away = [...st.away, ...st.members.filter((m) => !m.bot && !peers.has(m.id))].map((m) => ({ ...m, late: false })).slice(0, C.MAX_PLAYERS);
    this.settings = { ...st.settings, arena: st.settings.arena === ARENA_RANDOM ? ARENA_RANDOM : newestId(st.settings.arena) };
    this.ph = st.ph;
    this.rd = st.rd;
    this.rw = st.rw;
    this.rr = st.rr;
    this.win = st.win;
    this.phaseT = 0;
    for (const j of joiners) this.addHuman(j.id, j.name, j.member);
    this.keepPicks(st);
    const sim = this.sim;
    this.cur = { arena: st.ar, mod: st.md };
    sim.arena = arenaById(st.ar);
    sim.mod = st.md;
    sim.mode = st.settings.mode;
    this.openingRules();
    for (const m of this.members) sim.team[m.slot] = m.team;
    sim.lobby = this.ph === PH_LOBBY;
    sim.hold = this.ph === PH_ROUND_END || this.ph === PH_MATCH_END;
    sim.boats.fill(null);
    if (snap) {
      this.phaseT = snap.pt;
      this.n = snap.n + 1;
      this.clock = snap.t;
      sim.t = snap.simT;
      sim.ring = snap.ring;
      for (const b of snap.boats) sim.boats[b.slot] = b;
      sim.pickups = snap.pickups.map((k) => ({ ...k }));
      sim.pads = snap.pads.map((p) => ({ ...p }));
      sim.hillScore = [...snap.hillScore];
      sim.hillGoal = snap.hillGoal;
      sim.nextId = Math.max(sim.nextId, 1 + Math.max(0, ...sim.pickups.map((k) => k.id), ...sim.pads.map((p) => p.id)));
    }
    if (snap) this.sinkOrphans();
    if (!snap && this.ph !== PH_LOBBY) this.resumeWithoutSnap();
    else if (this.ph === PH_LOBBY) {
      if (!snap) sim.place(this.members.map((m) => m.slot));
      this.syncLobby();
    }
    this.dirty = true;
  }

  // Only seats still here keep a pick or an ask, and nobody keeps a pick on a boat that left.
  private keepPicks(st: StateMsg): void {
    const here = new Set(this.members.map((m) => m.slot));
    this.backs = st.bk.map((to, seat) => (here.has(seat) && here.has(to) ? to : -1));
    this.ready = new Set(st.rdy.filter((seat) => here.has(seat)));
  }

  // The old host's boat has nobody steering it, so it goes down like any other leaver's.
  private sinkOrphans(): void {
    if (!ACTIVE.includes(this.ph)) return;
    for (const b of this.sim.boats) if (b && !this.bySlot(b.slot)) this.sinkBoat(b.slot);
  }

  // No snapshot yet: keep the wins and replay the round instead of wiping the match.
  private resumeWithoutSnap(): void {
    if (this.ph === PH_MATCH_END || this.win >= 0) {
      this.ph = PH_MATCH_END;
      this.phaseT = 0;
      this.sim.hold = false;
      return;
    }
    this.rd = Math.max(0, this.rd - 1);
    this.startRound();
  }
}
