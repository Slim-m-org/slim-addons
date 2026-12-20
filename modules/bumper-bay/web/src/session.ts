import { ARENA_GEN } from './arena.ts';
import { Host } from './host.ts';
import { View } from './view.ts';
import type { Frame } from './view.ts';
import type { Ev } from './sim.ts';
import { decodeSnap, decodeState, encodeCmd, encodeInput, encodeSnap, encodeState, PH_LOBBY } from './wire.ts';
import type { Cmd, Member, Snap, StateMsg } from './wire.ts';
import type { PeerInfo, WelcomeInfo } from '../../../../web-shared/src/net.ts';
import { INPUT_HZ } from './consts.ts';

export interface SessionDeps {
  send(to: string, json: string): boolean;
  fx(events: Ev[]): void;
  now(): number;
  seed?: number;
}

const INTERP_DELAY_MS = 75;
const SEEK_MS = 1000;
// A page says what arena set it can draw when it takes a seat; a page from before the field sends none, which reads as the oldest set.
const SEAT = JSON.stringify({ m: 'seat', ca: ARENA_GEN });
const NEED = JSON.stringify({ m: 'need' });

const seatGen = (d: object): number => { const ca = (d as { ca?: unknown }).ca; return typeof ca === 'number' && Number.isFinite(ca) ? Math.max(0, Math.floor(ca)) : 0; };

// One page's part in a room: host (runs the match) or guest (plays what the host says), and the swap between the two.
export class Session {
  you = '';
  hostId = '';
  readonly peers = new Map<string, string>();
  private readonly members = new Map<string, string>();
  host: Host | null = null;
  readonly view = new View();
  private mx = 0;
  private my = 0;
  private dashN = 0;
  private useN = 0;
  private hopN = 0;
  private sentAt = -1e9;
  private sentKey = '';
  private hidden = false;
  private played = false;
  private seated = new Set<string>();
  private seek: { until: number; st: StateMsg | null; snap: Snap | null } | null = null;

  constructor(private readonly deps: SessionDeps) {}

  get isHost(): boolean { return this.host !== null; }

  onWelcome(w: WelcomeInfo): void {
    this.you = w.you;
    this.peers.clear();
    this.members.clear();
    for (const p of w.peers) { this.peers.set(p.id, p.name); if (p.member) this.members.set(p.id, p.member); }
    if (this.played) this.seated.add(w.you);
    this.onHost(w.host);
    this.reconcile();
  }

  // Someone is seated when they press Play, not while they are still on the start screen.
  seat(): void {
    this.played = true;
    if (this.host) this.seatPeer(this.you);
    else if (this.hostId) this.deps.send('host', SEAT);
  }

  // Without a `gen` nothing is known yet about what that page can draw, which is not the same as an older page.
  private seatPeer(id: string, gen = this.host && id === this.you ? ARENA_GEN : -1): void {
    if (!this.peers.has(id)) return;
    this.seated.add(id);
    this.host?.addHuman(id, this.peers.get(id) ?? 'Player', this.members.get(id), gen);
  }

  // After a drop and a resume, who is still here may have changed with no word of it.
  private reconcile(): void {
    const host = this.host;
    if (!host) return;
    for (const m of host.humans()) if (!this.peers.has(m.id)) host.removeHuman(m.id);
    for (const id of this.peers.keys()) if (this.seated.has(id)) this.seatPeer(id);
  }

  onJoin(p: PeerInfo): void {
    this.peers.set(p.id, p.name);
    if (p.member) this.members.set(p.id, p.member);
    if (this.seated.has(p.id)) this.seatPeer(p.id);
  }

  onLeave(id: string): void {
    this.peers.delete(id);
    this.members.delete(id);
    this.seated.delete(id);
    this.host?.removeHuman(id);
  }

  onHost(id: string): void {
    this.hostId = id;
    if (id === this.you && !this.host) this.promote();
    else if (id !== this.you) {
      if (this.host) {
        this.view.seed(this.host.state(), this.host.snap());
        this.host = null;
      }
      this.view.rebase();
      this.seek = null;
      if (this.played) this.deps.send('host', SEAT);
    }
  }

  // A page made host with nothing to go on first asks the others for what they saw, so a match is not lost to a newcomer.
  private promote(): void {
    const others = [...this.peers.keys()].some((id) => id !== this.you);
    if (this.view.st || !others) {
      this.finishPromote(this.view.st, this.view.last);
      return;
    }
    this.seek = { until: this.deps.now() + SEEK_MS, st: null, snap: null };
    this.deps.send('all', NEED);
  }

