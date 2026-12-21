import { packCarry, unpackTally } from './carry.ts';
import { seatKey, shownNames } from './seat.ts';
import { Board, type Chunk } from './board.ts';
import { awards, emptyTally, type Tally } from './awards.ts';
import { ALL_GUESSED_GRACE_MS, CHOOSE_MS, CHOOSE_QUICK_MS, MAX_CHAT, MAX_HINTS, MAX_PLAYERS, MIN_PLAYERS, HOLD_MS, RESULTS_MS, REVEAL_MS } from './consts.ts';
import { isClose, isMatch, nextHint, pattern } from './guess.ts';
import { drawMsFor, pickChoices } from './pick.ts';
import { drawerPoints, explain, explainDrawer, guessBreakdown } from './scoring.ts';
import { cleanName, clip } from './util.ts';
import type { Carry, FromHost, Phase, PlayerView, PublicState, Settings } from './wire.ts';
import { batchChunks, cleanSettings, emptyCarry, emptyResults } from './wire.ts';

export interface Out {
  all(m: FromHost): void;
  to(id: string, m: FromHost): void;
}

interface P extends Omit<PlayerView, 'hints'> {
  hints: number[];
}

// How long a new host waits for the drawer to say what the word is before it gives the turn up.
const WORD_WAIT_MS = 4000;

// Chat from one player is spaced out, and the same line twice in a row is dropped for a while.
const GUESS_GAP_MS = 400;
const REPEAT_GAP_MS = 5000;

// One page may ask for the whole picture this often; anything sooner is the same ask again.
const SYNC_GAP_MS = 300;


// The match rules, run by whichever page is the host. It never touches the screen or the clock itself.
export class Game {
  phase: Phase = 'lobby';
  round = 0;
  turn = 0;
  drawer = '';
  players: P[] = [];
  queue: string[] = [];
  settings: Settings = cleanSettings({});
  note = '';
  word = '';
  options: string[] = [];
  endsAt = 0;
  startedAt = 0;
  turnMs = 0;
  waitingForWord = false;
  dirty = true;
  // Words played in this room, kept across games so a long evening does not repeat.
  private used = new Set<string>();
  private tally = new Map<string, Tally>();
  private turnPoints: number[] = [];
  private results = emptyResults();
  private lastSay = new Map<string, { at: number; text: string }>();
  private syncAt = new Map<string, number>();
  // The sheet the drawer was last handed back, whose erases and cuts it no longer remembers.
  private drawerEpoch = -1;
  private closing = false;
  private quickChoose = false;
  private pending: { from: string; s: string }[] = [];

  constructor(
    private readonly out: Out,
    readonly board: Board,
    private readonly rnd: () => number,
    public hostId: string,
  ) {}

  static adopt(s: PublicState, out: Out, board: Board, rnd: () => number, hostId: string, now: number, carry: Carry = emptyCarry()): Game {
    const g = new Game(out, board, rnd, hostId);
    g.restore(carry, s.turn);
    g.results = s.results;
    g.settings = s.settings;
    board.setInk(s.settings.ink);
    g.phase = s.phase;
    g.round = s.round;
    g.turn = s.turn;
    g.drawer = s.drawer;
    g.queue = s.queue.slice();
    g.players = s.players.map(({ hints, ...p }) => ({ ...p, hints: new Array<number>(hints).fill(-1) }));
    const left = Math.max(1500, s.left);
    g.endsAt = now + left;
    g.turnMs = s.total ?? s.settings.drawSec * 1000;
    g.startedAt = now - Math.max(0, g.turnMs - left);
    if (s.phase === 'choose') g.rechoose(now);
    if (s.phase === 'draw') {
      g.waitingForWord = true;
      g.endsAt = now + WORD_WAIT_MS;
    }
    if (s.phase === 'reveal') g.word = s.pattern;
    g.dirty = true;
    return g;
  }

  get here(): P[] {
    return this.players.filter((p) => p.here);
  }

  private find(id: string): P | undefined {
    return this.players.find((p) => p.id === id);
  }

  // The word is sent by the drawer to a host that took over mid-turn.
  resumeWord(from: string, w: string, now: number): void {
    if (this.phase !== 'draw' || !this.waitingForWord || from !== this.drawer) return;
    this.word = w;
    this.waitingForWord = false;
    this.endsAt = this.startedAt + this.turnMs;
    if (this.endsAt < now + 5000) this.endsAt = now + 5000;
    this.dirty = true;
    const held = this.pending;
    this.pending = [];
    for (const h of held) this.guess(h.from, h.s, now);
  }

