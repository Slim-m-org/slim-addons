import { AWAY_MS, BOT_THINK_MS, HOLD_MS, MAX_SEATS, MIN_SEATS, NUDGE_GAP_MS, SLOW_MS } from './consts.ts';
import { levelAct, type Level } from './rules/hardbot.ts';
import { apply, canUndo, newGame, replay, waitingOn, type Act, type Config } from './rules/game.ts';
import type { Entry } from './rules/codec.ts';
import type { Game, Note } from './rules/state.ts';
import { cleanName } from './util.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import { snapshot, type PubView } from './view.ts';
import type { Lobby } from './wire.ts';

export interface Settings { autopilot: boolean; level: Level; swap: boolean }

export interface LobbySeat { name: string; bot: boolean; pid: string; uid: string }

const BOT_NAMES = ['Wren', 'Finch', 'Tern', 'Rook', 'Pipit', 'Lark', 'Sedge'];

// The authoritative table on the host's page: the lobby, the game, its move log, bots and absent players.
export class Table {
  tid: string;
  rounds = 4;
  // Off unless the host turns it on: a seat is its owner's, and nobody likes to come back to a turn a bot took.
  autopilot = false;
  level: Level = 'normal';
  swap = true;
  private readonly proxy = new Set<number>();
  // Away seats somebody at the table let a bot play, until their owner is back.
  private readonly covered = new Set<number>();
  private readonly nudged = new Map<string, number>();
  seats: LobbySeat[] = [];
  g: Game | null = null;
  cfg: Config | null = null;
  log: Entry[] = [];
  notes: Note[] = [];
  changedAt = 0;
  resumable = false;
  // Which game of this group's it is; a later one wins when the host changes.
  gen = 0;
  // The table this one was picked up from, so a save of the old one can be marked as moved.
  from = '';
  private awaySince: number[] = [];
  private readonly hiddenSince = new Map<string, number>();
  private readonly rnd: () => number;

  constructor(private readonly clock: () => number, rnd: () => number, tid: string) {
    this.rnd = rnd;
    this.tid = tid;
  }

  get started(): boolean {
    return this.g !== null;
  }

  seatOf(pid: string): number {
    return this.seats.findIndex((s) => s.pid === pid && !s.bot);
  }

  // A page that has been hidden for a while counts as away, measured here by the host from when it said so.
  setHidden(pid: string, on: boolean): void {
    if (!on) this.hiddenSince.delete(pid);
    else if (!this.hiddenSince.has(pid)) this.hiddenSince.set(pid, this.clock());
  }

  private hiddenLong(pid: string): boolean {
    const at = this.hiddenSince.get(pid);
    return pid !== '' && at !== undefined && this.clock() - at > AWAY_MS;
  }

  away(): boolean[] {
    return this.seats.map((s) => !s.bot && (s.pid === '' || this.hiddenLong(s.pid)));
  }

  lobby(): Lobby {
    return { tid: this.tid, gen: this.gen, rounds: this.rounds, autopilot: this.autopilot, level: this.level, swap: this.swap, seats: this.seats.map((s) => ({ ...s })), started: this.started, resumable: this.resumable };
  }

  settings(): Settings {
    return { autopilot: this.autopilot, level: this.level, swap: this.swap };
  }

  // Seats someone could sit down in right now: an away one once its owner has had time to come back, or a bot's between turns.
  open(): boolean[] {
    const now = this.clock();
    const g = this.g;
    return this.seats.map((s, i) => {
      if (s.bot) return this.swap && g?.pend?.kind === 'act';
      return s.pid === '' && now - (this.awaySince[i] ?? now) >= HOLD_MS;
    });
  }

  view(): PubView | null {
    return this.g ? snapshot(this.g, this.tid, this.away(), this.swap, this.open()) : null;
  }

  // A person is known by the relay's member id; a name only counts when no id is given and it is unambiguous.
  join(pid: string, rawName: string, member = ''): void {
    const name = cleanName(rawName);
    const uid = cut(member, 24);
    if (this.seatOf(pid) >= 0) return;
    if (this.g) {
      this.reclaim(pid, name, uid);
      return;
    }
    if (this.seats.length >= MAX_SEATS) this.dropBot();
    if (this.seats.length < MAX_SEATS) this.seats.push({ name: this.uniqueName(name), bot: false, pid, uid });
  }

