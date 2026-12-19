import * as C from './consts.ts';
import type { EngineEvent } from './engine.ts';
import { Grid, decodeGrid } from './grid.ts';
import { Host } from './host.ts';
import type { PeerInfo, WelcomeInfo } from '../../../../web-shared/src/net.ts';
import { LocalPlay } from './play.ts';
import type { Action, PlayLink } from './play.ts';
import { levelAt, rerunAllowed } from './rounds.ts';
import { whoOf } from './roster.ts';
import { idleColumns } from './teamplay.ts';
import type { Rival } from './rubble.ts';
import type { Handling } from './controls.ts';
import {
  PH_COUNTDOWN, PH_LOBBY, PH_PLAYING, decodeBoard, decodeCoop, decodeState, encodeAttack, encodeBoard, encodeCmd, encodeLock, encodeState,
} from './wire.ts';
import type { BoardMsg, Cmd, CoopGrid, Member, StateMsg } from './wire.ts';
import { cellsOf } from './pieces.ts';

export interface SessionDeps {
  send(to: string, json: string): boolean;
  // What just happened on this page's own quarry, for sound and sparks.
  events(list: EngineEvent[]): void;
  handling(): Handling;
  targetMode(): number;
  seed?: number;
}

const ASK_S = 0.8;

export const heightOf = (b: BoardMsg): number => Math.ceil(b.g.length / C.COLS);

// One page's part in a room: host (runs the round and the bots) or guest, and its own quarry either way.
export class Session {
  you = '';
  hostId = '';
  readonly peers = new Map<string, PeerInfo>();
  host: Host | null = null;
  st: StateMsg | null = null;
  local: LocalPlay | null = null;
  readonly boards = new Map<string, BoardMsg>();
  coop: CoopGrid | null = null;
  coopGrid: Grid | null = null;
  focus = '';
  chosen = '';
  // A private run for someone knocked out or late: nothing it does reaches the others.
  practice: LocalPlay | null = null;
  private practiceRd = -1;
  private practiceRuns = 0;
  private practiceWait = 0;
  private localRd = -1;
  private back: BoardMsg | null = null;
  private rerunAt = -1;
  private sat = false;
  private asking = 0;
  private offered: StateMsg | null = null;
  private readonly sitters = new Set<string>();
  private epSeen = 0;

  constructor(private readonly deps: SessionDeps) {}

  get isHost(): boolean { return this.host !== null; }

  onWelcome(w: WelcomeInfo): void {
    this.you = w.you;
    this.peers.clear();
    for (const p of w.peers) this.peers.set(p.id, p);
    this.onHost(w.host);
    this.reconcile();
  }

  // After a drop and a resume, who is still here may have changed with no word of it.
  private reconcile(): void {
    const host = this.host;
    if (!host) return;
    for (const m of host.humans()) if (!this.peers.has(m.id)) host.removeHuman(m.id);
    for (const p of this.peers.values()) if (host.byId(p.id)) host.addHuman(p.id, p.name, whoOf(p.member));
  }

  // Taking a seat happens when the person presses Play, not when their page opens.
  sit(): void {
    this.sat = true;
    const me = this.peers.get(this.you);
    if (this.host && me) this.host.addHuman(me.id, me.name, whoOf(me.member));
    else if (this.hostId) this.deps.send('host', '{"m":"sit"}');
  }

  onJoin(p: PeerInfo): void {
    this.peers.set(p.id, p);
  }

  onLeave(id: string): void {
    this.peers.delete(id);
    this.host?.removeHuman(id);
  }

  onHost(id: string): void {
    this.hostId = id;
    if (id === this.you && !this.host) this.promote();
    else if (id !== this.you && this.host) {
      this.st = this.host.state();
      this.host = null;
    }
    if (id !== this.you && this.sat) this.deps.send('host', '{"m":"sit"}');
  }

