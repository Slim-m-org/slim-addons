import type { Host, HostEnt } from './host.ts';
import { MAX_HUMANS, MAX_SLOTS } from './consts.ts';
import { DUEL_MAP_IDS, MAP_COUNT } from './maps.ts';
import { MODES, MODE_BOMB, acceptsMap } from './modes.ts';

// What the room plays next, as one choice: the parts only make sense together.
export interface Plan { mode: number; map: number; bots: number; level: number }

export interface BallotMsg { id: number; by: number; plan: Plan; left: number; yes: number[]; no: number[] }

export const BALLOT_MS = 25000;
// Somebody whose idea was turned down waits this long before the next one.
export const RETRY_MS = 20000;

export const samePlan = (a: Plan, b: Plan): boolean => a.mode === b.mode && a.map === b.map && a.bots === b.bots && a.level === b.level;

// Whether the host can run this map under this mode.
export function playable(p: Plan): boolean {
  const rules = MODES[p.mode];
  if (!rules || p.map < 0 || p.map >= MAP_COUNT) return false;
  if (rules.map !== undefined) return acceptsMap(rules, p.map);
  return !MODES.some((m) => m.map !== undefined && acceptsMap(m, p.map)) && !(rules.noDuel && DUEL_MAP_IDS.includes(p.map));
}

// One vote at a time on what to play next. Silence never blocks: only a spoken no counts against it.
export class Ballots {
  open: { id: number; by: number; plan: Plan; until: number; yes: Set<number>; no: Set<number> } | null = null;
  private readonly retryAt = new Map<string, number>();
  // Each host numbers its votes from a place of its own, so a late answer to an old host's vote matches nothing.
  private nextId = 0;
  private seeded = false;

  constructor(private readonly host: Host) {}

  suggest(ent: HostEnt, plan: Plan): void {
    const h = this.host;
    if (this.open || !playable(plan) || (plan.mode === MODE_BOMB && h.bombWaits()) || samePlan(plan, h.plan()) || h.t < (this.retryAt.get(ent.peer) ?? 0)) return;
    if (!this.seeded) this.seed();
    this.open = { id: this.nextId++ & 0xffff, by: ent.slot, plan, until: h.t + BALLOT_MS, yes: new Set([ent.slot]), no: new Set() };
    this.settle();
  }

  private seed(): void {
    this.seeded = true;
    this.nextId = ((this.host.epoch * 977) % 0xfff0) + 1;
  }

  vote(ent: HostEnt, id: number, yes: boolean): void {
    const b = this.open;
    if (!b || b.id !== id) return;
    b.yes.delete(ent.slot);
    b.no.delete(ent.slot);
    (yes ? b.yes : b.no).add(ent.slot);
    this.settle();
  }

  step(): void {
    if (this.open && this.host.t >= this.open.until) this.settle();
  }

  // Counts only who is still here, and ends the vote once nothing more can change it.
  settle(): void {
    const b = this.open;
    if (!b) return;
    this.host.rosterDirty = true;
    const here = new Set(this.host.humans().filter((e) => !e.away).map((e) => e.slot));
    for (const side of [b.yes, b.no]) for (const slot of side) if (!here.has(slot)) side.delete(slot);
    const late = this.host.t >= b.until;
    if (b.yes.size * 2 > here.size || (late && b.yes.size > b.no.size)) {
      this.open = null;
      this.host.applyPlan(b.plan);
    } else if (b.no.size * 2 >= here.size || late) {
      this.open = null;
      const by = this.host.ents.get(b.by);
      if (by?.kind === 0) this.retryAt.set(by.peer, this.host.t + RETRY_MS);
    }
  }

  save(): number[][] | undefined {
    const b = this.open;
    if (!b) return undefined;
    return [[b.id, b.by, b.plan.mode, b.plan.map, b.plan.bots, b.plan.level, Math.max(0, Math.round(b.until - this.host.t))], [...b.yes], [...b.no]];
  }

  // Who must wait before suggesting again, as seats and the time left.
  saveRetry(): number[][] | undefined {
    const out: number[][] = [];
    for (const [peer, at] of this.retryAt) {
      const ent = this.host.byPeer(peer);
      if (ent && at > this.host.t) out.push([ent.slot, Math.min(RETRY_MS, Math.round(at - this.host.t))]);
    }
    return out.length > 0 ? out : undefined;
  }

  restoreRetry(list: number[][]): void {
    for (const [slot, left] of list) {
      const ent = this.host.ents.get(slot);
      if (ent?.kind === 0) this.retryAt.set(ent.peer, this.host.t + left);
    }
  }

  // A new host carries the vote on from the last roster.
  restore(m: BallotMsg): void {
    this.open = { id: m.id, by: m.by, plan: m.plan, until: this.host.t + m.left, yes: new Set(m.yes), no: new Set(m.no) };
    this.seeded = true;
    this.nextId = m.id + 1;
  }
}

type Int = (v: unknown, lo: number, hi: number) => number;

export function readPlan(v: unknown, int: Int, maxMode: number, maxMap: number): Plan {
  if (!Array.isArray(v) || v.length !== 4) throw new Error('plan');
  return { mode: int(v[0], 0, maxMode), map: int(v[1], 0, maxMap), bots: int(v[2], 0, 2), level: int(v[3], 0, 2) };
}

export function readBallot(v: unknown, int: Int, maxMode: number, maxMap: number): BallotMsg {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Array.isArray) || v[0].length !== 7) throw new Error('ballot');
  const [h, yes, no] = v as unknown[][];
  if (yes.length > MAX_HUMANS || no.length > MAX_HUMANS) throw new Error('votes');
  const slots = (l: unknown[]): number[] => l.map((x) => int(x, 0, MAX_SLOTS - 1));
  return { id: int(h[0], 0, 0xffff), by: int(h[1], 0, MAX_SLOTS - 1), plan: readPlan(h.slice(2, 6), int, maxMode, maxMap), left: int(h[6], 0, BALLOT_MS), yes: slots(yes), no: slots(no) };
}
