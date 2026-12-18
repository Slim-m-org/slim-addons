import { Host } from './host.ts';
import { View } from './view.ts';
import type { Frame } from './view.ts';
import type { Ev } from './sim.ts';
import { decodeSnap, decodeState, encodeCmd, encodeInput, PH_LOBBY } from './wire.ts';
import type { Cmd, Member, StateMsg } from './wire.ts';
import type { PeerInfo, WelcomeInfo } from './net.ts';
import { INPUT_HZ } from './consts.ts';

export interface SessionDeps {
  send(to: string, json: string): boolean;
  fx(events: Ev[]): void;
  now(): number;
  seed?: number;
}

const INTERP_DELAY_MS = 75;

// One page's part in a room: host (runs the match) or guest (plays what the host says), and the swap between the two.
export class Session {
  you = '';
  hostId = '';
  readonly peers = new Map<string, string>();
  host: Host | null = null;
  readonly view = new View();
  private mx = 0;
  private my = 0;
  private dashN = 0;
  private useN = 0;
  private sentAt = -1e9;
  private sentKey = '';

  constructor(private readonly deps: SessionDeps) {}

  get isHost(): boolean { return this.host !== null; }

  onWelcome(w: WelcomeInfo): void {
    this.you = w.you;
    this.peers.clear();
    for (const p of w.peers) this.peers.set(p.id, p.name);
    this.onHost(w.host);
    this.reconcile();
  }

  // After a drop and a resume, who is still here may have changed with no word of it.
  private reconcile(): void {
    const host = this.host;
    if (!host) return;
    for (const m of host.humans()) if (!this.peers.has(m.id)) host.removeHuman(m.id);
    for (const [id, name] of this.peers) host.addHuman(id, name);
  }

  onJoin(p: PeerInfo): void {
    this.peers.set(p.id, p.name);
    this.host?.addHuman(p.id, p.name);
  }

  onLeave(id: string): void {
    this.peers.delete(id);
    this.host?.removeHuman(id);
  }

  onHost(id: string): void {
    this.hostId = id;
    if (id === this.you && !this.host) this.promote();
    else if (id !== this.you && this.host) {
      this.host = null;
      this.view.reset();
    }
  }

  private promote(): void {
    const epoch = this.view.ep + 1;
    const host = new Host(this.you, { send: this.deps.send, events: this.deps.fx, seed: this.deps.seed }, epoch);
    const known = new Set(this.peers.keys());
    if (this.view.st) host.restore(this.view.st, this.view.last, known);
    this.host = host;
    for (const [id, name] of this.peers) host.addHuman(id, name);
    this.view.reset();
  }

  onMsg(from: string, d: unknown): void {
    if (this.host) {
      this.host.handle(from, d);
      return;
    }
    if (from !== this.hostId || typeof d !== 'object' || d === null) return;
    const m = (d as { m?: unknown }).m;
    if (m === 's') {
      const s = decodeSnap(d);
      const evs = s ? this.view.onSnap(s, this.deps.now()) : null;
      if (evs && evs.length) this.deps.fx(evs);
    } else if (m === 'st') {
      const st = decodeState(d);
      if (st) this.view.onState(st);
    }
  }

  setMove(mx: number, my: number): void {
    this.mx = mx;
    this.my = my;
  }

  pressDash(): void { this.dashN++; this.flushInput(this.deps.now(), true); }
  pressUse(): void { this.useN++; this.flushInput(this.deps.now(), true); }

  command(c: Cmd): void {
    if (this.host) this.host.command(c);
    else this.deps.send('host', encodeCmd(c));
  }

  update(dt: number, nowMs: number): void {
    if (this.host) {
      this.host.input(this.you, { x: this.mx, y: this.my, d: this.dashN, u: this.useN });
      this.host.update(dt);
    } else this.flushInput(nowMs, false);
  }

  private flushInput(nowMs: number, force: boolean): void {
    if (this.host) {
      this.host.input(this.you, { x: this.mx, y: this.my, d: this.dashN, u: this.useN });
      return;
    }
    if (!this.you || !this.view.st) return;
    const key = `${this.mx.toFixed(2)},${this.my.toFixed(2)},${this.dashN},${this.useN}`;
    const age = nowMs - this.sentAt;
    if (!force && ((key === this.sentKey && age < 250) || age < 1000 / INPUT_HZ)) return;
    if (this.deps.send('host', encodeInput({ x: this.mx, y: this.my, d: this.dashN, u: this.useN }))) {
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
      return { boats: h.sim.boats.filter((b): b is NonNullable<typeof b> => b !== null), ring: h.sim.ring, pickups: h.sim.pickups, pads: h.sim.pads, ph: h.ph, pt: h.phaseT, simT: h.sim.t };
    }
    return this.view.frame(nowMs, INTERP_DELAY_MS);
  }
}
