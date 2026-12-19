import { BotSeat } from './botseat.ts';
import * as C from './consts.ts';
import { isMajor } from './engine.ts';
import type { EngineEvent } from './engine.ts';
import { Grid } from './grid.ts';
import { levelAt, ranking, rerunAllowed, suddenRows, verdict } from './rounds.ts';
import { pickTarget, rivalHeight, spreadTarget } from './rubble.ts';
import type { Rival } from './rubble.ts';
import { restoreRoom } from './handover.ts';
import { AwayClock, blankMember, freeSlot, returningSeat, uniqueName } from './roster.ts';
import { Silence } from './silence.ts';
import { CoopBoard } from './coopboard.ts';
import { TeamTally, coopWidth, laneSpan, pieceHolds } from './teamplay.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import {
  DEFAULT_SETTINGS, PH_COUNTDOWN, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END,
  cleanName, decodeBoard, settingsOf, decodeLock, encodeBoard, encodeRubble, encodeState,
} from './wire.ts';
import type { BoardMsg, Cmd, Member, Settings, StateMsg, Team } from './wire.ts';

export const BOT_LABELS = C.BOT_TAGS;

export interface HostDeps {
  send(to: string, json: string): boolean;
  // A bot's board, for the host's own screen.
  board(id: string, b: BoardMsg): void;
  // Gravel for the host's own player.
  rubble(n: number, from: string): void;
  seed?: number;
}

const ACTIVE = [PH_COUNTDOWN, PH_PLAYING, PH_ROUND_END];
const ST_GAP = 0.25;

// The room: who sits where, the round clock, bots, gravel between players and the shared board of a co-op run.
export class Host {
  members: Member[] = [];
  settings: Settings = { ...DEFAULT_SETTINGS };
  ph = PH_LOBBY;
  phaseT = 0;
  rd = 0;
  rw = -1;
  win = -1;
  seed = 1;
  mode = C.MODE_VERSUS;
  readonly team: Team = { score: 0, lines: 0, level: 0, width: C.COLS, rise: 0 };
  coop: Grid | null = null;
  readonly seats = new Map<string, BotSeat>();
  readonly boards = new Map<string, BoardMsg>();
  private dirty = true;
  private urgent = true;
  private stAcc = 0;
  readonly tally: TeamTally;
  readonly rand: () => number;
  readonly away = new AwayClock();
  readonly board: CoopBoard;
  private readonly silence = new Silence();
  rising = 0;
  private readonly allowance = new Map<string, number>();
  private readonly inflight = new Map<string, number>();

  constructor(readonly selfId: string, private readonly deps: HostDeps, public ep = 1) {
    this.tally = new TeamTally(this.team);
    this.board = new CoopBoard(this);
    this.rand = mulberry32(deps.seed ?? (Date.now() & 0xffffff));
    this.seed = Math.floor(this.rand() * 1e9);
  }

  state(): StateMsg {
    return { ep: this.ep, ph: this.ph, rd: this.rd, seed: this.seed, mode: this.mode, pt: this.phaseT, rw: this.rw, win: this.win, settings: this.settings, members: this.members, team: this.team, clk: [this.tally.since, this.rising, this.tally.combo] };
  }

  send(to: string, json: string): void { this.deps.send(to, json); }
  touch(): void { this.dirty = true; }
  humans(): Member[] { return this.members.filter((m) => !m.bot); }
  byId(id: string): Member | undefined { return this.members.find((m) => m.id === id); }
  get active(): boolean { return ACTIVE.includes(this.ph); }

  private blank(id: string, name: string, slot: number, bot: boolean, level = 0): Member {
    return blankMember(id, name, slot, bot, level, this.active);
  }

  addHuman(id: string, name: string, who = ''): boolean {
    const clean = cleanName(name);
    const known = this.byId(id);
    if (known) {
      known.away = false;
      this.away.stop(id);
      this.silence.hear(id);
      if (known.name !== clean) known.name = clean;
      this.dirty = true;
      return true;
    }
    const back = returningSeat(this.members, who, clean, (x) => this.silence.silent(x));
    if (back) {
      this.rebind(back, id);
      return true;
    }
    let slot = freeSlot(this.members);
    if (slot < 0) {
      const bot = [...this.members].reverse().find((m) => m.bot) ?? this.members.find((m) => !m.bot && m.away);
      if (!bot) return false;
      this.dropMember(bot);
      slot = freeSlot(this.members);
    }
    this.members.push({ ...this.blank(id, uniqueName(clean, this.members), slot, false), who });
    this.settled();
    return true;
  }

