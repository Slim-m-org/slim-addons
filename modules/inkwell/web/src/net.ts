import { MAX_FRAME, SEND_BUDGET_PER_SEC } from './consts.ts';
import type { PeerInfo, Transport, WelcomeInfo } from './session.ts';

export type NetStatus = 'connecting' | 'online' | 'reconnecting' | 'closed';

export interface NetHandlers {
  onWelcome(w: WelcomeInfo & { maxPlayers: number }): void;
  onJoin(p: PeerInfo): void;
  onLeave(id: string): void;
  onHost(id: string): void;
  onMsg(from: string, d: unknown): void;
  onStatus(status: NetStatus, detail: string): void;
  onSaved(d: unknown): void;
  onStored(ok: boolean): void;
  // Every frame from the server, and the moment the socket goes, for the store helper.
  onFrame?(o: Record<string, unknown>): void;
  onDown?(): void;
}

export interface WsLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}

export type WsFactory = (url: string) => WsLike;

const RESUME_WINDOW_MS = 28000;

function str(v: unknown, max = 64): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= max ? v : null;
}

function parsePeer(v: unknown): PeerInfo | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id);
  if (!id) return null;
  const member = typeof o.member === 'string' && o.member.length > 0 && o.member.length <= 128 ? o.member : undefined;
  return { id, name: typeof o.name === 'string' ? o.name.slice(0, 80) : 'Player', member };
}

const BYE_TEXT: Record<string, string> = {
  room_full: 'This room is full. Try again when someone leaves.',
  going_away: 'The table closed. Press Play to start again.',
};

export function byeText(reason: string): string {
  return BYE_TEXT[reason] ?? `Disconnected (${reason}).`;
}

// A page of everybody's saved stats is far longer than anything another player can send.
const MAX_STORE_FRAME = 256 * 1024;

