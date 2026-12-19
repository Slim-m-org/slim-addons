import type { EntRec, RosterMsg } from './wire.ts';

// How long somebody who has just become host waits for the others' word on the game before going on with what it has.
export const CLAIM_MS = 700;

export interface Offer { roster: RosterMsg; recs: EntRec[] }

// A later epoch is a later host; within one epoch the later tick is the later state.
export function newer(a: RosterMsg, b: RosterMsg | undefined): boolean {
  if (!b) return true;
  const ea = a.ep ?? 0;
  const eb = b.ep ?? 0;
  return ea > eb || (ea === eb && a.k > b.k);
}

export function recToWire(r: EntRec): number[] {
  return [r.slot, r.x, r.y, r.z, r.yaw, r.pitch, r.flags, r.hp, r.w, r.kills, r.deaths, r.rc, r.ph];
}

// The one place that decides who has the newest game when a page becomes host.
export class Succession {
  best: Offer | null;
  fromSelf: boolean;
  private readonly waiting: Set<string>;
  private readonly recs = new Map<string, EntRec[]>();

  private readonly offers: Array<{ from: string; offer: Offer }> = [];

  constructor(readonly nonce: number, peers: Iterable<string>, private readonly own: Offer | null, readonly startedAt: number, private readonly previous = '') {
    this.best = own;
    this.fromSelf = true;
    this.waiting = new Set(peers);
  }

  expects(from: string): boolean {
    return this.waiting.has(from);
  }

  holdRecs(from: string, recs: EntRec[]): void {
    if (this.waiting.has(from)) this.recs.set(from, recs);
  }

  // A peer's last word; none means it has no game to offer.
  answer(from: string, roster: RosterMsg | undefined): void {
    if (!this.waiting.delete(from)) return;
    if (roster) this.offers.push({ from, offer: { roster, recs: this.recs.get(from) ?? [] } });
  }

  // Picks the newest game. One page's word cannot jump the epoch far: nobody counts that is more than one above this page's own, or above the lowest offered when it has none.
  resolve(): void {
    const epochOf = (o: Offer): number => o.roster.ep ?? 0;
    const floor = this.own ? epochOf(this.own) : Math.min(...this.offers.map((x) => epochOf(x.offer)), 0xffffff);
    this.best = this.own;
    this.fromSelf = true;
    let from = '';
    for (const x of this.offers) {
      if (epochOf(x.offer) > floor + 1) continue;
      if (this.best && !this.beats(x, from)) continue;
      this.best = x.offer;
      this.fromSelf = false;
      from = x.from;
    }
  }

  // Within one epoch the previous host's word stands over the others; otherwise the later tick wins.
  private beats(x: { from: string; offer: Offer }, holder: string): boolean {
    const best = this.best;
    if (!best) return true;
    const ea = x.offer.roster.ep ?? 0;
    const eb = best.roster.ep ?? 0;
    if (ea !== eb) return ea > eb;
    if (this.previous !== '' && (x.from === this.previous) !== (holder === this.previous)) return x.from === this.previous;
    return newer(x.offer.roster, best.roster);
  }

  dropMissing(here: Set<string>): void {
    for (const id of [...this.waiting]) if (!here.has(id)) this.waiting.delete(id);
  }

  leave(peer: string): void {
    this.waiting.delete(peer);
  }

  done(now: number): boolean {
    return this.waiting.size === 0 || now - this.startedAt >= CLAIM_MS;
  }

  epoch(): number {
    return Math.min((this.best?.roster.ep ?? 0) + 1, 0xffffff);
  }
}

// A token bucket for one sender: bursts are allowed, a flood is dropped rather than queued.
export class Limiter {
  private readonly buckets = new Map<string, { tokens: number; at: number }>();

  constructor(private readonly burst: number, private readonly perSecond: number) {}

  take(key: string, nowMs: number): boolean {
    const b = this.buckets.get(key) ?? { tokens: this.burst, at: nowMs };
    b.tokens = Math.min(this.burst, b.tokens + Math.max(0, nowMs - b.at) * this.perSecond / 1000);
    b.at = nowMs;
    this.buckets.set(key, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  forget(key: string): void {
    this.buckets.delete(key);
  }
}
