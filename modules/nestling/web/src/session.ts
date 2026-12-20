import { ASK_MS, BEAT_MS, HOST_QUIET_MS, LOST_SHOW_MS, NUDGE_GAP_MS, SYNC_GAP_MS } from './consts.ts';
import type { PeerInfo, Transport, WelcomeInfo } from '../../../../web-shared/src/net.ts';
import type { Entry } from './rules/codec.ts';
import type { Act, Config } from './rules/game.ts';
import type { Loaded } from './save.ts';
import type { Settings } from './table.ts';
import type { Note } from './rules/state.ts';
import { needsMe } from './attention.ts';
import { Limits } from './limits.ts';
import { decide, newer, type Claim } from './takeover.ts';
import { Table } from './table.ts';
import { cleanName, tableId } from './util.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import { Assembler, frames, privateView, type Frame, type PrivView, type PubView } from './view.ts';
import { parseFromHost, parseToHost, type FromHost, type Lobby, type ToHost } from './wire.ts';

export interface Events {
  changed(): void;
  cue(name: string): void;
  notes(n: Note[], v: number): void;
}

export interface SessionOpts {
  transport: Transport;
  clock: () => number;
  rnd: () => number;
  events?: Events;
  // Reads a table back from the store when the host changes mid-game.
  recover?: (tid: string) => Promise<Loaded | null>;
  saved?: (t: Table) => void;
}

const NOTE_CHUNK = 60;

// One page's whole view of the table: what the host said last and, on the host page, the table itself.
export class Session {
  selfId = '';
  hostId = '';
  readonly peers = new Map<string, string>();
  private readonly members = new Map<string, string>();
  view: PubView | null = null;
  priv: PrivView | null = null;
  lobby: Lobby | null = null;
  table: Table | null = null;
  ended = '';
  // Moves other pages saw that the saved copy did not have, after a takeover.
  lost = 0;
  lostAt = 0;
  nudgedBy = '';
  nudgedAt = -1e9;
  private nudgeReadyAt = -1e9;
  private nudgeSent = false;
  private nudgeNoOne = -1e9;
  private nudgeFor = '';
  viewAt = 0;
  private readonly asm = new Assembler();
  private lastPublish = 0;
  private lastShown = -1;
  private lastSync = -1e9;
  private claiming: Claim | null = null;
  private gen = 0;
  private hidden = false;
  private readonly limits = new Limits();
  private syncDue = false;

  constructor(private readonly o: SessionOpts) {}

  get isHost(): boolean {
    return this.selfId !== '' && this.hostId === this.selfId;
  }

  // The seat this page plays, or -1 when only watching.
  get seat(): number {
    if (this.isHost && this.table && !this.claiming) return this.table.seatOf(this.selfId);
    return this.priv && this.priv.seat >= 0 ? this.priv.seat : -1;
  }

  // True while a new host is still finding out which copy of the table is the newest.
  get recovering(): boolean {
    return this.claiming !== null;
  }

  get hostQuiet(): boolean {
    return !this.isHost && !!this.view && this.o.clock() - this.viewAt > HOST_QUIET_MS;
  }

  nameOf(seat: number): string {
    return this.view?.seats[seat]?.name ?? this.lobby?.seats[seat]?.name ?? 'Someone';
  }

  onWelcome(w: WelcomeInfo): void {
    this.selfId = w.you;
    this.hostId = w.host;
    this.peers.clear();
    this.members.clear();
    for (const p of w.peers) this.remember(p);
    if (this.isHost) this.assumeHost();
    else this.followHost(true);
    this.o.events?.changed();
  }

  onJoin(p: PeerInfo): void {
    this.remember(p);
    if (this.table && this.isHost) {
      this.table.join(p.id, p.name, this.members.get(p.id));
      this.publish(true);
    }
    this.o.events?.changed();
  }

  onLeave(id: string): void {
    this.peers.delete(id);
    this.members.delete(id);
    this.limits.forget(id);
    if (this.table && this.isHost) {
      this.table.leave(id);
      this.publish(true);
    }
    this.o.events?.changed();
  }