  private finishPromote(st: StateMsg | null, snap: Snap | null): void {
    const epoch = Math.max(this.view.ep, st?.ep ?? 0, snap?.ep ?? 0) + 1;
    const host = new Host(this.you, { send: this.deps.send, events: this.deps.fx, seed: this.deps.seed }, epoch);
    if (st) for (const m of st.members) if (!m.bot && this.peers.has(m.id)) this.seated.add(m.id);
    if (this.played) this.seated.add(this.you);
    const joiners = [...this.peers].filter(([id]) => this.seated.has(id)).map(([id, name]) => ({ id, name, member: this.members.get(id) }));
    if (st) host.restore(st, snap, new Set(this.peers.keys()), joiners);
    this.host = host;
    if (!st) for (const j of joiners) host.addHuman(j.id, j.name, j.member);
    this.view.reset();
  }

  // The newest state and snapshot offered by the other pages while this one was looking.
  private offer(st: StateMsg | null, snap: Snap | null): void {
    const seek = this.seek;
    if (!seek) return;
    if (st && (!seek.st || st.ep > seek.st.ep || (st.ep === seek.st.ep && st.ph !== seek.st.ph))) seek.st = st;
    if (snap && (!seek.snap || snap.ep > seek.snap.ep || (snap.ep === seek.snap.ep && snap.n > seek.snap.n))) seek.snap = snap;
  }

  onMsg(from: string, d: unknown): void {
    if (typeof d !== 'object' || d === null) return;
    const m = (d as { m?: unknown }).m;
    if (this.host) {
      if (m === 'seat') this.seatPeer(from, seatGen(d));
      else this.host.handle(from, d);
      return;
    }
    if (this.seek) {
      if (m === 'seat') this.seated.add(from);
      else if (m === 's') this.offer(null, decodeSnap(d));
      else if (m === 'st') this.offer(decodeState(d), null);
      return;
    }
    if (from !== this.hostId) return;
    if (m === 'need') this.answer();
    else if (m === 's') {
      const s = decodeSnap(d);
      const evs = s ? this.view.onSnap(s, this.deps.now()) : null;
      if (evs && evs.length) this.deps.fx(evs);
    } else if (m === 'st') {
      const st = decodeState(d);
      if (st) this.view.onState(st);
    }
  }

  // The new host asked what this page last saw; tell it, newest state first.
  private answer(): void {
    if (this.view.st) this.deps.send('host', encodeState(this.view.st));
    if (this.view.last) this.deps.send('host', encodeSnap(this.view.last));
  }

  setMove(mx: number, my: number): void {
    this.mx = mx;
    this.my = my;
  }

  // A hidden tab stops drawing frames, so a timer keeps telling the host it is still here.
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.flushInput(this.deps.now(), true);
  }

  beat(nowMs: number): void {
    if (this.hidden) this.flushInput(nowMs, true);
  }

  pressDash(): void { this.dashN++; this.flushInput(this.deps.now(), true); }
  pressUse(): void { this.useN++; this.flushInput(this.deps.now(), true); }
  pressHop(): void { this.hopN++; this.flushInput(this.deps.now(), true); }

  command(c: Cmd): void {
    if (this.host) this.host.command(c);
    else this.deps.send('host', encodeCmd(c));
  }

  update(dt: number, nowMs: number): void {
    if (this.seek && nowMs >= this.seek.until) {
      const { st, snap } = this.seek;
      this.seek = null;
      this.finishPromote(st, snap);
    }
    if (this.host) {
      this.host.input(this.you, { x: this.mx, y: this.my, d: this.dashN, u: this.useN, h: this.hopN });
      this.host.update(dt);
    } else this.flushInput(nowMs, false);
  }

  private flushInput(nowMs: number, force: boolean): void {
    if (this.host) {
      this.host.input(this.you, { x: this.mx, y: this.my, d: this.dashN, u: this.useN, h: this.hopN });
      return;
    }
    if (!this.you || !this.view.st) return;
    const key = `${this.mx.toFixed(2)},${this.my.toFixed(2)},${this.dashN},${this.useN},${this.hopN}`;
    const age = nowMs - this.sentAt;
    if (!force && ((key === this.sentKey && age < 250) || age < 1000 / INPUT_HZ)) return;
    if (this.deps.send('host', encodeInput({ x: this.mx, y: this.my, d: this.dashN, u: this.useN, h: this.hopN, ...(this.hidden ? { v: 0 } : {}) }))) {
      this.sentAt = nowMs;
      this.sentKey = key;
    }
  }

  state(): StateMsg | null { return this.host ? this.host.state() : this.view.st; }

  me(): Member | undefined { return this.state()?.members.find((m) => m.id === this.you); }

  phase(): number { return this.state()?.ph ?? PH_LOBBY; }

  frame(nowMs: number): Frame | null {
    if (this.host) {
      const h = this.host;
      return {
        boats: h.sim.boats.filter((b): b is NonNullable<typeof b> => b !== null), ring: h.sim.ring, pickups: h.sim.pickups, pads: h.sim.pads,
        ph: h.ph, pt: h.phaseT, simT: h.sim.t, hill: h.sim.hillPos(), hillScore: h.sim.hillScore, hillGoal: h.sim.hillGoal,
      };
    }
    return this.view.frame(nowMs, INTERP_DELAY_MS);
  }
}
