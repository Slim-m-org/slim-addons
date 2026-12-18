import * as C from './consts.ts';
import { newMind, thinkBot } from './bots.ts';
import type { BotMind } from './bots.ts';
import { EV_SINK, Sim } from './sim.ts';
import type { Boat, Ev, Input } from './sim.ts';
import { clamp } from './util.ts';
import {
  BOTS_ALONE, BOTS_FILL, DEFAULT_SETTINGS, PH_COUNTDOWN, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END,
  cleanName, decodeCmd, decodeInput, encodeSnap, encodeState,
} from './wire.ts';
import type { Cmd, InputMsg, Member, Settings, Snap, StateMsg } from './wire.ts';

export const BOT_NAMES = ['Bolt', 'Pebble', 'Marlin', 'Dot', 'Kelp', 'Tango', 'Gus', 'Pip'];

export interface HostDeps {
  send(to: string, json: string): boolean;
  // Events for the host's own screen, the moment they happen.
  events(list: Ev[]): void;
  seed?: number;
}

interface Pad { x: number; y: number; dash: boolean; use: boolean; seenD: number; seenU: number; seeded: boolean; last: number }

const ACTIVE = [PH_COUNTDOWN, PH_PLAYING, PH_ROUND_END];

export class Host {
  readonly sim: Sim;
  members: Member[] = [];
  settings: Settings = { ...DEFAULT_SETTINGS };
  ph = PH_LOBBY;
  phaseT = 0;
  rd = 0;
  rw = -1;
  win = -1;
  n = 0;
  clock = 0;
  private pads: Pad[] = Array.from({ length: C.MAX_PLAYERS }, () => ({ x: 0, y: 0, dash: false, use: false, seenD: 0, seenU: 0, seeded: false, last: 0 }));
  private minds = new Map<number, BotMind>();
  private pending: Ev[] = [];
  private stepAcc = 0;
  private snapAcc = 0;
  private stAcc = 0;
  private dirty = true;
  private seed: number;

  constructor(readonly selfId: string, private readonly deps: HostDeps, public ep = 1) {
    this.seed = deps.seed ?? (Date.now() & 0xffff);
    this.sim = new Sim(this.seed);
    this.sim.lobby = true;
  }

  state(): StateMsg {
    return { ep: this.ep, ph: this.ph, rd: this.rd, rw: this.rw, win: this.win, settings: this.settings, members: this.members };
  }

  snap(): Snap {
    return {
      ep: this.ep, n: this.n, t: this.clock, ph: this.ph, pt: this.phaseT, simT: this.sim.t, ring: this.sim.ring,
      boats: this.sim.boats.filter((b): b is Boat => b !== null), pickups: this.sim.pickups, pads: this.sim.pads, events: this.pending,
    };
  }

  humans(): Member[] { return this.members.filter((m) => !m.bot); }
  byId(id: string): Member | undefined { return this.members.find((m) => m.id === id); }
  bySlot(slot: number): Member | undefined { return this.members.find((m) => m.slot === slot); }

  addHuman(id: string, name: string): boolean {
    const clean = cleanName(name);
    const known = this.byId(id);
    if (known) {
      if (known.name !== clean) { known.name = clean; this.dirty = true; }
      return true;
    }
    let slot = this.freeSlot();
    if (slot < 0) {
      const bot = [...this.members].reverse().find((m) => m.bot);
      if (!bot) return false;
      this.sinkBoat(bot.slot);
      this.dropMember(bot);
      slot = this.freeSlot();
    }
    this.members.push({ id, slot, name: clean, bot: false, wins: 0, ko: 0, falls: 0, late: ACTIVE.includes(this.ph) });
    this.pads[slot] = { x: 0, y: 0, dash: false, use: false, seenD: 0, seenU: 0, seeded: false, last: 0 };
    this.settled();
    return true;
  }

  removeHuman(id: string): void {
    const m = this.byId(id);
    if (!m) return;
    this.sinkBoat(m.slot);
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
    for (let s = 0; s < C.MAX_PLAYERS; s++) if (!this.bySlot(s)) return s;
    return -1;
  }

  private dropMember(m: Member): void {
    this.members = this.members.filter((x) => x !== m);
    this.minds.delete(m.slot);
    if (!ACTIVE.includes(this.ph)) this.sim.boats[m.slot] = null;
    this.dirty = true;
  }