  private promote(): void {
    const prev = this.st;
    const host = new Host(this.you, {
      send: this.deps.send,
      board: (id, b) => this.boards.set(id, b),
      rubble: (n, from) => this.local?.receive(n, from),
      seed: this.deps.seed,
    }, (prev?.ep ?? 0) + 1);
    this.host = host;
    if (!prev && this.peers.size > 1) {
      this.asking = ASK_S;
      this.offered = null;
      this.sitters.clear();
      this.deps.send('all', '{"m":"ask"}');
      return;
    }
    this.seatRoom(host, prev);
  }

  // A host with no state of its own continues from the newest one a guest offered, else starts fresh.
  private seatRoom(host: Host, prev: StateMsg | null): void {
    if (prev) host.restore(prev, this.boards, this.coopGrid, new Set(this.peers.keys()));
    const me = this.peers.get(this.you);
    if (this.sat && me) host.addHuman(me.id, me.name, whoOf(me.member));
    for (const id of this.sitters) this.seatPeer(id);
    this.sitters.clear();
  }

  onMsg(from: string, d: unknown): void {
    if (typeof d !== 'object' || d === null) return;
    const o = d as Record<string, unknown>;
    if (o.m === 'b') this.onBoard(from, o);
    if (o.m === 'rs' && from === this.hostId) this.onBack(decodeBoard(o, 'rs'));
    if (o.m === 'ask' && !this.host && this.state()) this.deps.send(from, encodeState(this.state()!));
    if (this.host && this.asking > 0) {
      if (o.m === 'sit') this.sitters.add(from);
      const offer = o.m === 'st' ? decodeState(d) : null;
      if (offer && (!this.offered || offer.ep > this.offered.ep || (offer.ep === this.offered.ep && offer.rd > this.offered.rd))) this.offered = offer;
      return;
    }
    if (this.host) {
      if (o.m === 'sit') this.seatPeer(from);
      else this.host.handle(from, d);
      return;
    }
    if (from !== this.hostId) return;
    if (o.m === 'st') this.onState(decodeState(d));
    else if (o.m === 'cg') this.onCoop(decodeCoop(d));
    else if (o.m === 'rb' && typeof o.n === 'number' && typeof o.from === 'string') this.local?.receive(Math.max(0, Math.min(12, o.n)), o.from);
  }

  private onBoard(from: string, o: Record<string, unknown>): void {
    const b = decodeBoard(o);
    if (!b) return;
    const id = from === this.hostId && b.id ? b.id : from;
    if (id === this.you) return;
    this.boards.set(id, b);
  }

  private onState(st: StateMsg | null): void {
    if (!st || st.ep < this.epSeen) return;
    this.epSeen = st.ep;
    this.st = st;
  }

  private onCoop(cg: CoopGrid | null): void {
    if (!cg || cg.rd !== this.st?.rd || !this.coopGrid) return;
    this.coop = cg;
    if (decodeGrid(this.coopGrid, cg.g)) this.local?.engine.settle();
  }

  // The board this page left when it closed: put back at once if the round is already running here, else once it starts.
  private onBack(b: BoardMsg | null): void {
    if (b && this.local && b.rd === this.localRd) this.local.engine.resume(b);
    else this.back = b;
  }

  // A beat to the host so it can tell a page that is only hidden from one that has gone.
  beat(hidden = false): void {
    if (!this.host && this.hostId) this.deps.send('host', hidden ? '{"m":"hb","h":1}' : '{"m":"hb"}');
  }

  command(c: Cmd): void {
    if (this.host) this.host.command(c);
    else this.deps.send('host', encodeCmd(c));
  }

  state(): StateMsg | null { return this.host ? this.host.state() : this.st; }

  me(): Member | undefined { return this.state()?.members.find((m) => m.id === this.you); }

  phase(): number { return this.state()?.ph ?? PH_LOBBY; }

  // Out of the round: left and right follow another player's board.
  get out(): boolean { return !!this.local && !this.local.engine.alive && this.phase() === PH_PLAYING; }

  // New handling applies to the real run and any practice run at once.
  setHandling(h: Handling): void {
    this.local?.setHandling(h);
    this.practice?.setHandling(h);
  }