  // A returning person takes their seat back, and is handed the board they left.
  private rebind(m: Member, id: string): void {
    const board = this.boards.get(m.id);
    this.away.stop(m.id);
    this.silence.forget(m.id);
    this.boards.delete(m.id);
    Object.assign(m, { id, away: false });
    this.silence.hear(id);
    this.dirty = true;
    if (board && this.active) this.deps.send(id, encodeBoard(board, undefined, 'rs'));
  }

  removeHuman(id: string): void {
    const m = this.byId(id);
    if (!m) return;
    if (this.active && !m.late) {
      m.away = true;
      this.away.start(id);
      this.dirty = true;
      this.board.sweep();
      return;
    }
    this.dropMember(m);
    this.settled();
  }

  private dropAway(): void { for (const m of [...this.members]) if (m.away) this.dropMember(m); }

  private dropMember(m: Member): void {
    this.members = this.members.filter((x) => x !== m);
    this.seats.delete(m.id);
    this.boards.delete(m.id);
    this.away.stop(m.id);
    this.dirty = true;
  }

  private settled(): void {
    if (!this.active) this.fillBots();
    this.dirty = true;
  }

  private seatCap(): number { return this.settings.mode === C.MODE_COOP ? C.COOP_MAX : C.MAX_PLAYERS; }

  private fillBots(): void {
    const humans = this.humans().length;
    const want = Math.max(0, Math.min(this.settings.bots, this.seatCap() - Math.min(humans, this.seatCap())));
    let have = this.members.filter((m) => m.bot);
    while (have.length > want) {
      this.dropMember(have[have.length - 1]);
      have = this.members.filter((m) => m.bot);
    }
    while (have.length < want) {
      const slot = freeSlot(this.members);
      if (slot < 0) break;
      this.members.push(this.blank(`bot${slot}`, BOT_LABELS[slot % BOT_LABELS.length], slot, true, this.settings.botLevel));
      have = this.members.filter((m) => m.bot);
    }
    for (const b of have) b.level = this.settings.botLevel;
  }

  canStart(): boolean {
    const seats = this.humans().filter((m) => !m.away).length + this.members.filter((m) => m.bot).length;
    return this.settings.mode !== C.MODE_VERSUS || seats >= 2;
  }

  command(c: Cmd): void {
    if (c.c === 'set') {
      if (this.ph === PH_PLAYING || this.ph === PH_COUNTDOWN) return;
      this.settings = { ...this.settings, ...settingsOf(c) };
      this.fillBots();
      this.dirty = true;
      this.urgent = true;
    } else if (c.c === 'start' && this.ph === PH_LOBBY) this.startMatch();
    else if (c.c === 'again' && this.ph === PH_MATCH_END) this.startMatch();
    else if (c.c === 'lobby' && (this.ph === PH_MATCH_END || this.ph === PH_LOBBY)) this.toLobby();
  }

  private freshMatch(): void {
    for (const m of this.members) Object.assign(m, { late: false, wins: 0 });
    this.win = -1;
  }
  private toLobby(): void {
    this.ph = PH_LOBBY;
    this.phaseT = 0;
    this.coop = null;
    this.freshMatch();
    this.seats.clear();
    this.fillBots();
    this.dirty = true;
    this.urgent = true;
  }

  private startMatch(): void {
    this.dropAway();
    this.fillBots();
    if (!this.canStart()) return;
    this.freshMatch();
    this.mode = this.settings.mode;
    this.startRound();
  }

  private startRound(): void {
    this.dropAway();
    this.fillBots();
    this.rd++;
    this.seed = Math.floor(this.rand() * 1e9);
    this.rw = -1;
    this.mode = this.settings.mode;
    this.boards.clear();
    this.seats.clear();
    this.tally.reset();
    Object.assign(this.team, { score: 0, lines: 0, level: 0, width: C.COLS, rise: 0 });
    this.away.clear();
    const seated = this.mode === C.MODE_COOP ? this.members.slice(0, C.COOP_MAX) : this.members;
    for (const m of seated) this.resetSeat(m);
    for (const m of this.members) if (!seated.includes(m)) m.late = true;
    if (this.mode === C.MODE_COOP) {
      this.team.width = coopWidth(seated.length);
      this.coop = new Grid(this.team.width);
    } else this.coop = null;
    seated.forEach((m, i) => {
      if (m.bot) this.makeSeat(m, i, seated.length);
    });
    this.ph = PH_COUNTDOWN;
    this.phaseT = 0;
    this.dirty = true;
    this.urgent = true;
  }