  // Bots only change between rounds, so nobody's match shifts under them.
  private settled(): void {
    if (!ACTIVE.includes(this.ph)) {
      this.fillBots();
      if (this.ph === PH_LOBBY) this.syncLobby();
    }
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
      this.members.push({ id: `bot:${slot}`, slot, name: BOT_NAMES[slot], bot: true, wins: 0, ko: 0, falls: 0, late: false });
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
      else if (!sim.boats[slot]) sim.addBoat(slot, (slot / C.MAX_PLAYERS) * Math.PI * 2 + 0.4);
    }
  }

  input(id: string, msg: InputMsg): void {
    const m = this.byId(id);
    if (!m || m.bot) return;
    const p = this.pads[m.slot];
    p.last = this.clock;
    p.x = msg.x;
    p.y = msg.y;
    if (!p.seeded) {
      p.seeded = true;
      p.seenD = msg.d;
      p.seenU = msg.u;
      return;
    }
    if (msg.d !== p.seenD) { p.dash = true; p.seenD = msg.d; }
    if (msg.u !== p.seenU) { p.use = true; p.seenU = msg.u; }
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
      if (c) this.command(c);
    }
  }

  command(c: Cmd): void {
    if (c.c === 'start' && this.ph === PH_LOBBY && this.members.length >= 2) this.startMatch();
    else if (c.c === 'again' && this.ph === PH_MATCH_END) this.startMatch();
    else if (c.c === 'lobby' && this.ph === PH_MATCH_END) this.toLobby();
    else if (c.c === 'set' && (this.ph === PH_LOBBY || this.ph === PH_MATCH_END)) {
      if (c.bots !== undefined) this.settings.bots = c.bots;
      if (c.fill !== undefined) this.settings.fill = c.fill;
      if (c.target !== undefined) this.settings.target = c.target;
      this.settled();
    }
  }

  toLobby(): void {
    this.ph = PH_LOBBY;
    this.phaseT = 0;
    this.rw = -1;
    this.win = -1;
    this.rd = 0;
    for (const m of this.members) { m.late = false; m.wins = 0; m.ko = 0; m.falls = 0; }
    this.fillBots();
    this.sim.lobby = true;
    this.sim.hold = false;
    this.sim.place(this.members.map((m) => m.slot));
    this.dirty = true;
  }

  startMatch(): void {
    for (const m of this.members) { m.wins = 0; m.ko = 0; m.falls = 0; }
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
    this.sim.lobby = false;
    this.sim.hold = false;
    this.sim.place(this.members.map((m) => m.slot));
    for (const m of this.members) if (m.bot) this.minds.set(m.slot, newMind(this.seed + m.slot * 977 + this.rd * 13, 0.35 + this.sim.rand() * 0.55));
    this.ph = PH_COUNTDOWN;
    this.phaseT = 0;
    this.dirty = true;
  }

  update(dtIn: number): void {
    const dt = clamp(dtIn, 0, 0.1);
    this.clock += dt;
    this.phaseT += dt;
    this.stepAcc += dt;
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

  private humanInputs(): Array<Input | null> {
    const out: Array<Input | null> = new Array(C.MAX_PLAYERS).fill(null);
    for (const m of this.members) {
      if (m.bot || m.late) continue;
      const p = this.pads[m.slot];
      out[m.slot] = { mx: p.x, my: p.y, dash: p.dash, use: p.use };
    }
    return out;
  }

  // A closed tab stays on the roster until the relay says so; its boat goes down meanwhile.
  private sinkSilent(): void {
    for (const m of this.members) {
      const p = this.pads[m.slot];
      if (!m.bot && !m.late && p.seeded && this.clock - p.last > C.SILENT_SINK) this.sinkBoat(m.slot);
    }
  }

  private clearPresses(): void {
    for (const p of this.pads) { p.dash = false; p.use = false; }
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
    const inputs = this.humanInputs();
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
    this.clearPresses();
    this.drain();
    if (this.ph === PH_PLAYING) this.checkRound();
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

  private checkRound(): void {
    const live = this.sim.alive();
    if (live.length > 1) return;
    const winner = live.length === 1 ? this.bySlot(live[0].slot) : undefined;
    this.rw = winner ? winner.slot : -1;
    if (winner) {
      winner.wins++;
      if (winner.wins >= this.settings.target) this.win = winner.slot;
    }
    this.ph = PH_ROUND_END;
    this.phaseT = 0;
    this.sim.hold = true;
    this.dirty = true;
  }

  // Takes a match over from the last thing the old host said, when it went away.
  restore(st: StateMsg, snap: Snap | null, peers: ReadonlySet<string>): void {
    this.members = st.members.filter((m) => m.bot || peers.has(m.id)).map((m) => ({ ...m }));
    this.settings = { ...st.settings };
    this.ph = st.ph;
    this.rd = st.rd;
    this.rw = st.rw;
    this.win = st.win;
    this.phaseT = 0;
    const sim = this.sim;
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
    }
    for (const m of this.members) if (!sim.boats[m.slot] && !ACTIVE.includes(this.ph)) sim.boats[m.slot] = null;
    if (!snap && this.ph !== PH_LOBBY) this.resumeWithoutSnap();
    else if (this.ph === PH_LOBBY && !snap) sim.place(this.members.map((m) => m.slot));
    this.dirty = true;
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
