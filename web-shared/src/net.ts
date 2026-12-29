export type NetStatus = 'connecting' | 'online' | 'reconnecting' | 'closed';

// `member` is the same for one person on every visit, and absent from an older server.
export interface PeerInfo { id: string; name: string; member?: string }
export interface WelcomeInfo { you: string; host: string; peers: PeerInfo[] }
export interface Transport { send(to: string, dJson: string): boolean }

export interface NetHandlers {
  onWelcome(w: WelcomeInfo & { maxPlayers: number }): void;
  onJoin(p: PeerInfo): void;
  onLeave(id: string): void;
  onHost(id: string): void;
  onMsg(from: string, d: unknown): void;
  onStatus(status: NetStatus, detail: string): void;
  onSaved?(d: unknown): void;
  onStored?(ok: boolean): void;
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

export type Measure = (frame: string) => number;

export const utf8Length: Measure = (frame) => new TextEncoder().encode(frame).length;
export const utf16Length: Measure = (frame) => frame.length;

const BYE_TEXT: Record<string, string> = {
  room_full: 'This room is full. Try again when someone leaves.',
  going_away: 'The table closed. Press Play to start again.',
};

export function byeText(reason: string): string {
  return BYE_TEXT[reason] ?? `Disconnected (${reason}).`;
}

// What a bye frame's reason becomes before a game words it.
export function rawBye(reason: unknown): string {
  return typeof reason === 'string' ? reason.slice(0, 32) : 'going_away';
}

export function friendlyBye(reason: unknown): string {
  return byeText(rawBye(reason));
}

const UNREACHABLE = 'Could not reach the game server.';

export interface NetConfig {
  maxFrame: number;
  sendBudgetPerSec: number;
  clipName(name: string, max: number): string;
  // The largest frame taken from the server; the stored-stats pages need the larger one.
  maxInFrame?: number;
  defaultMaxPlayers?: number;
  // A member id over 128 characters is dropped, or cut to 128 when this is set.
  cutLongMember?: boolean;
  byeText?(reason: unknown): string;
  // What counts against the outgoing frame cap.
  capMeasure?: Measure;
}

const RESUME_WINDOW_MS = 28000;
// A resumed socket that says nothing this long is closed, so the retry path runs.
const RESUME_ANSWER_MS = 10000;
// A loaded page can miss the relay's hello window; the ticket outlives it, so the first socket may be redone.
const FIRST_TRIES = 3;
const FIRST_WINDOW_MS = 100000;
const FIRST_RETRY_MS = 1000;
const MEMBER_MAX = 128;
// Past this an answer is not coming, and a request left waiting would take the next one's.
const ASKED_MS = 10000;
const DEFAULT_MAX_IN_FRAME = 256 * 1024;
const DEFAULT_MAX_PLAYERS = 12;

function str(v: unknown, max = 64): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= max ? v : null;
}

function memberOf(v: unknown, cut: boolean): string | undefined {
  if (typeof v !== 'string' || v.length === 0) return undefined;
  if (v.length <= MEMBER_MAX) return v;
  return cut ? v.slice(0, MEMBER_MAX) : undefined;
}