  onHost(id: string): void {
    const was = this.hostId;
    this.hostId = id;
    if (id === this.selfId) {
      if (was !== id) this.assumeHost();
    } else this.followHost(was !== id);
    this.o.events?.changed();
  }

  // A page that is not host forgets any table it held and asks the host for the state.
  private followHost(changed: boolean): void {
    this.table = null;
    this.claiming = null;
    if (!changed) return;
    this.send({ t: 'sync' });
    this.send({ t: 'hid', on: this.hidden });
  }

  // Every way of becoming host comes through here: ask the others, read the save, keep the newest.
  private assumeHost(): void {
    if (this.claiming) return;
    if (!this.table) this.table = new Table(() => this.o.clock(), this.o.rnd, tableId(this.o.rnd));
    const t = this.table;
    if (!this.peers.has(this.selfId)) this.peers.set(this.selfId, 'You');
    const own = t.g ? { tid: t.tid, v: t.g.v, gen: t.gen } : this.view ? { tid: this.view.tid, v: this.view.v, gen: this.gen } : null;
    const c: Claim = { until: this.o.clock() + (this.peers.size > 1 ? ASK_MS : 0), resent: false, started: false, best: own, hid: new Map() };
    this.claiming = c;
    if (this.peers.size > 1) this.broadcast({ t: 'Q' });
    else void this.settle(c);
  }

  private async settle(c: Claim): Promise<void> {
    const t = this.table;
    if (!t) return;
    c.started = true;
    const best = c.best;
    let got: Loaded | null = null;
    if (best) {
      try {
        got = (await this.o.recover?.(best.tid)) ?? null;
      } catch {
        got = null;
      }
    }
    if (this.claiming !== c || this.table !== t) return;
    this.claiming = null;
    const pick = decide(t, best, got, (tid) => new Table(() => this.o.clock(), this.o.rnd, tid));
    const chosen = pick.table;
    this.noteLost(pick.behind);
    if (!chosen) {
      this.giveUp();
      this.o.events?.changed();
      return;
    }
    if (best) this.gen = Math.max(this.gen, chosen.gen = best.gen ?? 0);
    this.table = chosen;
    this.joinAll(chosen);
    for (const [pid, on] of c.hid) chosen.setHidden(pid, on);
    this.publish(true);
    this.o.events?.changed();
  }

  private giveUp(): void {
    this.ended = 'The host left and the table could not be picked up again.';
    this.broadcast({ t: 'end', why: this.ended });
  }

  private noteLost(n: number): void {
    if (n <= 0) return;
    this.lost = n;
    this.lostAt = this.o.clock();
    this.broadcast({ t: 'M', n });
  }

  nudgeLine(): string {
    return this.nudgedBy && this.o.clock() - this.nudgedAt < LOST_SHOW_MS ? `${this.nudgedBy} is waiting for you` : '';
  }

  // Milliseconds until this page may nudge again; the button stays off until then.
  nudgeWait(): number {
    if (this.nudgeFor !== this.nudgeTargets()) return 0;
    return Math.max(0, Math.ceil(this.nudgeReadyAt - this.o.clock()));
  }

  // What the person who nudged is told: that it went out, or that it was held back, and when to try again.
  nudgeNote(): string {
    const now = this.o.clock();
    const wait = this.nudgeWait();
    if (wait > 0) return `${this.nudgeSent ? 'Nudge sent' : 'Nudged a moment ago'}. You can nudge again in ${Math.ceil(wait / 1000)} s.`;
    return now - this.nudgeNoOne < LOST_SHOW_MS / 2 ? 'There is nobody to nudge right now.' : '';
  }

  private nudgeResult(sent: boolean, wait: number): void {
    const now = this.o.clock();
    this.nudgeSent = sent;
    this.nudgeReadyAt = now + wait;
    if (!sent && wait === 0) this.nudgeNoOne = now;
  }

  // A nudge says which seat and which version of the table it was for; one that crossed a move is dropped.
  private nudgeMeantForMe(m: { seat?: number; v?: number }): boolean {
    if (m.seat !== undefined && m.seat !== this.seat) return false;
    return m.v === undefined || !this.view || m.v >= this.view.v;
  }

