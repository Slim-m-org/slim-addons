import { LAP_CHOICES, MAX_FRAME, MAX_RACERS } from './consts.ts';
import { encodeMeta, encodeState, parseMeta, parseState, type MetaMsg, type StateMsg } from './wire.ts';

const WAIT_MS = 900;
const ENVELOPE_BYTES = 64;
const REPLIES_PER_PAGE = 2;
const SEQ_AHEAD = 1000;
const SEQ_CAP = 1e6;

export interface GatherHost {
  send(to: string, json: string): boolean;
  clock(): number;
  // How many other pages are in the room right now.
  others(): number;
}

// What the asking page already holds: it votes with it, and the room's copy has to be plausible next to it.
export interface OwnCopy {
  meta: MetaMsg;
  clock: number;
}

interface Copy {
  meta: MetaMsg | null;
  state: StateMsg | null;
  replies: number;
}

type Held = [string, Copy & { meta: MetaMsg }];

function fits(json: string): boolean {
  return new TextEncoder().encode(json).length <= MAX_FRAME - ENVELOPE_BYTES;
}

// A copy the new host could rebroadcast: a real grid, no repeated slot, a lap count the lobby offers.
export function sane(m: MetaMsg): boolean {
  if (m.racers.length > MAX_RACERS || !LAP_CHOICES.includes(m.laps)) return false;
  if (new Set(m.racers.map((r) => r.slot)).size !== m.racers.length) return false;
  if (m.racers.some((r) => r.slot >= MAX_RACERS)) return false;
  return fits(encodeMeta(m));
}

function agreeKey(m: MetaMsg): string {
  return `${m.phase}|${m.track}|${m.laps}|${m.racers.map((r) => r.id).join(',')}`;
}

function slotsOf(m: MetaMsg): string {
  return m.racers.map((r) => r.slot).sort((a, b) => a - b).join(',');
}

// A page handed the host role asks the others for their game and takes one page's whole copy, never a mix.
export class StateGather {
  private until = 0;
  private readonly copies = new Map<string, Copy>();
  private chosen: { meta: MetaMsg; state: StateMsg | null } | null = null;

  constructor(private readonly host: GatherHost, private readonly preferred = '', private readonly own: OwnCopy | null = null) {}

  get meta(): MetaMsg | null { return this.pick()?.meta ?? null; }

  get state(): StateMsg | null { return this.pick()?.state ?? null; }

  start(): void {
    this.until = this.host.clock() + WAIT_MS;
    this.host.send('all', '{"t":"?"}');
  }

  offer(from: string, o: Record<string, unknown>): void {
    const d = typeof o.d === 'object' && o.d !== null ? (o.d as Record<string, unknown>) : null;
    if (!d) return;
    const copy = this.copies.get(from) ?? { meta: null, state: null, replies: 0 };
    if (copy.replies >= REPLIES_PER_PAGE) return;
    copy.replies++;
    this.copies.set(from, copy);
    if (o.k === 'M') {
      const m = parseMeta(d);
      if (m && sane(m) && this.plausible(m)) copy.meta = m;
    } else if (o.k === 'S') {
      const s = parseState(d);
      if (s && fits(encodeState(s))) copy.state = s;
    }
    this.chosen = null;
  }

  // Next to a game the page already holds, a copy cannot be far ahead or seat other karts in the same phase.
  private plausible(m: MetaMsg): boolean {
    const own = this.own?.meta;
    if (!own) return true;
    if (m.seq > own.seq + SEQ_AHEAD) return false;
    return m.phase !== own.phase || slotsOf(m) === slotsOf(own);
  }

  // True once every page has answered or the wait is over.
  done(): boolean {
    let replies = 0;
    for (const c of this.copies.values()) replies += c.replies;
    return replies >= this.host.others() * REPLIES_PER_PAGE || this.host.clock() >= this.until;
  }

  // The previous host's copy, else the one most pages (and this page) agree on, else the one furthest along.
  private pick(): { meta: MetaMsg; state: StateMsg | null } | null {
    if (this.chosen) return this.chosen;
    const all = [...this.copies.entries()].filter((e): e is Held => e[1].meta !== null);
    if (all.length === 0) return null;
    const votes = new Map<string, number>();
    if (this.own) votes.set(agreeKey(this.own.meta), 1);
    for (const [, c] of all) votes.set(agreeKey(c.meta), (votes.get(agreeKey(c.meta)) ?? 0) + 1);
    const best = all.find(([id]) => id === this.preferred) ?? all.reduce((a, b) => (this.ahead(b, a, votes) ? b : a), all[0]);
    this.chosen = { meta: best[1].meta, state: this.matching(best, all) };
    return this.chosen;
  }

  private ahead(a: Held, b: Held, votes: Map<string, number>): boolean {
    const va = votes.get(agreeKey(a[1].meta)) ?? 0;
    const vb = votes.get(agreeKey(b[1].meta)) ?? 0;
    if (va !== vb) return va > vb;
    const sa = Math.min(a[1].meta.seq, SEQ_CAP);
    const sb = Math.min(b[1].meta.seq, SEQ_CAP);
    if (sa !== sb) return sa > sb;
    return (a[1].state?.clock ?? a[1].meta.clock) > (b[1].state?.clock ?? b[1].meta.clock);
  }

  // Its own state when it fits the meta's phase, else another page's that does, else none: karts then start from the grid.
  private matching(best: Held, all: Held[]): StateMsg | null {
    const phase = best[1].meta.phase;
    if (best[1].state?.phase === phase) return best[1].state;
    const others = all.map(([, c]) => c.state).filter((s): s is StateMsg => s !== null && s.phase === phase);
    return others.reduce<StateMsg | null>((a, s) => (!a || s.clock > a.clock ? s : a), null);
  }

  // The frames a page holding a game answers the host's request with.
  static answer(meta: MetaMsg | null, state: StateMsg | null): string[] {
    const out: string[] = [];
    if (meta) out.push(`{"t":"R","k":"M","d":${encodeMeta(meta)}}`);
    if (state) out.push(`{"t":"R","k":"S","d":${encodeState(state)}}`);
    return out;
  }
}
