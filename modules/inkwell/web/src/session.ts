import { Board, type Chunk } from './board.ts';
import { CHAT_KEEP } from './consts.ts';
import { Game, type Out } from './game.ts';
import { cleanName, clip } from './util.ts';
import { type Carry, emptyCarry, encodeBatch, encodeChunk, type FromHost, packState, parseFromHost, parseToHost, type PublicState, type Settings, type ToHost } from './wire.ts';

export interface Transport { send(to: string, dJson: string): boolean }
export interface PeerInfo { id: string; name: string; member?: string }
export interface WelcomeInfo { you: string; host: string; peers: PeerInfo[] }

export type ChatKind = 'say' | 'secret' | 'ok' | 'near' | 'sys';
export interface ChatLine { kind: ChatKind; from: string; text: string; at: number }

export interface Events {
  changed(): void;
  // A short name for something the player should hear.
  cue(name: string): void;
}

export interface SessionOpts {
  transport: Transport;
  clock: () => number;
  rnd: () => number;
  events?: Events;
}

function encode(m: FromHost): string {
  if (m.t === 's') return encodeChunk(m, m.r === 1);
  return m.t === 'sb' ? encodeBatch(m.c) : JSON.stringify(m);
}

const BOARD_OPS: readonly string[] = ['s', 'sb', 'u', 'y', 'e', 'rb', 'x'];
const BEAT_MS = 1000;
const CATCH_UP_PER_TICK = 3;
const SYNC_GAP_MS = 1500;
const HOST_QUIET_MS = 3500;
// A drawer's pieces wait here when the relay refuses them, so the host never sees a stroke with a hole in it.
const RESEND_KEEP = 200;

// One page's whole view of the table: what the host last said, the drawing, and, on the host page, the match itself.
export class Session {
  selfId = '';
  hostId = '';
  readonly peers = new Map<string, string>();
  private readonly members = new Map<string, string>();
  state: PublicState | null = null;
  stateAt = 0;
  readonly board = new Board();
  game: Game | null = null;
  myWord = '';
  choices: string[] = [];
  readonly myHints = new Map<number, string>();
  chat: ChatLine[] = [];
  // Counts every line ever added, so a view knows how many are new even when old ones are dropped.
  chatSeq = 0;
  private readonly outQueue: Array<{ to: string; json: string }> = [];
  private readonly resend: string[] = [];
  private carry: Carry = emptyCarry();
  private lastBeat = 0;
  private lastSync = -1e9;

  constructor(private readonly o: SessionOpts) {}

  get isHost(): boolean {
    return this.selfId !== '' && this.hostId === this.selfId;
  }

  get me() {
    return this.state?.players.find((p) => p.id === this.selfId) ?? null;
  }

  get isDrawer(): boolean {
    return this.state?.drawer === this.selfId && (this.state.phase === 'draw' || this.state.phase === 'choose');
  }

  // The host beats every second; a guest that has heard nothing for a while knows the table is stalled.
  get hostQuiet(): boolean {
    return !this.isHost && !!this.state && this.o.clock() - this.stateAt > HOST_QUIET_MS;
  }

  nameOf(id: string): string {
    return this.state?.players.find((p) => p.id === id)?.name ?? this.peers.get(id) ?? 'Someone';
  }

  // Milliseconds left in the phase, counted down from when the host last said.
  left(): number {
    if (!this.state) return 0;
    return Math.max(0, this.state.left - (this.o.clock() - this.stateAt));
  }

  private readonly out: Out = {
    all: (m) => {
      this.o.transport.send('all', encode(m));
      // The host's own board is the one the game draws on, so strokes are already on it.
      if (!BOARD_OPS.includes(m.t)) this.handle(m);
    },
    to: (id, m) => {
      if (id === this.selfId) this.handle(m);
      else {
        // A fresh picture replaces what was still waiting for that page.
        if (m.t === 'rs') this.outQueue.splice(0, this.outQueue.length, ...this.outQueue.filter((q) => q.to !== id));
        this.outQueue.push({ to: id, json: encode(m) });
      }
    },
  };