  // A nudge belongs to one turn: once the table no longer waits on this person it is forgotten.
  private dropStaleNudge(): void {
    if (this.nudgedBy && !needsMe(this.view, this.priv, this.seat)) this.nudgedBy = '';
  }

  private nudgeTargets(): string {
    return (this.view?.waiting ?? []).filter((i) => i !== this.seat).join(',');
  }

  private gotNudge(by: string): void {
    this.nudgedBy = cleanName(by);
    this.nudgedAt = this.o.clock();
  }

  // Tells each person who may be nudged now; the host reaches itself without the relay.
  private nudgeFrom(by: string, t: Table, meant?: number): void {
    const r = t.nudgeBy(by, meant);
    const name = t.nameOf(by);
    for (const pid of r.sent) {
      if (pid === this.selfId) this.gotNudge(name);
      else this.sendTo(pid, { t: 'Z', by: name, seat: t.seatOf(pid), v: t.g?.v ?? 0 });
    }
    if (by === this.selfId) this.nudgeResult(r.sent.length > 0, r.wait);
    else if (!this.limits.replyTooSoon(by, this.o.clock(), 'nudge')) this.sendTo(by, { t: 'Y', sent: r.sent.length > 0, wait: r.wait });
    this.o.events?.changed();
  }

  // A short-lived line for the banner after a takeover that found an older copy.
  get lostNote(): string {
    if (this.lost <= 0 || this.o.clock() - this.lostAt > LOST_SHOW_MS) return '';
    return `The saved copy was ${this.lost === 1 ? 'one move' : `${this.lost} moves`} behind. Carrying on from there.`;
  }

  get myUid(): string {
    return cut(this.members.get(this.selfId) ?? '', 24);
  }

  get name(): string {
    return this.myName;
  }

  get myName(): string {
    return this.peers.get(this.selfId) ?? '';
  }

  // The relay's member id is the same for one person at every visit; names alone can repeat.
  private remember(p: PeerInfo): void {
    this.peers.set(p.id, cleanName(p.name));
    if (p.member) this.members.set(p.id, p.member);
  }

  // Who is on the line now is the truth: seats of pages that left while the host's own line was down are released first.
  private joinAll(t: Table): void {
    for (const s of t.lobby().seats) if (!s.bot && s.pid && !this.peers.has(s.pid)) t.leave(s.pid);
    for (const [id, name] of this.peers) t.join(id, name, this.members.get(id));
  }

  // Everything below is the host's side.

  private broadcast(m: FromHost): void {
    this.o.transport.send('all', JSON.stringify(m));
  }

  private sendTo(id: string, m: FromHost): void {
    this.o.transport.send(id, JSON.stringify(m));
  }

  // Sends the lobby and, once started, the table to everybody, and a private frame to each person.
  publish(withNotes: boolean): void {
    const t = this.table;
    if (!t || !this.isHost || this.claiming) return;
    const now = this.o.clock();
    this.lastPublish = now;
    this.syncDue = false;
    const lobby = t.lobby();
    this.lobby = lobby;
    this.broadcast({ t: 'L', lobby });
    const view = t.view();
    const notes = withNotes ? t.drainNotes() : [];
    if (view && t.g) {
      for (const f of frames(view)) this.broadcast(f);
      for (const [id] of this.peers) {
        if (id === this.selfId) continue;
        const seat = t.seatOf(id);
        this.sendTo(id, { t: 'H', p: seat >= 0 ? privateView(t.g, seat) : { v: view.v, seat: -1, hand: [], goal: '', opts: [] } });
      }
      for (let i = 0; i < notes.length; i += NOTE_CHUNK) this.broadcast({ t: 'N', v: view.v, n: notes.slice(i, i + NOTE_CHUNK) });
      this.showView(view, t.seatOf(this.selfId) >= 0 ? privateView(t.g, t.seatOf(this.selfId)) : { v: view.v, seat: -1, hand: [], goal: '', opts: [] });
      if (notes.length) this.o.events?.notes(notes, view.v);
      this.o.saved?.(t);
    }
    this.dropStaleNudge();
    this.o.events?.changed();
  }