  // Watching the others: knocked out of a round that goes on, or seated late for it.
  get spectating(): boolean {
    const st = this.state();
    if (!st || st.ph !== PH_PLAYING || st.mode === C.MODE_COOP) return false;
    return this.out || (!this.local && !!this.me()?.late);
  }

  // Race and timed keep their own rerun; everyone else watching may practice instead.
  get canPractice(): boolean { return this.spectating && !this.canRerun; }

  get watching(): boolean { return this.spectating && !this.practice; }

  startPractice(): void {
    const st = this.state();
    if (!st || !this.canPractice || this.practice) return;
    this.practiceRd = st.rd;
    this.practiceWait = 0;
    this.freshPractice(st);
  }

  stopPractice(): void {
    this.practice?.stop();
    this.practice = null;
  }

  private freshPractice(st: StateMsg): void {
    this.practiceRuns++;
    const setup = { self: this.you, rd: st.rd, seed: st.seed + this.practiceRuns * 7919, mode: C.MODE_RACE, slot: 0, lane: 0, lanes: 1, width: C.COLS, grid: null };
    const run = new LocalPlay(setup, this.quietLink(), this.deps.handling(), C.TARGET_RANDOM);
    run.go();
    this.practice = run;
  }

  private quietLink(): PlayLink {
    return { board() {}, attack() {}, lock() {}, events: (list) => this.deps.events(list), rivals: () => [], blocked: () => false, idleCols: () => null, coop() {} };
  }

  private updatePractice(dt: number, st: StateMsg): void {
    const run = this.practice;
    if (!run) return;
    if (!this.canPractice || st.rd !== this.practiceRd) {
      this.stopPractice();
      return;
    }
    run.update(dt, 1);
    if (run.engine.alive && !run.finished) return;
    this.practiceWait += dt;
    if (this.practiceWait < 1.6) return;
    this.practiceWait = 0;
    this.freshPractice(st);
  }

  follow(dir: number): void {
    const alive = (this.state()?.members ?? []).filter((m) => m.alive && !m.late && m.id !== this.you && !m.away);
    if (alive.length === 0) return;
    const at = alive.findIndex((m) => m.id === this.focus);
    this.focus = alive[(at + dir + alive.length * 2) % alive.length].id;
  }

  press(a: Action, down: boolean, touch = false): void {
    if (this.practice) {
      this.practice.press(a, down, touch);
      return;
    }
    if (this.spectating && (a === 'left' || a === 'right')) {
      if (down) this.follow(a === 'left' ? -1 : 1);
      return;
    }
    this.local?.press(a, down, touch);
  }

  // Race and timed: a knocked out player may start their own run again while the clock allows.
  get canRerun(): boolean {
    const st = this.state();
    if (!st || !this.out || (st.mode !== C.MODE_RACE && st.mode !== C.MODE_TIMED)) return false;
    return rerunAllowed(st.mode, st.pt, st.members);
  }

  rerun(): void {
    const st = this.state();
    if (!st || !this.canRerun) return;
    this.localRd = -1;
    this.newRound(st);
    const local = this.local;
    if (!local) return;
    local.engine.time = st.pt;
    this.rerunAt = st.pt;
    if (this.host) this.host.retry(this.you);
    else this.deps.send('host', '{"m":"retry"}');
  }

  setTarget(id: string): void {
    this.chosen = id;
    if (this.local) {
      this.local.chosen = id;
      this.local.targetMode = C.TARGET_MANUAL;
    }
  }

  private seatPeer(id: string): void {
    const p = this.peers.get(id);
    if (p) this.host?.addHuman(p.id, p.name, whoOf(p.member));
  }

  update(dt: number): void {
    if (this.host && this.asking > 0) {
      this.asking -= dt;
      if (this.asking <= 0) this.seatRoom(this.host, this.offered);
      return;
    }
    this.host?.update(dt);
    const st = this.state();
    if (!st) return;
    this.sync(st);
    this.updatePractice(dt, st);
    const local = this.local;
    if (!local) return;
    const shared = this.coop?.lines ?? st.team.lines;
    local.update(dt, levelAt(st.mode, local.engine.time, shared, st.team.width));
  }