  join(id: string, name: string, member?: string): void {
    const clean = cleanName(name);
    const key = seatKey(member);
    let known = this.find(id);
    if (!known) known = key ? this.reclaimByKey(id, key) : this.reclaimByName(id, clean);
    if (known) {
      known.here = true;
      known.name = clean;
      if (key) known.key = key;
    } else if (this.makeRoom()) {
      const mid = this.phase === 'choose' || this.phase === 'draw' || this.phase === 'reveal';
      this.players.push({ id, name: clean, score: 0, gain: 0, why: '', guessed: false, here: true, watching: mid, hints: [], key });
    }
    this.dirty = true;
    if (this.phase === 'draw' || this.phase === 'reveal') this.refresh(id);
    if (this.phase !== 'lobby') this.out.to(id, { t: 'cy', ...this.carry() });
  }

  // What a new host needs to carry on: sent to everybody whenever it changes.
  carry(): Carry {
    return packCarry(this.turn, this.turnPoints, this.used, this.tally, (id) => !!this.find(id));
  }

  private restore(c: Carry, turn: number): void {
    this.used = new Set(c.used);
    this.tally = unpackTally(c.tally);
    if (c.turn === turn) this.turnPoints = c.points.slice();
  }

  private shareCarry(): void {
    this.out.all({ t: 'cy', ...this.carry() });
  }

  // The picture goes to a page from scratch; the host's own page is the picture, so it is never reset.
  private refresh(id: string): void {
    if (id === this.drawer) this.drawerEpoch = this.board.epoch;
    if (id === this.hostId) return;
    this.out.to(id, { t: 'rs' });
    this.catchUp(id);
  }

  // The roster never outgrows one state frame: the longest-gone absent seat makes way for a newcomer.
  private makeRoom(): boolean {
    if (this.players.length < MAX_PLAYERS) return true;
    const i = this.players.findIndex((p) => !p.here && p.id !== this.drawer);
    if (i < 0) return false;
    const [gone] = this.players.splice(i, 1);
    this.queue = this.queue.filter((q) => q !== gone.id);
    return true;
  }

  // The same member always gets the same seat back, whatever the name, and never anybody else's.
  private reclaimByKey(id: string, key: string): P | undefined {
    const old = this.players.find((p) => p.key === key && p.id !== id);
    if (old) this.moveSeat(old, id);
    return old;
  }

  // An older relay sends no member: a seat is handed back by name only when exactly one away seat has it and nobody present does.
  private reclaimByName(id: string, name: string): P | undefined {
    const same = this.players.filter((p) => p.name === name);
    const old = same.length === 1 ? same[0] : undefined;
    if (!old || old.here || old.key) return undefined;
    this.moveSeat(old, id);
    return old;
  }

  private moveSeat(old: P, id: string): void {
    const was = old.id;
    old.id = id;
    this.queue = this.queue.map((q) => (q === was ? id : q));
    if (this.drawer === was) this.drawer = id;
    const t = this.tally.get(was);
    if (t) {
      this.tally.delete(was);
      this.tally.set(id, t);
    }
  }

  private catchUp(id: string): void {
    for (const c of batchChunks(this.board.replay())) this.out.to(id, { t: 'sb', c });
    const knows = this.drawer === id || this.find(id)?.guessed;
    if (this.phase === 'draw' && this.word && knows) this.out.to(id, { t: 'mine', w: this.word });
  }

  leave(id: string, now: number): void {
    const p = this.find(id);
    if (!p) return;
    this.dirty = true;
    this.queue = this.queue.filter((q) => q !== id);
    if (this.phase === 'lobby') {
      this.players = this.players.filter((x) => x.id !== id);
      return;
    }
    p.here = false;
    if (this.phase === 'results') return;
    if (this.here.length < MIN_PLAYERS) {
      this.toLobby('Not enough players to keep going.');
      return;
    }
    if (id === this.drawer && (this.phase === 'choose' || this.phase === 'draw')) {
      this.out.all({ t: 'sys', s: `${p.name} left, so this turn is skipped.` });
      if (this.phase === 'draw' && this.word) this.endTurn(now);
      else this.skipTurn(now);
      return;
    }
    this.checkAllGuessed(now);
  }