export class Net implements Transport {
  status: NetStatus = 'connecting';
  rttMs = 0;
  msgsIn = 0;
  msgsOut = 0;
  bytesIn = 0;
  bytesOut = 0;
  dropped = 0;
  maxFrameOut = 0;
  private ws: WsLike | null = null;
  private wantYield = false;
  private everYielded = false;
  private resume = '';
  private tokens = SEND_BUDGET_PER_SEC;
  private lastRefill = 0;
  private pingN = 0;
  private readonly pings = new Map<number, number>();
  private dropAt = 0;
  private closedForGood = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly url: string,
    private ticket: string,
    private readonly h: NetHandlers,
    private readonly make: WsFactory,
    private readonly clock: () => number,
  ) {}

  connect(): void {
    this.open(false);
    this.pingTimer = setInterval(() => this.sendPing(), 2000);
  }

  close(): void {
    this.closedForGood = true;
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.ws?.close();
  }

  private open(resuming: boolean): void {
    let ws: WsLike;
    try {
      ws = this.make(this.url);
    } catch {
      this.fail('The game could not open its connection.');
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      const hello = resuming ? { t: 'hello', v: 1, resume: this.resume } : { t: 'hello', v: 1, ticket: this.ticket };
      ws.send(JSON.stringify(hello));
    };
    ws.onmessage = (e) => this.onData(e.data);
    ws.onclose = () => this.onClose(ws);
    ws.onerror = () => undefined;
  }

  private onClose(ws: WsLike): void {
    if (ws !== this.ws) return;
    this.h.onDown?.();
    if (this.closedForGood) return;
    if (this.status === 'closed') return;
    if (!this.resume) {
      this.fail('Could not reach the game server.');
      return;
    }
    if (this.status !== 'reconnecting') {
      this.dropAt = this.clock();
      this.set('reconnecting', 'Reconnecting');
    }
    if (this.clock() - this.dropAt > RESUME_WINDOW_MS) {
      this.fail('The connection was lost. Close the game and press Play again.');
      return;
    }
    this.retryTimer = setTimeout(() => this.open(true), 1000);
  }

  private fail(text: string): void {
    this.closedForGood = true;
    this.set('closed', text);
  }

  private set(s: NetStatus, detail: string): void {
    this.status = s;
    this.h.onStatus(s, detail);
  }

  private onData(data: unknown): void {
    if (typeof data !== 'string' || data.length > MAX_STORE_FRAME) return;
    this.msgsIn++;
    this.bytesIn += data.length;
    let m: unknown;
    try {
      m = JSON.parse(data);
    } catch {
      return;
    }
    if (typeof m !== 'object' || m === null) return;
    const o = m as Record<string, unknown>;
    if (o.t === 'msg' && data.length > MAX_FRAME * 2) return;
    this.h.onFrame?.(o);
    switch (o.t) {
      case 'welcome': this.onWelcome(o); break;
      case 'join': {
        const p = parsePeer(o.peer);
        if (p) this.h.onJoin(p);
        break;
      }
      case 'leave': {
        const id = str(o.id);
        if (id) this.h.onLeave(id);
        break;
      }
      case 'host': {
        const id = str(o.id);
        if (id) this.h.onHost(id);
        break;
      }
      case 'msg': {
        const from = str(o.from);
        if (from) this.h.onMsg(from, o.d);
        break;
      }
      case 'pong': {
        const sent = typeof o.n === 'number' ? this.pings.get(o.n) : undefined;
        if (sent !== undefined) {
          this.rttMs = this.clock() - sent;
          this.pings.delete(o.n as number);
        }
        break;
      }
      case 'saved': this.h.onSaved(o.d); break;
      case 'stored': this.h.onStored(o.ok === true); break;
      case 'bye': {
        this.closedForGood = true;
        this.set('closed', byeText(typeof o.reason === 'string' ? o.reason.slice(0, 32) : 'going_away'));
        this.ws?.close();
        break;
      }
      default:
    }
  }

  private onWelcome(o: Record<string, unknown>): void {
    const you = str(o.you);
    const host = str(o.host);
    if (!you || !host || !Array.isArray(o.peers) || o.peers.length > 64) return;
    const peers: PeerInfo[] = [];
    for (const p of o.peers) {
      const peer = parsePeer(p);
      if (peer) peers.push(peer);
    }
    const resume = str(o.resume, 256);
    if (resume) this.resume = resume;
    const max = typeof o.max_players === 'number' && o.max_players >= 1 && o.max_players <= 64 ? Math.floor(o.max_players) : 12;
    this.set('online', '');
    this.h.onWelcome({ you, host, peers, maxPlayers: max });
    if (this.wantYield || this.everYielded) this.sendYield();
  }

  // A hidden page cannot step the match, so it asks the relay to give the host role to somebody who can.
  setYield(on: boolean): void {
    if (this.wantYield === on) return;
    this.wantYield = on;
    this.sendYield();
  }

  private sendYield(): void {
    if (this.wantYield) this.everYielded = true;
    this.raw(this.wantYield ? '{"t":"yield"}' : '{"t":"yield","off":true}');
  }

  private sendPing(): void {
    if (this.status !== 'online') return;
    const n = ++this.pingN;
    this.pings.set(n, this.clock());
    if (this.pings.size > 8) this.pings.delete(this.pings.keys().next().value as number);
    this.raw(JSON.stringify({ t: 'ping', n }));
  }

  private raw(frame: string): boolean {
    if (this.status !== 'online' || !this.ws) return false;
    if (new TextEncoder().encode(frame).length > MAX_FRAME - 64) {
      this.dropped++;
      return false;
    }
    const now = this.clock();
    this.tokens = Math.min(SEND_BUDGET_PER_SEC * 1.2, this.tokens + ((now - this.lastRefill) / 1000) * SEND_BUDGET_PER_SEC);
    this.lastRefill = now;
    if (this.tokens < 1) {
      this.dropped++;
      return false;
    }
    this.tokens -= 1;
    this.ws.send(frame);
    this.msgsOut++;
    const bytes = new TextEncoder().encode(frame).length;
    this.bytesOut += bytes;
    if (bytes > this.maxFrameOut) this.maxFrameOut = bytes;
    return true;
  }

  // Asks for what this player saved last time; a server without storage never answers.
  load(): boolean {
    return this.raw('{"t":"load"}');
  }

  save(d: unknown): boolean {
    return this.raw(JSON.stringify({ t: 'save', d }));
  }

  // One frame of the store helper's; throws when it could not go, which the helper turns into an error.
  store(frame: unknown): void {
    if (!this.raw(JSON.stringify(frame))) throw new Error('not sent');
  }

  send(to: string, dJson: string): boolean {
    return this.raw(`{"t":"send","to":${JSON.stringify(to)},"d":${dJson}}`);
  }
}
