import { Host } from './host.ts';
import type { Frame } from './view.ts';
import { View, frameOfSim } from './view.ts';
import type { PeerInfo, WelcomeInfo } from '../../../../web-shared/src/net.ts';
import type { Ev } from './sim-types.ts';
import { EV_FAIL } from './sim-types.ts';
import { decodeMines, decodeSnap, decodeState, encodeCmd, encodeMines, encodeSnap, encodeState, PH_LOBBY } from './wire.ts';
import type { Cmd, Member, MineRow, Snap, StateMsg } from './wire.ts';

export interface SessionDeps {
  send(to: string, json: string): boolean;
  fx(events: Ev[]): void;
  now(): number;
  seed?: number;
}

const ASK_WAIT = 1.2;
const QUEUE_MAX = 64;
const ASK_GAP_MS = 250;

// One page's part in a room: host (runs the match) or guest (plays what the host says), and the swap between the two.
interface Found { st?: StateMsg; snap?: Snap; mines?: MineRow[]; none?: boolean }

export class Session {
  you = '';
  hostId = '';
  readonly peers = new Map<string, PeerInfo>();
  host: Host | null = null;
  readonly view = new View();
  private lastSnap: Snap | null = null;
  private mines: MineRow[] = [];
  private hiddenNow = false;
  private asking: { left: number; before: string; found: Map<string, Found>; queued: Array<[string, unknown]>; until: number } | null = null;
  private late: Found | null = null;
  private lateBefore = '';
  private askedAt = new Map<string, number>();

  constructor(private readonly deps: SessionDeps) {}

  get isHost(): boolean { return this.host !== null; }

  onWelcome(w: WelcomeInfo): void {
    this.you = w.you;
    this.peers.clear();
    for (const p of w.peers) this.peers.set(p.id, p);
    const staleHost = this.host !== null && w.host === w.you && this.peers.size > 1;
    if (staleHost) this.demote();
    this.onHost(w.host);
    this.reconcile();
  }

  // After a drop and a resume, who is still here may have changed with no word of it.
  private reconcile(): void {
    const host = this.host;
    if (!host) return;
    for (const m of host.humans()) if (!this.peers.has(m.id) && !m.away) host.removeHuman(m.id);
    for (const p of this.peers.values()) host.addHuman(p.id, p.name, p.member);
  }

  onJoin(p: PeerInfo): void {
    this.peers.set(p.id, p);
    this.host?.addHuman(p.id, p.name, p.member);
  }

  onLeave(id: string): void {
    this.peers.delete(id);
    this.host?.removeHuman(id);
  }

  onHost(id: string): void {
    const before = this.hostId;
    this.hostId = id;
    if (id === this.you) {
      if (!this.host) this.become(before);
    } else {
      this.asking = null;
      this.late = null;
      this.view.follow();
      if (this.host) this.demote();
      this.sendVisibility();
    }
  }

  // The game this page knows best: its own as a guest, or the one it held as host a moment ago.
  private latest(): Found | null {
    const st = this.host?.state() ?? this.view.st;
    if (!st) return null;
    if (this.host) return { st, snap: { ...this.host.snap(), events: [] }, mines: this.host.sim?.mineRows() ?? [] };
    return { st, snap: this.view.last ?? this.lastSnap ?? undefined, mines: this.mines };
  }

  // A page that stops being host keeps what it knew, so it can still answer a newcomer who is handed the role.
  private demote(): void {
    const kept = this.latest();
    this.host = null;
    if (kept?.st) {
      this.view.reset();
      this.view.ep = Math.max(this.view.ep, kept.st.ep);
      this.view.st = kept.st;
      this.lastSnap = kept.snap ?? null;
      this.mines = kept.mines ?? [];
    }
  }

  // Every "I am host now" path ends here: ask the others for their game, take the newest, go on above its epoch.
  private become(before: string): void {
    if (this.peers.size <= 1) {
      this.promote(before, this.latest() ?? undefined);
      return;
    }
    this.asking = { left: ASK_WAIT, before, found: new Map(), queued: [], until: this.deps.now() + ASK_WAIT * 1000 };
    this.deps.send('all', JSON.stringify({ m: 'ask' }));
  }

  private finishAsking(): void {
    const a = this.asking;
    if (!a) return;
    this.asking = null;
    const own = this.latest();
    let best: Found | undefined = own ?? undefined;
    for (const f of a.found.values()) {
      if (!f.st) continue;
      if (!best?.st || f.st.ep > best.st.ep || (f.st.ep === best.st.ep && f.st.v > best.st.v)) best = f;
    }
    this.promote(a.before, best);
    this.late = best?.st ? null : {};
    this.lateBefore = a.before;
    for (const [from, d] of a.queued) this.onMsg(from, d);
  }

  private answer(to: string): void {
    const now = this.deps.now();
    if (now - (this.askedAt.get(to) ?? -ASK_GAP_MS) < ASK_GAP_MS) return;
    this.askedAt.set(to, now);
    this.deps.send(to, encodeCmd({ c: 'vis', hidden: this.hiddenNow }));
    const have = this.latest();
    if (!have?.st) {
      this.deps.send(to, JSON.stringify({ m: 'none' }));
      return;
    }
    this.deps.send(to, encodeState(have.st));
    if (have.mines?.length) this.deps.send(to, encodeMines(have.mines));
    if (have.snap) this.deps.send(to, encodeSnap(have.snap));
  }