  // A new host finds the drawer gone: the turn cannot go on.
  checkDrawer(now: number): void {
    const gone = !this.find(this.drawer)?.here;
    if (gone && (this.phase === 'choose' || this.phase === 'draw')) this.skipTurn(now);
  }

  // The relay holds a dropped host for a while; a drawer who was the old host is not coming back in time.
  skipDrawerOf(was: string, now: number): void {
    if (this.drawer !== was || (this.phase !== 'choose' && this.phase !== 'draw')) return;
    this.out.all({ t: 'sys', s: `${this.find(was)?.name ?? 'The drawer'} dropped, so this turn is skipped.` });
    this.skipTurn(now);
  }

  setSettings(raw: Partial<Settings>): void {
    if (this.phase !== 'lobby') return;
    this.settings = cleanSettings({ ...this.settings, ...raw });
    this.board.setInk(this.settings.ink);
    this.dirty = true;
  }

  start(now: number): boolean {
    if ((this.phase !== 'lobby' && this.phase !== 'results') || this.here.length < MIN_PLAYERS) return false;
    this.players = this.players.filter((p) => p.here);
    for (const p of this.players) Object.assign(p, { score: 0, gain: 0, why: '', guessed: false, watching: false, hints: [] });
    this.round = 1;
    this.turn = 0;
    this.note = '';
    this.tally.clear();
    this.results = emptyResults();
    this.queue = this.players.map((p) => p.id);
    this.nextTurn(now);
    return true;
  }

  private toLobby(note: string): void {
    this.phase = 'lobby';
    this.players = this.players.filter((p) => p.here);
    for (const p of this.players) Object.assign(p, { score: 0, gain: 0, why: '', guessed: false, watching: false, hints: [] });
    this.round = 0;
    this.queue = [];
    this.drawer = '';
    this.word = '';
    this.waitingForWord = false;
    this.note = note;
    this.board.reset();
    this.dirty = true;
  }

  abort(note: string): void {
    this.toLobby(note);
  }

  hold(now: number): void {
    if (this.phase !== 'results') return;
    this.endsAt = Math.max(this.endsAt, now + HOLD_MS);
    this.dirty = true;
  }

  backToLobby(): void {
    if (this.phase === 'results') this.toLobby('');
  }

  // The next drawer picks fast after a lost one, so a drop does not cost a full choose timer.
  private skipTurn(now: number): void {
    this.quickChoose = true;
    this.nextTurn(now);
  }

  private nextTurn(now: number): void {
    let next = this.queue.shift();
    while (next && !this.find(next)?.here) next = this.queue.shift();
    if (!next) {
      this.round++;
      if (this.round > this.settings.rounds) {
        this.finish(now);
        return;
      }
      this.queue = this.here.map((p) => p.id);
      next = this.queue.shift();
      if (!next) {
        this.toLobby('Everybody left.');
        return;
      }
    }
    this.beginTurn(next, now);
  }

  private beginTurn(drawer: string, now: number): void {
    this.turn++;
    this.drawer = drawer;
    this.word = '';
    this.waitingForWord = false;
    this.pending = [];
    this.closing = false;
    this.board.reset();
    this.board.setInk(this.settings.ink);
    this.turnPoints = [];
    for (const p of this.players) Object.assign(p, { guessed: false, gain: 0, why: '', watching: false, hints: [] });
    this.phase = 'choose';
    this.shareCarry();
    this.rechoose(now);
    this.dirty = true;
  }

  private rechoose(now: number): void {
    this.options = pickChoices(this.settings, this.used, this.rnd);
    this.endsAt = now + (this.quickChoose ? CHOOSE_QUICK_MS : CHOOSE_MS);
    this.quickChoose = false;
    if (this.drawer) this.out.to(this.drawer, { t: 'wd', words: this.options });
  }

  pick(from: string, i: number, now: number, auto = false): void {
    if (this.phase !== 'choose' || from !== this.drawer || !this.options[i]) return;
    this.word = this.options[i];
    this.beginDraw(now, auto);
  }

  private beginDraw(now: number, auto: boolean): void {
    this.phase = 'draw';
    this.startedAt = now;
    this.turnMs = auto ? this.settings.drawSec * 1000 : drawMsFor(this.settings.drawSec, this.word, this.settings.custom);
    this.endsAt = now + this.turnMs;
    this.used.add(this.word);
    this.out.to(this.drawer, { t: 'mine', w: this.word });
    this.shareCarry();
    this.dirty = true;
  }