  private resetSeat(m: Member): void {
    m.alive = true;
    m.place = 0;
    m.score = 0;
    m.lines = 0;
    m.sent = 0;
    m.fin = 0;
    m.late = false;
    m.away = false;
  }

  private laneSeed(m: Member): number { return this.mode === C.MODE_COOP ? this.seed + m.slot * 7919 : this.seed; }

  makeSeat(m: Member, lane: number, lanes: number): void {
    const coop = this.coop;
    const shared = this.mode === C.MODE_COOP;
    const grid = shared ? (coop ?? new Grid(this.team.width)) : undefined;
    const opts = {
      lane: shared ? () => this.laneOf(lane, lanes) : undefined,
      idleCols: shared ? () => this.board.idleCols() : undefined,
      seed: this.laneSeed(m),
      grid,
      level: shared || this.mode === C.MODE_VERSUS ? 0 : 1,
      levelByLines: !shared && this.mode !== C.MODE_VERSUS,
      spawnCenter: shared && grid ? (grid.w / lanes) * (lane + 0.5) : undefined,
      blocked: shared ? (x: number, y: number) => this.pieceAt(m.id, x, y) : undefined,
    };
    const seat = new BotSeat(m.id, m.level, opts);
    this.seats.set(m.id, seat);
  }

  private laneOf(lane: number, lanes: number): { lo: number; hi: number } {
    const [lo, hi] = laneSpan(lane, lanes, this.team.width, this.board.idleCols());
    return { lo, hi };
  }

  private present(id: string): boolean {
    const m = this.byId(id);
    return !!m && m.alive && !m.away;
  }

  // Whether another player's falling piece holds a cell of the shared board.
  pieceAt(except: string, x: number, y: number): boolean {
    for (const [id, b] of this.boards) {
      if (id === except || !b.p || this.seats.has(id) || !this.present(id)) continue;
      if (pieceHolds(b.p, x, y)) return true;
    }
    for (const [id, s] of this.seats) {
      if (id === except || !s.engine.cur || !s.engine.alive) continue;
      if (pieceHolds(s.engine.cur, x, y)) return true;
    }
    return false;
  }

  // A knocked out player in a race or timed round starts their own run over, if the round still allows it.
  retry(id: string): void {
    const m = this.byId(id);
    if (!m || m.alive || m.late || this.ph !== PH_PLAYING || !rerunAllowed(this.mode, this.phaseT, this.members)) return;
    Object.assign(m, { alive: true, place: 0, score: 0, lines: 0, sent: 0, fin: 0, away: false });
    this.boards.delete(id);
    this.dirty = true;
    this.urgent = true;
  }

  // Any frame from a page shows it is there; one that had gone quiet is back.
  private hear(from: string): void {
    this.silence.hear(from);
    const m = this.byId(from);
    if (!m?.away) return;
    m.away = false;
    this.away.stop(from);
    this.dirty = true;
  }

  // A hidden page plays nothing: its seat shows away at once, and its lane stops holding up rows. It is out only after the usual wait.
  private pause(id: string): void {
    const m = this.byId(id);
    if (!m || m.away || !m.alive || m.late || this.ph !== PH_PLAYING) return;
    m.away = true;
    this.dirty = true;
    this.board.sweep();
  }

  private goQuiet(id: string): void {
    const m = this.byId(id);
    if (!m || !m.alive || this.away.running(id)) return;
    m.away = true;
    this.away.start(id, C.OUT_QUIET - this.silence.after(id));
    this.dirty = true;
    this.board.sweep();
  }

  private suddenDeath(dt: number): void {
    this.rising += dt;
    if (this.phaseT < C.SUDDEN_AT || this.rising < C.SUDDEN_EVERY) return;
    this.rising = 0;
    for (const m of this.members) if (m.alive && !m.late && !m.away) this.deliver(m.id, suddenRows(this.phaseT), '');
  }