export function parsePeer(v: unknown, cfg: Pick<NetConfig, 'clipName' | 'cutLongMember'>): PeerInfo | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id);
  if (!id) return null;
  const member = memberOf(o.member, cfg.cutLongMember === true);
  return { id, name: typeof o.name === 'string' ? cfg.clipName(o.name, 80) : 'Player', ...(member ? { member } : {}) };
}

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
  private tokens: number;
  private lastRefill = 0;
  private pingN = 0;
  private readonly pings = new Map<number, number>();
  // What `load` and `save` still wait for; the server answers them in the order they were sent.
  private asked: Array<{ load: boolean; at: number; done?: (answer: unknown) => void }> = [];
  private dropAt = 0;
  private closedForGood = false;
  private welcomed = false;
  private tries = 1;
  private startedAt = 0;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private answerTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly maxIn: number;
  private readonly capMeasure: Measure;

  constructor(
    private readonly url: string,
    private ticket: string,
    private readonly h: NetHandlers,
    private readonly make: WsFactory,
    private readonly clock: () => number,
    private readonly cfg: NetConfig,
  ) {
    this.tokens = cfg.sendBudgetPerSec;
    this.maxIn = cfg.maxInFrame ?? DEFAULT_MAX_IN_FRAME;
    this.capMeasure = cfg.capMeasure ?? utf8Length;
  }

  connect(): void {
    this.startedAt = this.clock();
    this.open(false);
    this.pingTimer = setInterval(() => this.sendPing(), 2000);
  }

  close(): void {
    this.closedForGood = true;
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.clearAnswer();
    this.ws?.close();
  }

  private clearAnswer(): void {
    if (this.answerTimer) clearTimeout(this.answerTimer);
    this.answerTimer = null;
  }

  // Cuts the socket without ending the session, as a dropped connection would.
  kick(): void {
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
    this.clearAnswer();
    const giveTime = (): void => {
      this.clearAnswer();
      this.answerTimer = setTimeout(() => {
        ws.onclose = null;
        ws.close();
        this.onClose(ws);
      }, RESUME_ANSWER_MS);
    };
    if (resuming) giveTime();
    ws.onopen = () => {
      // The relay spends the resume token on reading it, so closing too early would end the game.
      if (resuming) giveTime();
      const hello = resuming ? { t: 'hello', v: 1, resume: this.resume } : { t: 'hello', v: 1, ticket: this.ticket };
      ws.send(JSON.stringify(hello));
    };
    ws.onmessage = (e) => this.onData(e.data);
    ws.onclose = () => this.onClose(ws);
    ws.onerror = () => undefined;
  }

  private onClose(ws: WsLike): void {
    if (ws !== this.ws) return;
    this.clearAnswer();
    this.h.onDown?.();
    for (const a of this.asked.splice(0)) a.done?.(a.load ? { ok: false } : false);
    if (this.closedForGood) return;
    if (this.status === 'closed') return;
    if (!this.resume) {
      if (!this.welcomed && this.retryFirst()) return;
      this.fail(UNREACHABLE);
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

  private retryFirst(): boolean {
    if (this.tries >= FIRST_TRIES || this.clock() - this.startedAt > FIRST_WINDOW_MS) return false;
    this.tries++;
    this.retryTimer = setTimeout(() => this.open(false), FIRST_RETRY_MS);
    return true;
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
    if (typeof data !== 'string' || data.length > this.maxIn) return;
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
    if (o.t === 'msg' && data.length > this.cfg.maxFrame * 2) return;
    this.h.onFrame?.(o);
    switch (o.t) {
      case 'welcome': this.clearAnswer(); this.onWelcome(o); break;
      case 'join': {
        const p = parsePeer(o.peer, this.cfg);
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
      case 'saved': this.onSavedFrame(o.d); break;
      case 'stored': this.onStoredFrame(o.ok === true); break;
      case 'bye': {
        this.clearAnswer();
        if (!this.welcomed && o.reason === 'too_slow') {
          this.ws?.close();
          break;
        }
        if (!this.welcomed && this.tries > 1 && o.reason === 'bad_ticket') {
          this.fail(UNREACHABLE);
          this.ws?.close();
          break;
        }
        this.closedForGood = true;
        this.set('closed', (this.cfg.byeText ?? rawBye)(o.reason));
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
      const peer = parsePeer(p, this.cfg);
      if (peer) peers.push(peer);
    }
    this.welcomed = true;
    const resume = str(o.resume, 256);
    if (resume) this.resume = resume;
    const fallback = this.cfg.defaultMaxPlayers ?? DEFAULT_MAX_PLAYERS;
    const max = typeof o.max_players === 'number' && o.max_players >= 1 && o.max_players <= 64 ? Math.floor(o.max_players) : fallback;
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
    if (this.capMeasure(frame) > this.cfg.maxFrame - 64) {
      this.dropped++;
      return false;
    }
    const budget = this.cfg.sendBudgetPerSec;
    const now = this.clock();
    this.tokens = Math.min(budget * 1.2, this.tokens + ((now - this.lastRefill) / 1000) * budget);
    this.lastRefill = now;
    if (this.tokens < 1) {
      this.dropped++;
      return false;
    }
    this.tokens -= 1;
    this.ws.send(frame);
    this.msgsOut++;
    this.bytesOut += frame.length;
    if (frame.length > this.maxFrameOut) this.maxFrameOut = frame.length;
    return true;
  }

  // Asks for what this player saved last time; a server without storage never answers.
  load(done?: (answer: { ok: boolean; value?: unknown }) => void): boolean {
    return this.ask('{"t":"load"}', true, done as (answer: unknown) => void);
  }

  save(d: unknown, done?: (ok: boolean) => void): boolean {
    return this.ask(JSON.stringify({ t: 'save', d }), false, done as (answer: unknown) => void);
  }

  private ask(frame: string, load: boolean, done?: (answer: unknown) => void): boolean {
    const entry = { load, at: this.clock(), done };
    // Listed before sending, so an answer can never come before what it answers.
    this.asked = [...this.waiting(), entry];
    if (this.raw(frame)) return true;
    this.asked = this.asked.filter((a) => a !== entry);
    done?.(load ? { ok: false } : false);
    return false;
  }

  private waiting(): Net['asked'] {
    return this.asked.filter((a) => this.clock() - a.at <= ASKED_MS);
  }

  private onSavedFrame(d: unknown): void {
    this.asked = this.waiting();
    const at = this.asked.findIndex((a) => a.load);
    if (at >= 0) this.asked.splice(at, 1)[0].done?.({ ok: true, value: d ?? null });
    this.h.onSaved?.(d);
  }

  // A `stored` also answers a load the server could not read.
  private onStoredFrame(ok: boolean): void {
    this.asked = this.waiting();
    const a = this.asked.shift();
    a?.done?.(a.load ? { ok: false } : ok);
    this.h.onStored?.(ok);
  }

  // One frame of the store helper's; throws when it could not go, which the helper turns into an error.
  store(frame: unknown): void {
    if (!this.raw(JSON.stringify(frame))) throw new Error('not sent');
  }

  send(to: string, dJson: string): boolean {
    return this.raw(`{"t":"send","to":${JSON.stringify(to)},"d":${dJson}}`);
  }
}