  private total(): number {
    return this.turnMs || this.settings.drawSec * 1000;
  }

  private guessers(): P[] {
    return this.here.filter((p) => p.id !== this.drawer && !p.watching);
  }

  guess(from: string, raw: string, now: number): void {
    const p = this.find(from);
    const s = clip(raw.trim().replace(/\s+/g, ' '), MAX_CHAT);
    if (!p || !p.here || !s) return;
    if (this.phase === 'draw' && this.waitingForWord) {
      if (this.pending.length < 30) this.pending.push({ from, s });
      return;
    }
    const prev = this.lastSay.get(from);
    if (prev && !isMatch(s, this.word) && (now - prev.at < GUESS_GAP_MS || (prev.text === s.toLowerCase() && now - prev.at < REPEAT_GAP_MS))) return;
    this.lastSay.set(from, { at: now, text: s.toLowerCase() });
    const live = this.phase === 'draw' && !this.waitingForWord;
    const guessing = live && from !== this.drawer && !p.guessed && !p.watching;
    if (guessing && isMatch(s, this.word)) {
      const left = (this.endsAt - now) / this.total();
      const rank = this.turnPoints.length + 1;
      const b = guessBreakdown(rank, this.guessers().length, left, p.hints.length);
      const pts = b.total;
      this.turnPoints.push(pts);
      p.score += pts;
      p.gain = pts;
      p.why = explain(b);
      p.guessed = true;
      this.note1(from, pts, rank, this.total() * (1 - left));
      this.lastSay.delete(from);
      this.out.all({ t: 'ok', f: from, pts });
      this.shareCarry();
      this.out.to(from, { t: 'mine', w: this.word });
      this.dirty = true;
      this.checkAllGuessed(now);
      return;
    }
    const leaks = live && p.watching && isMatch(s, this.word);
    const secret = this.phase === 'draw' && (from === this.drawer || p.guessed || leaks);
    if (secret) {
      for (const q of this.players) if (q.here && (q.guessed || q.id === this.drawer)) this.out.to(q.id, { t: 'c', f: from, s, h: 1 });
      if (leaks) this.out.to(from, { t: 'c', f: from, s, h: 1 });
      return;
    }
    if (guessing && isClose(s, this.word)) {
      this.out.to(from, { t: 'c', f: from, s: `${s} - so close!` });
      for (const q of this.players) if (q.here && q.id !== from) this.out.to(q.id, q.guessed || q.id === this.drawer ? { t: 'c', f: from, s, h: 1 } : { t: 'near', s: `${p.name} is close!` });
      return;
    }
    this.out.all({ t: 'c', f: from, s });
  }

  private tallyOf(id: string): Tally {
    let t = this.tally.get(id);
    if (!t) {
      t = emptyTally();
      this.tally.set(id, t);
    }
    return t;
  }

  private note1(id: string, pts: number, rank: number, ms: number): void {
    const t = this.tallyOf(id);
    t.solves++;
    t.guessPts += pts;
    if (rank === 1) t.firsts++;
    const took = Math.max(1, Math.round(ms));
    if (!t.bestMs || took < t.bestMs) t.bestMs = took;
  }

  hint(from: string): void {
    const p = this.find(from);
    if (!p || this.phase !== 'draw' || this.waitingForWord || !this.settings.hints || !p.here || p.guessed || p.watching) return;
    if (from === this.drawer || p.hints.length >= MAX_HINTS) return;
    const i = nextHint(this.word, p.hints, this.rnd());
    if (i === null) return;
    p.hints.push(i);
    this.out.to(from, { t: 'hintl', i, ch: this.word[i] });
  }

  // A page that missed something asks for the picture again, and for its word if it is the drawer.
  resync(id: string, now: number): void {
    const last = this.syncAt.get(id);
    if (last !== undefined && now - last < SYNC_GAP_MS) return;
    this.syncAt.set(id, now);
    if (this.phase === 'draw' || this.phase === 'reveal') this.refresh(id);
    else if (id !== this.hostId) this.out.to(id, { t: 'rs' });
    if (this.phase !== 'lobby') this.out.to(id, { t: 'cy', ...this.carry() });
    if (this.phase === 'choose' && id === this.drawer) this.out.to(id, { t: 'wd', words: this.options });
    this.dirty = true;
  }