  private reclaim(pid: string, name: string, uid: string): void {
    const away = (s: LobbySeat): boolean => !s.bot && s.pid === '';
    let back = -1;
    if (uid) back = this.seats.findIndex((s) => away(s) && s.uid === uid);
    if (back < 0) back = this.byName(name, uid);
    if (back >= 0) {
      this.seats[back].pid = pid;
      if (uid) this.seats[back].uid = uid;
    }
    this.touch();
  }

  // A name only gets a seat back when exactly one away seat has it, it has no id of its own and nobody present shares it.
  private byName(name: string, uid: string): number {
    const same = this.seats.filter((s) => !s.bot && (s.name === name || /^\d+$/.test(s.name.slice(name.length + 1)) && s.name.startsWith(`${name} `)));
    if (same.some((s) => s.pid !== '')) return -1;
    const open = same.filter((s) => s.uid === '' || uid === '');
    return open.length === 1 && same.length === 1 ? this.seats.indexOf(open[0]) : -1;
  }

  // A person joining a lobby of bots takes the place of one of them.
  private dropBot(): void {
    const i = this.seats.map((s) => s.bot).lastIndexOf(true);
    if (i >= 0) this.seats.splice(i, 1);
  }

  private uniqueName(name: string, except = -1): string {
    let n = name;
    for (let k = 2; this.seats.some((s, i) => i !== except && s.name === n); k++) n = cut(`${cut(name, 16)} ${k}`, 20);
    return n;
  }

  leave(pid: string): void {
    this.hiddenSince.delete(pid);
    const i = this.seats.findIndex((s) => s.pid === pid && !s.bot);
    if (i < 0) return;
    if (!this.g) {
      this.seats.splice(i, 1);
      return;
    }
    this.seats[i].pid = '';
    this.awaySince[i] = this.clock();
    this.touch();
  }

  nameOf(pid: string): string {
    return this.seats[this.seatOf(pid)]?.name ?? '';
  }

  // Sitting down is a log entry, so replay, undo and a new host all see the same seat.
  claim(pid: string, i: number, name = '', member = ''): void {
    const s = this.seats[i];
    const g = this.g;
    const uid = cut(member, 24);
    if (!g || !s || s.pid !== '' || this.seatOf(pid) >= 0) return;
    const owner = uid !== '' && s.uid === uid;
    if (!owner && !this.open()[i]) return;
    const a = { t: 'x' as const, n: this.uniqueName(cleanName(name || s.name), i), u: uid };
    if (apply(g, a, i) !== null) return;
    this.log.push({ a, by: i });
    s.bot = false;
    s.name = a.n;
    s.uid = uid;
    s.pid = pid;
    this.proxy.delete(i);
    this.touch();
  }

  // Asks who the table may nudge now and how long until it may again; a person is nudged at most once per gap.
  nudgeBy(pid: string, meant?: number): { sent: string[]; wait: number } {
    const g = this.g;
    if (!g || this.seatOf(pid) < 0) return { sent: [], wait: 0 };
    const now = this.clock();
    const sent: string[] = [];
    let wait = 0;
    for (const i of waitingOn(g)) {
      const s = this.seats[i];
      if (meant !== undefined && i !== meant) continue;
      if (s.bot || s.pid === '' || s.pid === pid) continue;
      const left = NUDGE_GAP_MS - (now - (this.nudged.get(s.pid) ?? -1e9));
      if (left > 0) {
        wait = wait === 0 ? left : Math.min(wait, left);
        continue;
      }
      this.nudged.set(s.pid, now);
      sent.push(s.pid);
    }
    return { sent, wait: sent.length > 0 ? NUDGE_GAP_MS : Math.ceil(wait) };
  }

  nudge(pid: string): string[] {
    return this.nudgeBy(pid).sent;
  }

  // Someone seated lets a bot play for a person who is away and holds everybody up.
  cover(pid: string, i: number): boolean {
    if (!this.g || this.seatOf(pid) < 0 || !this.away()[i]) return false;
    this.covered.add(i);
    return true;
  }

  // Someone seated lets a bot play for a person who is away and holds everybody up.
  cover(pid: string, i: number): boolean {
    if (!this.g || this.seatOf(pid) < 0 || !this.away()[i]) return false;
    this.covered.add(i);
    return true;
  }

