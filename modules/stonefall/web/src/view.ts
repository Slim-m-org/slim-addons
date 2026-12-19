import * as C from './consts.ts';
import type { Engine } from './engine.ts';
import { Grid, decodeGrid } from './grid.ts';
import { computeLayout } from './layout.ts';
import type { Layout } from './layout.ts';
import type { MainModel, MiniModel } from './render.ts';
import type { Session } from './session.ts';
import { heightOf } from './session.ts';
import { formatMs } from './ui-views.ts';
import type { BoardMsg, Member, StateMsg } from './wire.ts';
import { PH_COUNTDOWN, PH_PLAYING } from './wire.ts';

const fmt = (n: number): string => n.toLocaleString('en-US');

export function clock(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Where you stand in a race, by rows cleared.
export function racePlace(mine: number, st: StateMsg | null): string {
  const seated = (st?.members ?? []).filter((m) => !m.late);
  const ahead = seated.filter((m) => m.lines > mine).length;
  return `${ahead + 1}/${Math.max(1, seated.length)}`;
}

function statsOf(e: Engine, st: StateMsg | null, shared: { score: number; lines: number } | null): Array<[string, string]> {
  const mode = st?.mode ?? C.MODE_VERSUS;
  if (mode === C.MODE_COOP && shared) return [['Team score', fmt(shared.score)], ['Team rows', String(shared.lines)], ['Level', String(e.level + 1)]];
  const out: Array<[string, string]> = [['Score', fmt(e.score)]];
  if (mode === C.MODE_RACE) out.push(['To go', String(Math.max(0, C.RACE_LINES - e.lines))], ['Rank', racePlace(e.lines, st)]);
  else out.push(['Rows', String(e.lines)]);
  if (mode === C.MODE_TIMED) out.push(['Time', clock(C.TIMED_SECONDS - e.time)]);
  else if (mode === C.MODE_RACE) out.push(['Time', formatMs(e.time * 1000).slice(0, -3)]);
  else out.push(['Level', String(e.level + 1)]);
  if (e.combo >= 1) out.push(['Combo', `x${e.combo + 1}`]);
  return out;
}

// The gravel on its way: how much, from whom, and whether the next stone to lock without a clear will bring it.
export function incomingOf(e: Engine, st: StateMsg | null): { n: number; from: string; when: string } | null {
  const n = e.pending();
  const first = e.incoming[0];
  if (n <= 0 || !first) return null;
  const from = st?.members.find((m) => m.id === first.from)?.name ?? (first.from === '' ? 'Sudden death' : 'Someone');
  return { n, from, when: first.age >= C.RUBBLE_DELAY ? 'next stone' : 'soon' };
}

// The large board from the player's own engine.
export function mainOf(s: Session, me: Member | undefined): MainModel | null {
  const local = s.local;
  const st = s.state();
  if (!local || !me) return null;
  const e = local.engine;
  const shared = local.shared ? (s.coop ?? st?.team ?? null) : null;
  const others: MainModel['others'] = [];
  const lanes: MainModel['lanes'] = [];
  if (local.shared) {
    for (const m of st?.members.filter((x) => !x.late) ?? []) lanes.push({ slot: m.slot, name: m.name, mine: m.id === s.you });
    for (const [id, b] of s.boards) {
      const m = st?.members.find((x) => x.id === id);
      if (id !== s.you && b.p && b.alive && m) others.push({ piece: b.p, slot: m.slot, name: m.name });
    }
  }
  return {
    grid: e.grid, cols: e.grid.w, piece: e.cur && e.alive ? e.cur : null, fall: e.fallFrac, ghostY: e.ghostY(), hold: e.holdKind, holdUsed: e.holdUsed,
    next: e.preview(), pending: e.pending(), danger: e.danger, alive: e.alive, stats: statsOf(e, st, shared), place: me.place, incoming: incomingOf(e, st), name: me.name, slot: me.slot, others, lanes, tag: '',
  };
}

// The private practice run of someone who is out: no rivals, no gravel, plain score and rows.
export function practiceOf(s: Session, me: Member | undefined): MainModel | null {
  const run = s.practice;
  if (!run || !me) return null;
  const e = run.engine;
  const over = run.finished ? 'Run complete' : 'Run over';
  return {
    grid: e.grid, cols: e.grid.w, piece: e.cur && e.alive && !run.finished ? e.cur : null, fall: e.fallFrac, ghostY: e.ghostY(), hold: e.holdKind, holdUsed: e.holdUsed,
    next: e.preview(), pending: 0, danger: e.danger, alive: e.alive && !run.finished, stats: statsOf(e, null, null), place: 0, incoming: null, name: me.name, slot: me.slot, others: [], lanes: [], tag: '', over,
  };
}

// A followed board built from what its player last sent.
export function watchedOf(b: BoardMsg, m: Member, cache: { grid: Grid }): MainModel {
  cache.grid.cells.fill(0);
  decodeGrid(cache.grid, b.g);
  return {
    grid: cache.grid, cols: C.COLS, piece: b.p && b.alive ? { ...b.p } : null, fall: 0, ghostY: b.p ? b.p.y : 0, hold: b.h, holdUsed: false, next: [], pending: b.pn, danger: heightOf(b) >= C.VISIBLE - C.DANGER_ROWS,
    alive: b.alive, stats: [['Score', fmt(b.s)], ['Rows', String(b.l)]], place: m.place, incoming: null, name: m.name, slot: m.slot, others: [], lanes: [], tag: m.name,
  };
}

export function minisOf(s: Session, st: StateMsg, skip: string, aimed: string): MiniModel[] {
  return st.members.filter((m) => !m.late && m.id !== skip).map((m) => {
    const b = s.boards.get(m.id) ?? null;
    return { id: m.id, name: m.name, slot: m.slot, msg: b, alive: m.alive, place: m.place, away: m.away, bot: m.bot, aimed: m.id === aimed, aimsAtMe: !!b && b.tg === s.you && m.alive, wins: m.wins, score: m.score, tail: st.mode === C.MODE_RACE ? String(Math.max(0, C.RACE_LINES - Math.max(m.lines, b?.l ?? 0))) : '' };
  });
}

const READABLE_CELL = 8;

// How many rivals a touch screen shows: as many as stay readable, never fewer than two.
export function shownCount(w: number, h: number, n: number, cols: number, touch: boolean, pad = touch): number {
  if (!touch || n <= 2) return n;
  for (let k = n; k > 2; k--) {
    const l = computeLayout({ w, h, opponents: k, cols, touch: pad });
    if (l.minis.length === k && l.minis[0].cell >= READABLE_CELL) return k;
  }
  return 2;
}

// The rivals worth a board when not all fit: the one you aim at, those aiming at you, the leader, then the highest scores; dead ones last.
export function pickRivals(all: MiniModel[], k: number): MiniModel[] {
  if (all.length <= k) return all;
  const alive = all.filter((m) => m.alive);
  const leader = alive.reduce<MiniModel | null>((best, m) => (best === null || m.score > best.score ? m : best), null);
  const rank = (m: MiniModel): number => {
    if (m.aimed) return 0;
    if (m.aimsAtMe) return 1;
    if (m === leader) return 2;
    return m.alive ? 3 : 4;
  };
  const order = [...all].sort((a, b) => rank(a) - rank(b) || b.score - a.score);
  const keep = new Set(order.slice(0, k));
  return all.filter((m) => keep.has(m));
}

export function layoutFor(w: number, h: number, minis: number, cols: number, touch: boolean): Layout {
  return computeLayout({ w, h, opponents: minis, cols, touch });
}

export function shifted(l: Layout, dx: number, dy: number): Layout {
  const mv = <T extends { x: number; y: number }>(r: T): T => ({ ...r, x: r.x + dx, y: r.y + dy });
  return { ...l, board: mv(l.board), hold: mv(l.hold), next: mv(l.next), meter: mv(l.meter), stats: mv(l.stats), minis: l.minis.map(mv), padRect: mv(l.padRect) };
}

// Seconds left in the countdown, counted from when this page first saw it, since the host's clock only arrives once a second.
export class PhaseClock {
  private key = '';
  private at = 0;

  left(st: StateMsg | null, now: number): number {
    if (!st || st.ph !== PH_COUNTDOWN) {
      this.key = '';
      return 0;
    }
    const key = `${st.rd}`;
    if (key !== this.key) {
      this.key = key;
      this.at = now - st.pt * 1000;
    }
    return Math.max(0, C.COUNTDOWN - (now - this.at) / 1000);
  }

  static playing(st: StateMsg | null): boolean { return st?.ph === PH_PLAYING; }
}