  private showView(view: PubView, priv: PrivView): void {
    this.view = view;
    this.priv = priv;
    this.viewAt = this.o.clock();
    if (view.v !== this.lastShown) {
      this.lastShown = view.v;
      this.o.events?.cue('state');
    }
  }

  tick(): void {
    const t = this.table;
    if (!t || !this.isHost) return;
    const now = this.o.clock();
    if (this.claiming) {
      this.askStep(this.claiming, now);
      return;
    }
    let moved = false;
    try {
      moved = t.tick();
    } catch {
      moved = false;
    }
    if (moved) this.publish(true);
    else if (this.syncDue && now - this.lastPublish >= SYNC_GAP_MS) this.publish(false);
    else if (now - this.lastPublish > BEAT_MS) this.publish(false);
  }

  onMsg(from: string, d: unknown): void {
    try {
      this.route(from, d);
    } catch {
      this.o.events?.changed();
    }
  }

  private route(from: string, d: unknown): void {
    if (this.table && this.isHost) {
      if (!this.limits.allow(from, this.o.clock())) return;
      const m = parseToHost(d);
      if (m) this.hostGets(from, m);
      return;
    }
    const m = parseFromHost(d);
    if (m?.t === 'Q') this.answerAsk();
    else if (m && from === this.hostId) this.handle(m);
  }

  // A new host with no state asks everybody what they have before it starts anything.
  private answerAsk(): void {
    const v = this.view;
    if (v) this.send({ t: 'have', tid: v.tid, v: v.v, gen: this.gen });
    if (this.hidden) this.send({ t: 'hid', on: true });
  }

  private askStep(c: Claim, now: number): void {
    if (c.started) return;
    if (!c.resent && now >= c.until - ASK_MS / 2) {
      c.resent = true;
      this.broadcast({ t: 'Q' });
    }
    if (now >= c.until) void this.settle(c);
  }

  private hostGets(from: string, m: ToHost): void {
    const t = this.table;
    if (!t) return;
    if (this.claiming) {
      const c = this.claiming;
      if (m.t === 'have' && newer(m, c.best)) c.best = m;
      if (m.t === 'hid') c.hid.set(from, m.on);
      return;
    }
    switch (m.t) {
      case 'sync':
        this.replyTo(from);
        return;
      case 'have': return;
      case 'hid':
        t.setHidden(from, m.on);
        this.replyTo(from);
        return;
      case 'a':
        if (t.act(from, m.a, m.v) === null) this.publish(true);
        else this.replyTo(from);
        return;
      case 'u':
        if (t.undo(from)) this.publish(false);
        return;
      case 'claim': t.claim(from, m.i, this.peers.get(from) ?? '', this.members.get(from) ?? ''); this.publish(true); return;
      case 'cover':
        if (t.cover(from, m.i)) this.publish(true);
        return;
      case 'nudge':
        this.nudgeFrom(from, t, m.seat);
        return;
    }
  }

  // Answers a page that needs the table again, at most once a second however often it asks.
  private replyTo(from: string): void {
    const now = this.o.clock();
    if (this.limits.replyTooSoon(from, now)) this.syncDue = true;
    else this.publish(false);
  }

  private handle(m: FromHost): void {
    switch (m.t) {
      case 'L':
        this.lobby = m.lobby;
        this.gen = Math.max(this.gen, m.lobby.gen ?? 0);
        if (!m.lobby.started) {
          this.view = null;
          this.priv = null;
        }
        break;
      case 'G':
      case 'P': {
        const v = this.asm.feed(m as Frame);
        if (v) {
          this.view = v;
          this.viewAt = this.o.clock();
          if (v.v !== this.lastShown) {
            this.lastShown = v.v;
            this.o.events?.cue('state');
          }
        }
        break;
      }
      case 'H': this.priv = m.p; break;
      case 'N': this.o.events?.notes(m.n, m.v); break;
      case 'end': this.ended = m.why; break;
      case 'M':
        this.lost = m.n;
        this.lostAt = this.o.clock();
        break;
      case 'Z':
        if (this.nudgeMeantForMe(m)) this.gotNudge(m.by);
        break;
      case 'Y':
        this.nudgeResult(m.sent, m.wait);
        break;
    }
    this.dropStaleNudge();
    this.o.events?.changed();
  }