  stroke(from: string, c: Chunk): void {
    if (this.phase !== 'draw' || from !== this.drawer) return;
    if (this.board.apply(c)) this.out.all({ t: 's', ...c });
  }

  undo(from: string): void {
    if (this.phase === 'draw' && from === this.drawer && this.board.undo()) this.afterStep({ t: 'u' });
  }

  redo(from: string): void {
    if (this.phase === 'draw' && from === this.drawer && this.board.redo()) this.afterStep({ t: 'y' });
  }

  // A page that joined late holds no history of an erase or a cut, so it gets the picture again instead of the step.
  private afterStep(m: FromHost): void {
    if (this.board.lastUndone === 'add') {
      this.out.all(m);
      return;
    }
    const drawerForgot = this.drawerEpoch === this.board.epoch;
    for (const p of this.here) if (p.id !== this.drawer || drawerForgot) this.refresh(p.id);
  }

  erase(from: string, ids: number[]): void {
    if (this.phase === 'draw' && from === this.drawer && this.board.erase(ids)) this.out.all({ t: 'e', ids });
  }

  rub(from: string, g: number, r: number, p: number[]): void {
    if (this.phase === 'draw' && from === this.drawer && this.board.rub(g, r, p)) this.out.all({ t: 'rb', g, r, p });
  }

  clear(from: string): void {
    if (this.phase === 'draw' && from === this.drawer && this.board.clear()) this.out.all({ t: 'x' });
  }

  private checkAllGuessed(now: number): void {
    if (this.phase !== 'draw' || this.closing || this.waitingForWord) return;
    const g = this.guessers();
    if (g.length > 0 && g.every((p) => p.guessed)) {
      this.closing = true;
      this.endsAt = Math.min(this.endsAt, now + ALL_GUESSED_GRACE_MS);
      this.dirty = true;
    }
  }

  private endTurn(now: number): void {
    const g = this.guessers();
    const d = this.find(this.drawer);
    if (d) {
      d.gain = drawerPoints(this.turnPoints, g.length);
      d.score += d.gain;
      d.why = explainDrawer(this.turnPoints.length, g.length);
      const t = this.tallyOf(d.id);
      t.drawPts += d.gain;
      if (this.turnPoints.length) t.drawn++;
    }
    this.phase = 'reveal';
    this.endsAt = now + REVEAL_MS;
    this.shareCarry();
    this.dirty = true;
  }

  private finish(now: number): void {
    this.phase = 'results';
    this.results = {
      awards: awards(this.tally),
      split: this.players.map((p): [string, number, number] => [p.id, this.tally.get(p.id)?.guessPts ?? 0, this.tally.get(p.id)?.drawPts ?? 0]),
    };
    this.quickChoose = false;
    this.drawer = '';
    this.word = '';
    this.shareCarry();
    this.endsAt = now + RESULTS_MS;
    this.dirty = true;
  }

  tick(now: number): void {
    if (this.phase === 'lobby' || now < this.endsAt) return;
    if (this.phase === 'choose') this.pick(this.drawer, Math.floor(this.rnd() * this.options.length), now, true);
    else if (this.phase === 'draw') {
      if (this.waitingForWord) {
        this.waitingForWord = false;
        this.pending = [];
        this.nextTurn(now);
      } else this.endTurn(now);
    } else if (this.phase === 'reveal') this.nextTurn(now);
    else if (this.phase === 'results') this.toLobby('');
  }

  state(now: number): PublicState {
    this.dirty = false;
    const names = shownNames(this.players);
    const secret = this.phase === 'draw' || this.phase === 'choose';
    const shown = this.phase === 'reveal' ? this.word : this.word && secret ? pattern(this.word, []) : '';
    return {
      phase: this.phase,
      round: this.round,
      turn: this.turn,
      drawer: this.drawer,
      players: this.players.map(({ hints, ...v }) => ({ ...v, name: names.get(v.id) ?? v.name, hints: hints.length, ...(this.phase === 'results' ? { why: '', gain: 0 } : {}) })),
      queue: this.queue.slice(),
      settings: this.settings,
      total: this.total(),
      left: this.phase === 'lobby' ? 0 : Math.max(0, Math.round(this.endsAt - now)),
      pattern: shown,
      note: this.note,
      host: this.hostId,
      results: this.phase === 'results' ? this.results : emptyResults(),
    };
  }
}