  private sync(st: StateMsg): void {
    if (st.ph === PH_LOBBY) {
      this.stopPractice();
      this.local = null;
      this.localRd = -1;
      this.coopGrid = null;
      this.coop = null;
      return;
    }
    const back = !this.local && this.back?.rd === st.rd && st.members.some((m) => m.id === this.you && !m.late && !m.away);
    if ((st.rd !== this.localRd || back) && (st.ph === PH_COUNTDOWN || st.ph === PH_PLAYING)) this.newRound(st);
    const local = this.local;
    if (!local) return;
    if (st.ph === PH_PLAYING && local.frozen && !local.finished) local.go();
    if (st.ph !== PH_PLAYING && st.ph !== PH_COUNTDOWN && !local.frozen) local.stop();
    const me = st.members.find((m) => m.id === this.you);
    const fresh = this.rerunAt >= 0 && local.engine.time < this.rerunAt + 1.5;
    if (me && !me.alive && st.ph === PH_PLAYING && local.engine.alive && st.mode !== C.MODE_TIMED && !fresh) local.engine.alive = false;
  }

  private newRound(st: StateMsg): void {
    this.localRd = st.rd;
    this.local = null;
    this.coop = null;
    this.boards.clear();
    const seated = st.members.filter((m) => !m.late);
    const lane = seated.findIndex((m) => m.id === this.you);
    const me = seated[lane];
    this.coopGrid = st.mode === C.MODE_COOP ? this.host?.coop ?? new Grid(st.team.width) : null;
    if (!me || me.away) return;
    const setup = { self: this.you, rd: st.rd, seed: st.seed, mode: st.mode, slot: me.slot, lane, lanes: seated.length, width: st.team.width, grid: this.coopGrid };
    this.local = new LocalPlay(setup, this.link(), this.deps.handling(), this.deps.targetMode());
    if (this.chosen) this.local.chosen = this.chosen;
    if (this.back?.rd === st.rd) this.local.engine.resume(this.back);
    this.back = null;
    if (st.ph === PH_PLAYING) this.local.go();
  }

  private rivals(): Rival[] {
    const st = this.state();
    if (!st) return [];
    return st.members.filter((m) => !m.late).map((m) => {
      const b = this.boards.get(m.id);
      return { id: m.id, alive: m.alive && !m.away, height: b ? heightOf(b) : 0, score: m.score, target: b?.tg ?? '', pending: b?.pn ?? 0 };
    });
  }

  private link(): PlayLink {
    return {
      board: (b) => {
        this.boards.set(this.you, b);
        this.deps.send('all', encodeBoard(b));
        this.host?.onBoard(this.you, b);
      },
      attack: (to, n) => {
        if (this.host) this.host.handle(this.you, { m: 'at', to, n });
        else this.deps.send('host', encodeAttack(to, n));
      },
      lock: (kind, cells) => {
        if (!this.host) this.deps.send('host', encodeLock(this.localRd, kind, cells));
      },
      events: (list) => this.deps.events(list),
      rivals: () => this.rivals(),
      blocked: (x, y) => this.blockedByOthers(x, y),
      idleCols: () => this.idleCols(),
      coop: (list) => this.host?.board.events(list),
    };
  }

  private idleCols(): ReadonlySet<number> | null {
    const st = this.state();
    return st ? idleColumns(st.members.filter((m) => !m.late).slice(0, C.COOP_MAX), st.team.width) : null;
  }

  private blockedByOthers(x: number, y: number): boolean {
    for (const [id, b] of this.boards) {
      const m = this.state()?.members.find((x) => x.id === id);
      if (id === this.you || !b.p || !b.alive || m?.away || m?.alive === false) continue;
      if (cellsOf(b.p.kind, b.p.rot).some(([cx, cy]) => b.p!.x + cx === x && b.p!.y + cy === y)) return true;
    }
    return false;
  }
}