  private send(m: ToHost): boolean {
    if (this.isHost) return true;
    return this.o.transport.send('host', JSON.stringify(m));
  }

  // What the page does.

  act(a: Act): boolean {
    if (this.isHost && this.table) {
      if (this.claiming) return false;
      const err = this.table.act(this.selfId, a);
      this.publish(true);
      return err === null;
    }
    return this.send({ t: 'a', a, v: this.view?.v });
  }

  undo(): void {
    if (this.isHost && this.table) {
      if (this.table.undo(this.selfId)) this.publish(false);
    } else this.send({ t: 'u' });
  }

  // Lets a bot play for the person in this seat until they are back.
  cover(seat: number): void {
    if (this.isHost) this.table?.cover(this.selfId, seat);
    else this.send({ t: 'cover', i: seat });
  }

  nudge(): void {
    if (this.nudgeWait() > 0) return;
    const targets = this.nudgeTargets();
    this.nudgeFor = targets;
    const meant = /^\d$/.test(targets) ? Number(targets) : undefined;
    if (this.isHost && this.table) this.nudgeFrom(this.selfId, this.table, meant);
    else if (this.send(meant === undefined ? { t: 'nudge' } : { t: 'nudge', seat: meant })) this.nudgeResult(true, NUDGE_GAP_MS);
  }

  claim(i: number): void {
    if (this.isHost && this.table) {
      this.table.claim(this.selfId, i, this.myName, this.members.get(this.selfId) ?? '');
      this.publish(true);
    } else this.send({ t: 'claim', i });
  }

  // Tells the host this page is hidden or back, so a forgotten tab does not hold the table up for good.
  reportHidden(on: boolean): void {
    this.hidden = on;
    if (!this.isHost) this.send({ t: 'hid', on });
    else if (this.table) {
      this.table.setHidden(this.selfId, on);
      this.publish(false);
    }
  }

  resync(): void {
    const now = this.o.clock();
    if (this.isHost || now - this.lastSync < 1500) return;
    this.lastSync = now;
    this.send({ t: 'sync' });
  }

  // Lobby controls, for the host only.

  lobbyDo(fn: (t: Table) => void): void {
    if (!this.table || !this.isHost || this.claiming || this.table.started) return;
    fn(this.table);
    if (!this.table.started) this.joinAll(this.table);
    this.publish(true);
  }

  startGame(): void {
    this.lobbyDo((t) => { t.gen = ++this.gen; t.start(); });
  }

  resumeTable(cfg: Config, log: Entry[], tid: string, settings?: Settings): boolean {
    const t = this.table;
    const newId = tableId(this.o.rnd);
    if (!t || !this.isHost || this.claiming || t.started) return false;
    if (!t.resume(cfg, log, newId, settings)) return false;
    t.from = tid;
    t.gen = ++this.gen;
    this.joinAll(t);
    this.publish(true);
    return true;
  }

  // After a finished game: back to a fresh lobby with the same people and bots.
  again(): void {
    const old = this.table;
    if (!old || !this.isHost || this.claiming || this.view?.phase !== 'over') return;
    const t = new Table(() => this.o.clock(), this.o.rnd, tableId(this.o.rnd));
    t.rounds = old.rounds;
    t.autopilot = old.autopilot;
    t.level = old.level;
    t.swap = old.swap;
    const seated = new Set(old.seats.map((s) => s.pid));
    const order = [...this.peers].sort((a, b) => Number(seated.has(a[0])) - Number(seated.has(b[0])));
    for (const [id, name] of order) t.join(id, name, this.members.get(id));
    for (const s of old.seats) if (s.bot) t.addBot();
    this.table = t;
    this.view = null;
    this.priv = null;
    this.publish(true);
  }
}