  onWelcome(w: WelcomeInfo): void {
    this.selfId = w.you;
    this.hostId = w.host;
    this.peers.clear();
    this.members.clear();
    for (const p of w.peers) this.remember(p);
    if (this.isHost && !this.game) this.becomeHost('');
    else if (this.isHost) this.reconcile();
    else {
      this.game = null;
      this.send({ t: 'sync' });
    }
    this.o.events?.changed();
  }

  // The relay's list is the truth about who is here, whatever joins and leaves this page missed.
  private reconcile(): void {
    const g = this.game;
    if (!g) return;
    const now = this.o.clock();
    for (const p of g.players.slice()) if (p.here && !this.peers.has(p.id)) g.leave(p.id, now);
    for (const [id, name] of this.peers) if (!g.here.some((p) => p.id === id)) g.join(id, name, this.members.get(id));
    this.beat(now, true);
  }

  private remember(p: PeerInfo): void {
    this.peers.set(p.id, cleanName(p.name));
    if (p.member) this.members.set(p.id, p.member);
    else this.members.delete(p.id);
  }

  onJoin(p: PeerInfo): void {
    this.remember(p);
    this.game?.join(p.id, p.name, p.member);
    this.o.events?.changed();
  }

  onLeave(id: string): void {
    this.peers.delete(id);
    this.members.delete(id);
    this.game?.leave(id, this.o.clock());
    this.o.events?.changed();
  }

  onHost(id: string): void {
    const was = this.hostId;
    this.hostId = id;
    if (id === this.selfId && !this.game) this.becomeHost(was);
    if (id !== this.selfId) {
      this.game = null;
      if (was !== id && this.isDrawer && this.myWord && this.state?.phase === 'draw') this.send({ t: 'word', w: this.myWord });
      else if (was !== id) this.send({ t: 'sync' });
    }
    this.o.events?.changed();
  }

  // Taking over: the last state everybody saw becomes the match, and the picture on this page stays.
  private becomeHost(was: string): void {
    const now = this.o.clock();
    if (this.state && this.state.phase !== 'lobby') {
      this.game = Game.adopt(this.state, this.out, this.board, this.o.rnd, this.selfId, now, this.carry);
      for (const p of this.game.players) p.here = this.peers.has(p.id);
      if (this.game.here.length < 2) this.game.abort('Not enough players to keep going.');
      else {
        this.game.checkDrawer(now);
        if (was && was !== this.selfId) this.game.skipDrawerOf(was, now);
        if (this.state.drawer === this.selfId && this.myWord) this.game.resumeWord(this.selfId, this.myWord, now);
      }
    } else {
      this.game = new Game(this.out, this.board, this.o.rnd, this.selfId);
    }
    this.game.hostId = this.selfId;
    if (!this.peers.has(this.selfId)) this.peers.set(this.selfId, 'You');
    for (const [id, name] of this.peers) this.game.join(id, name, this.members.get(id));
    this.game.dirty = true;
    this.beat(now, true);
  }

  onMsg(from: string, d: unknown): void {
    if (this.game && this.isHost) {
      const m = parseToHost(d);
      if (m) this.hostGets(from, m);
      return;
    }
    if (from !== this.hostId) return;
    const m = parseFromHost(d);
    if (m) this.handle(m);
  }

  private hostGets(from: string, m: ToHost): void {
    const g = this.game;
    if (!g) return;
    const now = this.o.clock();
    switch (m.t) {
      case 'g': g.guess(from, m.s, now); break;
      case 'pick': g.pick(from, m.i, now); break;
      case 'hint': g.hint(from); break;
      case 'hold': g.hold(this.o.clock()); break;
      case 'word': g.resumeWord(from, m.w, now); break;
      case 's': g.stroke(from, { id: m.id, kind: m.kind, color: m.color, width: m.width, at: m.at, pts: m.pts }); break;
      case 'u': g.undo(from); break;
      case 'y': g.redo(from); break;
      case 'e': g.erase(from, m.ids); break;
      case 'rb': g.rub(from, m.g, m.r, m.p); break;
      case 'x': g.clear(from); break;
      case 'sync': g.resync(from, now); break;
    }
    this.flushState();
  }