  addBot(): void {
    if (this.g || this.seats.length >= MAX_SEATS) return;
    const used = new Set(this.seats.map((s) => s.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${this.seats.length}`;
    this.seats.push({ name, bot: true, pid: '', uid: '' });
  }

  removeBot(): void {
    if (this.g) return;
    for (let i = this.seats.length - 1; i >= 0; i--) {
      if (this.seats[i].bot) {
        this.seats.splice(i, 1);
        return;
      }
    }
  }

  start(): boolean {
    if (this.g) return false;
    while (this.seats.length < MIN_SEATS) this.addBot();
    this.cfg = { seed: Math.floor(this.rnd() * 2 ** 31), roster: this.seats.map((s) => ({ name: s.name, bot: s.bot, uid: s.uid })), rounds: this.rounds };
    this.g = newGame(this.cfg);
    this.log = [];
    this.afterMove();
    return true;
  }

  // Picks a saved game up where it stopped; the people who were in it come back by name.
  resume(cfg: Config, log: Entry[], tid = '', settings?: Settings): boolean {
    if (this.g) return false;
    try {
      this.g = replay(cfg, log);
    } catch {
      return false;
    }
    this.cfg = cfg;
    this.log = log;
    if (tid) this.tid = tid;
    this.rounds = cfg.rounds;
    this.seats = cfg.roster.map((r) => ({ name: r.name, bot: r.bot, pid: '', uid: r.uid ?? '' }));
    for (const e of log) {
      if (e.a.t === 'x' && this.seats[e.by]) this.seats[e.by] = { name: e.a.n, bot: false, pid: '', uid: e.a.u };
    }
    if (settings) Object.assign(this, settings);
    this.awaySince = this.seats.map(() => this.clock());
    this.touch();
    return true;
  }

  private touch(): void {
    this.changedAt = this.clock();
  }

  private afterMove(): void {
    if (this.g) this.notes.push(...this.g.notes);
    if (this.g) this.g.notes = [];
    this.touch();
  }

  act(pid: string, a: Act, v?: number): string | null {
    const i = this.seatOf(pid);
    if (i < 0) return 'not seated';
    if (v !== undefined && this.g && v !== this.g.v) return 'stale';
    const err = this.move(i, a);
    if (err === null) this.proxy.delete(i);
    if (err === null) this.hiddenSince.delete(pid);
    return err;
  }

  private move(by: number, a: Act): string | null {
    const g = this.g;
    if (!g) return 'not started';
    let err: string | null;
    try {
      err = apply(g, a, by);
    } catch {
      return 'move failed';
    }
    if (err) return err;
    this.log.push({ a, by });
    this.afterMove();
    return null;
  }

  undo(pid: string): boolean {
    const i = this.seatOf(pid);
    if (!this.g || !this.cfg || i < 0 || !canUndo(this.g, i)) return false;
    const last = this.lastMove();
    if (last < 0) return false;
    this.log.splice(last, 1);
    this.g = replay(this.cfg, this.log);
    this.proxy.delete(i);
    this.hiddenSince.delete(pid);
    this.touch();
    return true;
  }

  private lastMove(): number {
    for (let k = this.log.length - 1; k >= 0; k--) if (this.log[k].a.t !== 'x') return k;
    return -1;
  }

  // Lets a bot, or a player who has been gone a while, make the move the table is waiting for.
  tick(): boolean {
    const g = this.g;
    if (!g || g.phase === 'over') return false;
    const now = this.clock();
    const away = this.away();
    for (const i of [...this.covered]) if (!away[i]) this.covered.delete(i);
    if (now - this.changedAt < BOT_THINK_MS) return false;
    const waiting = waitingOn(g);
    for (const i of [...this.proxy]) if (!waiting.includes(i)) this.proxy.delete(i);
    for (const i of waiting) {
      const s = this.seats[i];
      const left = s.pid === '' && now - (this.awaySince[i] ?? now) > AWAY_MS;
      const slow = this.autopilot && s.pid !== '' && now - this.changedAt > SLOW_MS;
      if (slow) this.proxy.add(i);
      const gone = !s.bot && this.autopilot && (left || this.hiddenLong(s.pid) || this.proxy.has(i));
      if (s.bot || gone || this.covered.has(i)) return this.move(i, levelAct(g, i, this.level, this.rnd)) === null;
    }
    return false;
  }

  drainNotes(): Note[] {
    const n = this.notes;
    this.notes = [];
    return n;
  }
}