  handle(from: string, d: unknown): void {
    if (typeof d !== 'object' || d === null) return;
    const o = d as Record<string, unknown>;
    if (o.m === 'hb' && o.h === 1) {
      this.silence.hide(from);
      this.pause(from);
      return;
    }
    this.hear(from);
    if (o.m === 'b') {
      const b = decodeBoard(o);
      if (b) this.onBoard(from, b);
    } else if (o.m === 'retry') this.retry(from);
    else if (o.m === 'at' && typeof o.to === 'string' && typeof o.n === 'number') this.onAttack(from, o.to, o.n);
    else if (o.m === 'lk') {
      const l = decodeLock(o);
      if (l) this.board.onLock(from, l.rd, l.kind, l.cells);
    }
  }

  onBoard(from: string, b: BoardMsg): void {
    const m = this.byId(from);
    if (!m || b.rd !== this.rd || m.late) return;
    this.boards.set(from, b);
    this.inflight.set(from, b.pn);
    if (this.ph !== PH_PLAYING && this.ph !== PH_COUNTDOWN) return;
    m.score = b.s;
    m.lines = b.l;
    m.sent = b.at;
    if (b.fin && m.fin === 0) m.fin = Math.max(1, Math.round(b.t * 100));
    if (this.mode === C.MODE_RACE && b.l >= C.RACE_LINES && m.fin === 0) m.fin = Math.max(1, Math.round(b.t * 100));
    if (!b.alive && m.alive) this.knockOut(m);
    this.dirty = true;
  }

  knockOut(m: Member): void {
    const aliveBefore = this.members.filter((x) => x.alive && !x.late).length;
    m.alive = false;
    m.place = aliveBefore;
    this.dirty = true;
    this.board.sweep();
  }

  private onAttack(from: string, to: string, n: number): void {
    const target = this.byId(to);
    const src = this.byId(from);
    if (this.ph !== PH_PLAYING || this.mode !== C.MODE_VERSUS || !target || !src || !target.alive || !src.alive) return;
    const have = this.allowance.get(from) ?? C.ATTACK_BURST;
    const rows = Math.min(have, Math.max(1, Math.min(12, Math.floor(n))));
    if (rows < 1) return;
    this.allowance.set(from, have - rows);
    this.deliver(to, rows, from);
  }

  private deliver(to: string, count: number, from: string): void {
    const waiting = this.seats.get(to)?.engine.pending() ?? Math.max(this.boards.get(to)?.pn ?? 0, this.inflight.get(to) ?? 0);
    const n = Math.min(count, C.PENDING_CAP - waiting);
    if (n <= 0) return;
    this.inflight.set(to, waiting + n);
    const seat = this.seats.get(to);
    if (seat) seat.engine.receive(n, from);
    else if (to === this.selfId) this.deps.rubble(n, from);
    else this.deps.send(to, encodeRubble(n, from));
  }

  private rivals(): Rival[] {
    return this.members.filter((m) => !m.late).map((m) => {
      const b = this.boards.get(m.id);
      const seat = this.seats.get(m.id);
      return { id: m.id, alive: m.alive && !m.away, height: rivalHeight(seat?.engine.grid, b), score: m.score, target: seat?.target ?? b?.tg ?? '', pending: seat ? seat.engine.pending() : b?.pn ?? 0 };
    });
  }

  private botTarget(seat: BotSeat): string {
    const rivals = this.rivals();
    if (seat.level === 0) return pickTarget(C.TARGET_RANDOM, seat.id, rivals, '', this.rand);
    if (seat.level === 1) return pickTarget(C.TARGET_ATTACKERS, seat.id, rivals, '', this.rand);
    return spreadTarget(seat.id, rivals, this.rand);
  }

  private routeBot(seat: BotSeat, events: EngineEvent[]): void {
    const m = this.byId(seat.id);
    if (!m) return;
    for (const e of events) {
      if (e.t === 'clear' && this.mode === C.MODE_VERSUS && e.sent > 0) {
        const to = this.botTarget(seat);
        seat.target = to;
        if (to) this.deliver(to, e.sent, seat.id);
      }
    }
    if (this.mode === C.MODE_COOP) this.board.events(events);
    const eng = seat.engine;
    m.score = eng.score;
    m.lines = eng.lines;
    m.sent = eng.sent;
    if (!eng.alive && m.alive) this.knockOut(m);
    if (this.mode === C.MODE_RACE && eng.lines >= C.RACE_LINES && m.fin === 0) m.fin = Math.max(1, Math.round(eng.time * 100));
  }