  private handle(m: FromHost): void {
    const ev = this.o.events;
    switch (m.t) {
      case 'st': this.applyState(m.s); break;
      case 's':
        if (!this.state || (this.isDrawer && m.r !== 1)) break;
        if (!this.board.apply(m, m.r === 1)) this.wantSync();
        break;
      case 'sb':
        if (this.state && !this.board.applyAll(m.c, true)) this.wantSync();
        break;
      case 'u':
        if (!this.isDrawer) this.board.undo();
        break;
      case 'y':
        if (!this.isDrawer) this.board.redo();
        break;
      case 'e':
        if (!this.isDrawer) this.board.erase(m.ids);
        break;
      case 'rb':
        if (!this.isDrawer) this.board.rub(m.g, m.r, m.p);
        break;
      case 'x':
        if (!this.isDrawer) this.board.clear();
        break;
      case 'rs':
        this.board.reset();
        break;
      case 'c': this.say(m.h ? 'secret' : 'say', m.f, m.s); break;
      case 'ok':
        this.say('ok', m.f, `${m.pts}`);
        ev?.cue(m.f === this.selfId ? 'mine' : 'ding');
        break;
      case 'cy': this.carry = { turn: m.turn, points: m.points, used: m.used, tally: m.tally }; break;
      case 'near': this.say('near', '', m.s); break;
      case 'sys': this.say('sys', '', m.s); break;
      case 'wd': this.choices = m.words; break;
      case 'mine': this.myWord = m.w; break;
      case 'hintl': this.myHints.set(m.i, m.ch); break;
    }
    ev?.changed();
  }

  private wantSync(): void {
    const now = this.o.clock();
    if (this.isHost || now - this.lastSync < SYNC_GAP_MS) return;
    this.lastSync = now;
    this.send({ t: 'sync' });
  }

  private say(kind: ChatKind, from: string, text: string): void {
    this.chat.push({ kind, from, text, at: this.o.clock() });
    this.chatSeq++;
    if (this.chat.length > CHAT_KEEP) this.chat.splice(0, this.chat.length - CHAT_KEEP);
  }

  private applyState(s: PublicState): void {
    const prev = this.state;
    this.state = { ...s, host: this.hostId || s.host };
    this.stateAt = this.o.clock();
    this.board.setInk(s.settings.ink);
    if (s.drawer && s.phase === 'choose' && (!prev || prev.turn !== s.turn)) this.say('sys', '', `${this.nameOf(s.drawer)} is choosing a word`);
    if (s.drawer && s.phase === 'draw' && prev && prev.phase === 'choose' && prev.turn === s.turn) this.say('sys', '', `${this.nameOf(s.drawer)} is drawing`);
    if (!prev || prev.turn !== s.turn || s.phase !== 'draw') this.resend.length = 0;
    if (!prev || prev.turn !== s.turn) {
      this.myWord = '';
      this.myHints.clear();
      if (!this.isHost || !prev) this.board.reset();
    }
    if (s.phase !== 'choose') this.choices = [];
    if (s.phase === 'lobby') {
      this.myWord = '';
      this.board.reset();
    }
    if (!prev || prev.phase !== s.phase) this.o.events?.cue(`phase-${s.phase}`);
  }

  // Sends the state to everybody if it changed, and at least once a second so a late page catches up.
  private beat(now: number, force = false): void {
    const g = this.game;
    if (!g) return;
    if (!force && !g.dirty && now - this.lastBeat < BEAT_MS) return;
    this.lastBeat = now;
    const st = g.state(now);
    this.o.transport.send('all', JSON.stringify({ t: 'st', s: packState(st) }));
    this.handle({ t: 'st', s: st });
  }

  private flushState(): void {
    if (this.game?.dirty) this.beat(this.o.clock(), true);
  }