  private promote(before: string, found?: Found): void {
    const st = found?.st;
    const epoch = Math.max(this.view.ep, this.host?.ep ?? 0, st?.ep ?? 0) + 1;
    const host = new Host(this.you, { send: this.deps.send, events: this.deps.fx, seed: this.deps.seed }, epoch);
    if (st) host.restore(st, found.snap ?? null, found.mines ?? []);
    this.host = host;
    if (this.hiddenNow) host.markHidden(this.you);
    for (const p of this.peers.values()) host.addHuman(p.id, p.name, p.member);
    for (const m of host.humans()) {
      if (m.id === this.you) continue;
      if (!this.peers.has(m.id)) host.removeHuman(m.id);
      else if (m.id === before) host.markHidden(m.id);
    }
    this.view.reset();
  }

  // Tells whoever is host whether this page can be seen, so a hidden page is not mistaken for a player at the table.
  private sendVisibility(): void {
    if (!this.you || this.host || !this.hostId) return;
    this.deps.send('host', encodeCmd({ c: 'vis', hidden: this.hiddenNow }));
  }

  onMsg(from: string, d: unknown): void {
    if (this.asking && this.deps.now() >= this.asking.until) this.finishAsking();
    if (typeof d === 'object' && d !== null && (d as { m?: unknown }).m === 'ask') {
      if (!this.asking && from !== this.you) this.answer(from);
      return;
    }
    if (this.asking) {
      this.collect(from, d);
      return;
    }
    if (this.host) {
      if (this.adoptLate(from, d)) return;
      const known = this.peers.get(from);
      if (known && !this.host.byId(from)) this.host.addHuman(known.id, known.name, known.member);
      this.host.handle(from, d);
      return;
    }
    if (from !== this.hostId || typeof d !== 'object' || d === null) return;
    const m = (d as { m?: unknown }).m;
    if (m === 's') {
      const s = decodeSnap(d);
      if (!s) return;
      this.lastSnap = s;
      const evs = this.view.onSnap(s, this.deps.now());
      if (evs && evs.length) this.deps.fx(evs);
    } else if (m === 'st') {
      const st = decodeState(d);
      if (st) this.view.onState(st);
    } else if (m === 'mz') {
      const rows = decodeMines(d);
      if (rows) this.mines = rows;
    } else if (m === 'r') {
      const c = (d as { c?: unknown }).c;
      if (typeof c === 'number') this.deps.fx([[EV_FAIL, c]]);
    }
  }

  // A host that started empty because nobody answered in time takes the old game when the answer turns up, as long as nothing has happened yet.
  private adoptLate(from: string, d: unknown): boolean {
    const m = typeof d === 'object' && d !== null ? (d as { m?: unknown }).m : null;
    if (m !== 'st' && m !== 's' && m !== 'mz') return false;
    if (from === this.you || !this.peers.has(from)) return true;
    if (!this.late || !this.host?.pristine()) { this.late = null; return true; }
    const f = this.late;
    if (m === 'st') f.st = decodeState(d) ?? f.st;
    else if (m === 's') f.snap = decodeSnap(d) ?? f.snap;
    else f.mines = decodeMines(d) ?? f.mines;
    if (f.st && f.st.ph !== PH_LOBBY && f.snap) {
      this.late = null;
      this.promote(this.lateBefore, f);
    }
    return true;
  }

  private collect(from: string, d: unknown): void {
    const a = this.asking;
    if (!a || typeof d !== 'object' || d === null) return;
    const m = (d as { m?: unknown }).m;
    const f = a.found.get(from) ?? {};
    if (m === 'cmd') {
      if (a.queued.length < QUEUE_MAX) a.queued.push([from, d]);
      return;
    }
    if (m === 'none') f.none = true;
    else if (m === 'st') f.st = decodeState(d) ?? f.st;
    else if (m === 's') f.snap = decodeSnap(d) ?? f.snap;
    else if (m === 'mz') f.mines = decodeMines(d) ?? f.mines;
    else return;
    a.found.set(from, f);
    const others = [...this.peers.keys()].filter((id) => id !== this.you);
    const done = (f?: Found): boolean => Boolean(f?.none || (f?.st && (f.snap || f.st.ph === PH_LOBBY)));
    if (others.every((id) => done(a.found.get(id)))) a.left = 0;
  }

  command(c: Cmd): void {
    if (c.c === 'vis') this.hiddenNow = c.hidden;
    if (this.host) this.host.command(c);
    else this.deps.send('host', encodeCmd(c));
  }

  update(dt: number): void {
    if (this.asking) {
      this.asking.left -= dt;
      if (this.asking.left <= 0 || this.peers.size <= 1) this.finishAsking();
    }
    this.host?.update(dt);
  }

  state(): StateMsg | null { return this.host ? this.host.state() : this.view.st; }

  me(): Member | undefined { return this.state()?.members.find((m) => m.id === this.you); }

  slot(): number { return this.me()?.slot ?? -1; }

  phase(): number { return this.state()?.ph ?? PH_LOBBY; }

  frame(nowMs: number): Frame | null {
    const h = this.host;
    if (!h) return this.view.frame(nowMs);
    return h.sim ? frameOfSim(h.sim, h.ph, h.speed, h.rdBits()) : null;
  }
}