  update(dt: number): void {
    this.phaseT += dt;
    this.stAcc += dt;
    if (this.ph === PH_COUNTDOWN && this.phaseT >= C.COUNTDOWN) this.beginPlay();
    else if (this.ph === PH_PLAYING) this.play(dt);
    else if (this.ph === PH_ROUND_END && this.phaseT >= C.ROUND_END) this.startRound();
    else if (this.ph === PH_MATCH_END && this.phaseT >= C.MATCH_END_IDLE) this.toLobby();
    if ((this.dirty && this.stAcc >= ST_GAP) || this.urgent || this.stAcc >= 1) {
      this.dirty = false;
      this.urgent = false;
      this.stAcc = 0;
      this.deps.send('all', encodeState(this.state()));
    }
  }

  private beginPlay(): void {
    this.ph = PH_PLAYING;
    this.phaseT = 0;
    this.silence.clear();
    this.rising = 0;
    for (const s of this.seats.values()) s.frozen = false;
    this.dirty = true;
    this.urgent = true;
  }

  private play(dt: number): void {
    const level = levelAt(this.mode, this.phaseT, this.team.lines, this.team.width);
    const hz = Math.max(3, Math.min(C.BOARD_HZ, Math.floor(24 / Math.max(1, this.seats.size))));
    const shared = this.mode === C.MODE_COOP;
    for (const seat of this.seats.values()) {
      const events = seat.step(dt, level);
      if (events.length > 0) this.routeBot(seat, events);
      if (seat.due(hz, events.some(isMajor))) this.announceBot(seat, shared);
    }
    if (this.mode === C.MODE_TIMED) for (const seat of this.seats.values()) if (seat.stopAtTime()) this.markDone(seat.id);
    for (const id of this.silence.tick(dt, this.watched())) this.goQuiet(id);
    if (this.mode === C.MODE_VERSUS) this.suddenDeath(dt);
    for (const [id, v] of this.allowance) this.allowance.set(id, Math.min(C.ATTACK_BURST, v + dt * C.ATTACK_RATE));
    this.watchAway(dt);
    if (shared && this.coop && this.tally.tick(dt)) this.board.rise(this.coop);
    if (shared) for (const s of this.seats.values()) s.engine.level = level;
    const v = verdict(this.mode, this.members, this.phaseT);
    if (v.over) this.finishRound(v.winner);
  }

  private markDone(id: string): void {
    const m = this.byId(id);
    if (m && m.fin === 0) m.fin = 1;
  }

  private announceBot(seat: BotSeat, shared: boolean): void {
    const b = seat.board(this.rd, shared, false);
    this.boards.set(seat.id, b);
    this.deps.board(seat.id, b);
    this.deps.send('all', encodeBoard(b, seat.id));
  }

  private watched(): string[] {
    return this.members.filter((m) => !m.bot && m.id !== this.selfId && !m.late && m.alive).map((m) => m.id);
  }

  private watchAway(dt: number): void {
    for (const id of this.away.tick(dt, (x) => this.byId(x) !== undefined)) {
      const m = this.byId(id);
      if (m?.alive) this.knockOut(m);
    }
  }

  private finishRound(winner: number): void {
    this.rw = winner;
    const champ = this.members.find((m) => m.slot === winner);
    if (this.mode === C.MODE_VERSUS && champ) champ.wins++;
    for (const m of this.members) if (m.alive && !m.late && this.mode === C.MODE_VERSUS) m.place = 1;
    const target = this.settings.rounds;
    const matchDone = this.mode !== C.MODE_VERSUS || (champ?.wins ?? 0) >= target;
    if (this.mode !== C.MODE_VERSUS) this.rankPlaces();
    this.win = matchDone ? winner : -1;
    this.ph = matchDone ? PH_MATCH_END : PH_ROUND_END;
    this.phaseT = 0;
    for (const s of this.seats.values()) s.frozen = true;
    this.dirty = true;
    this.urgent = true;
  }

  private rankPlaces(): void {
    ranking(this.mode, this.members).forEach((m, i) => { m.place = i + 1; });
  }

  // The new host takes over a room another page was running, from what that page last announced.
  restore(st: StateMsg, boards: Map<string, BoardMsg>, grid: Grid | null, known: Set<string>): void {
    restoreRoom(this, st, boards, grid, known);
    this.dirty = true;
  }
}