  // Called a few times a second.
  tick(): void {
    const now = this.o.clock();
    if (this.game) {
      this.game.tick(now);
      this.beat(now);
    }
    while (this.resend.length && this.o.transport.send('host', this.resend[0])) this.resend.shift();
    for (let i = 0; i < CATCH_UP_PER_TICK && this.outQueue.length; i++) {
      const head = this.outQueue[0];
      if (!this.o.transport.send(head.to, head.json)) break;
      this.outQueue.shift();
    }
  }

  private send(m: ToHost): boolean {
    if (this.isHost) return true;
    return this.o.transport.send('host', JSON.stringify(m));
  }

  // What the page does.

  start(): void {
    if (this.game?.start(this.o.clock())) this.flushState();
  }

  hold(): void {
    if (this.isHost) this.game?.hold(this.o.clock());
    else if (this.state?.phase === 'results') this.send({ t: 'hold' });
  }

  // Only the host ends the results for everybody.
  again(): void {
    if (!this.isHost || this.game?.phase !== 'results') return;
    this.game.backToLobby();
    this.flushState();
  }

  setSettings(s: Partial<Settings>): void {
    this.game?.setSettings(s);
    this.flushState();
  }

  // False when the line never left this page, so the caller can keep the text for another try.
  guess(text: string): boolean {
    if (this.isHost) {
      this.game?.guess(this.selfId, text, this.o.clock());
      this.flushState();
      return true;
    }
    return this.send({ t: 'g', s: clip(text, 240) });
  }

  pick(i: number): void {
    const word = this.choices[i];
    if (word) this.myWord = word;
    if (this.isHost) {
      this.game?.pick(this.selfId, i, this.o.clock());
      this.flushState();
    } else this.send({ t: 'pick', i });
  }

  hint(): void {
    if (this.isHost) this.game?.hint(this.selfId);
    else this.send({ t: 'hint' });
  }

  // Drawing frames keep their order: once one is refused, the ones after it wait behind it.
  private sendDrawing(json: string): void {
    if (!this.resend.length && this.o.transport.send('host', json)) return;
    if (this.resend.length < RESEND_KEEP) this.resend.push(json);
  }

  canDraw(): boolean {
    return this.state?.phase === 'draw' && this.state.drawer === this.selfId;
  }

  draw(c: Chunk): boolean {
    if (!this.canDraw()) return false;
    if (this.isHost) {
      this.game?.stroke(this.selfId, c);
      return true;
    }
    if (!this.board.apply(c)) return false;
    this.sendDrawing(encodeChunk(c));
    return true;
  }

  undo(): void {
    if (!this.canDraw()) return;
    if (this.isHost) this.game?.undo(this.selfId);
    else if (this.board.undo()) this.sendDrawing(JSON.stringify({ t: 'u' }));
  }

  redo(): void {
    if (!this.canDraw()) return;
    if (this.isHost) this.game?.redo(this.selfId);
    else if (this.board.redo()) this.sendDrawing(JSON.stringify({ t: 'y' }));
  }

  erase(ids: number[]): void {
    if (!this.canDraw() || !ids.length) return;
    if (this.isHost) this.game?.erase(this.selfId, ids);
    else if (this.board.erase(ids)) this.sendDrawing(JSON.stringify({ t: 'e', ids }));
  }

  rub(g: number, r: number, p: number[]): void {
    if (!this.canDraw() || !p.length) return;
    if (this.isHost) this.game?.rub(this.selfId, g, r, p);
    else if (this.board.rub(g, r, p)) this.sendDrawing(JSON.stringify({ t: 'rb', g, r, p }));
  }

  clear(): void {
    if (!this.canDraw()) return;
    if (this.isHost) this.game?.clear(this.selfId);
    else if (this.board.clear()) this.sendDrawing(JSON.stringify({ t: 'x' }));
  }

  // The connection came back after a drop.
  resync(): void {
    if (!this.isHost) this.send({ t: 'sync' });
  }
}
