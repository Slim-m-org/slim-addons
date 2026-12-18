import { Board, type Chunk } from './board.ts';
import { ALL_GUESSED_GRACE_MS, CHOOSE_MS, CHOOSE_QUICK_MS, MAX_CHAT, MAX_HINTS, MAX_PLAYERS, MIN_PLAYERS, RESULTS_MS, REVEAL_MS } from './consts.ts';
import { isClose, isMatch, nextHint, pattern } from './guess.ts';
import { drawerPoints, guessBreakdown } from './scoring.ts';
import { cleanName } from './util.ts';
import { choices } from './words.ts';
import type { FromHost, Phase, PlayerView, PublicState, Settings } from './wire.ts';
import { cleanSettings } from './wire.ts';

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
  waitingForWord = false;
  dirty = true;
  private used = new Set<string>();
  private lastSay = new Map<string, { at: number; text: string }>();
  private closing = false;
  private quickChoose = false;
  private pending: { from: string; s: string }[] = [];

  constructor(
    private readonly out: Out,
    readonly board: Board,
    private readonly rnd: () => number,
    public hostId: string,
  ) {}

  static adopt(s: PublicState, out: Out, board: Board, rnd: () => number, hostId: string, now: number): Game {
    const g = new Game(out, board, rnd, hostId);
    g.settings = s.settings;
    g.phase = s.phase;
    g.round = s.round;
    g.turn = s.turn;
    g.drawer = s.drawer;
    g.queue = s.queue.slice();
    g.players = s.players.map(({ hints, ...p }) => ({ ...p, hints: new Array<number>(hints).fill(-1) }));
    const left = Math.max(1500, s.left);
    g.endsAt = now + left;
    g.startedAt = now - Math.max(0, s.settings.drawSec * 1000 - left);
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
    this.endsAt = this.startedAt + this.settings.drawSec * 1000;
    if (this.endsAt < now + 5000) this.endsAt = now + 5000;
    this.dirty = true;
    const held = this.pending;
    this.pending = [];
    for (const h of held) this.guess(h.from, h.s, now);
  }

  join(id: string, name: string): void {
    const clean = cleanName(name);
    let known = this.find(id);
    if (!known) known = this.reclaim(id, clean);
    if (known) {
      known.here = true;
      known.name = clean;
    } else if (this.makeRoom()) {
      const mid = this.phase === 'choose' || this.phase === 'draw';
      this.players.push({ id, name: clean, score: 0, gain: 0, why: '', guessed: false, here: true, watching: mid, hints: [] });
    }
    this.dirty = true;
    if (this.phase === 'draw' || this.phase === 'reveal') {
      this.out.to(id, { t: 'rs' });
      this.catchUp(id);
    }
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

  // A player who reloads comes back under a new peer id, so the absent seat with the same name is theirs.
  private reclaim(id: string, name: string): P | undefined {
    if (this.here.some((p) => p.name === name)) return undefined;
    const old = this.players.find((p) => !p.here && p.name === name);
    if (!old) return undefined;
    const was = old.id;
    old.id = id;
    this.queue = this.queue.map((q) => (q === was ? id : q));
    if (this.drawer === was) this.drawer = id;
    return old;
  }

  private catchUp(id: string): void {
    for (const c of this.board.replay()) this.out.to(id, { t: 's', r: 1, ...c });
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
    this.dirty = true;
  }

  start(now: number): boolean {
    if ((this.phase !== 'lobby' && this.phase !== 'results') || this.here.length < MIN_PLAYERS) return false;
    this.players = this.players.filter((p) => p.here);
    for (const p of this.players) Object.assign(p, { score: 0, gain: 0, why: '', guessed: false, watching: false, hints: [] });
    this.round = 1;
    this.turn = 0;
    this.note = '';
    this.used.clear();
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
    for (const p of this.players) Object.assign(p, { guessed: false, gain: 0, why: '', watching: false, hints: [] });
    this.phase = 'choose';
    this.rechoose(now);
    this.dirty = true;
  }

  private rechoose(now: number): void {
    this.options = choices(this.settings.words, this.used, this.rnd);
    this.endsAt = now + (this.quickChoose ? CHOOSE_QUICK_MS : CHOOSE_MS);
    this.quickChoose = false;
    if (this.drawer) this.out.to(this.drawer, { t: 'wd', words: this.options });
  }

  pick(from: string, i: number, now: number): void {
    if (this.phase !== 'choose' || from !== this.drawer || !this.options[i]) return;
    this.word = this.options[i];
    this.beginDraw(now);
  }

  private beginDraw(now: number): void {
    this.phase = 'draw';
    this.startedAt = now;
    this.endsAt = now + this.settings.drawSec * 1000;
    this.used.add(this.word);
    this.out.to(this.drawer, { t: 'mine', w: this.word });
    this.dirty = true;
  }

  private total(): number {
    return this.settings.drawSec * 1000;
  }

  private guessers(): P[] {
    return this.here.filter((p) => p.id !== this.drawer && !p.watching);
  }

  guess(from: string, raw: string, now: number): void {
    const p = this.find(from);
    const s = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_CHAT);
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
      const b = guessBreakdown(left, this.board.inkFraction, p.hints.length);
      const pts = b.total;
      p.score += pts;
      p.gain = pts;
      p.why = `speed ${b.speed}, ink +${b.ink}${b.hints > 0 ? `, hints -${b.hints}` : ''}`;
      p.guessed = true;
      this.lastSay.delete(from);
      this.out.all({ t: 'ok', f: from, pts });
      this.out.to(from, { t: 'mine', w: this.word });
      this.dirty = true;
      this.checkAllGuessed(now);
      return;
    }
    const secret = this.phase === 'draw' && (from === this.drawer || p.guessed);
    if (secret) {
      for (const q of this.players) if (q.here && (q.guessed || q.id === this.drawer)) this.out.to(q.id, { t: 'c', f: from, s, h: 1 });
      return;
    }
    if (guessing && isClose(s, this.word)) {
      this.out.to(from, { t: 'c', f: from, s: `${s} - so close!` });
      for (const q of this.players) if (q.here && q.id !== from) this.out.to(q.id, q.guessed || q.id === this.drawer ? { t: 'c', f: from, s, h: 1 } : { t: 'near', s: `${p.name} is close!` });
      return;
    }
    this.out.all({ t: 'c', f: from, s });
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
  resync(id: string): void {
    this.out.to(id, { t: 'rs' });
    if (this.phase === 'draw' || this.phase === 'reveal') this.catchUp(id);
    if (this.phase === 'choose' && id === this.drawer) this.out.to(id, { t: 'wd', words: this.options });
    this.dirty = true;
  }

  stroke(from: string, c: Chunk): void {
    if (this.phase !== 'draw' || from !== this.drawer) return;
    if (this.board.apply(c)) this.out.all({ t: 's', ...c });
  }

  undo(from: string): void {
    if (this.phase === 'draw' && from === this.drawer && this.board.undo()) this.out.all({ t: 'u' });
  }

  clear(from: string): void {
    if (this.phase === 'draw' && from === this.drawer) {
      this.board.clear();
      this.out.all({ t: 'x' });
    }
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
      d.gain = drawerPoints(g.filter((p) => p.guessed).length, g.length, this.board.inkFraction);
      d.score += d.gain;
      d.why = d.gain > 0 ? `${Math.round(this.board.inkFraction * 100)}% ink saved` : '';
    }
    this.phase = 'reveal';
    this.endsAt = now + REVEAL_MS;
    this.dirty = true;
  }

  private finish(now: number): void {
    this.phase = 'results';
    this.quickChoose = false;
    this.drawer = '';
    this.word = '';
    this.endsAt = now + RESULTS_MS;
    this.dirty = true;
  }

  tick(now: number): void {
    if (this.phase === 'lobby' || now < this.endsAt) return;
    if (this.phase === 'choose') this.pick(this.drawer, Math.floor(this.rnd() * this.options.length), now);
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
    const secret = this.phase === 'draw' || this.phase === 'choose';
    const shown = this.phase === 'reveal' ? this.word : this.word && secret ? pattern(this.word, []) : '';
    return {
      phase: this.phase,
      round: this.round,
      turn: this.turn,
      drawer: this.drawer,
      players: this.players.map(({ hints, ...v }) => ({ ...v, hints: hints.length })),
      queue: this.queue.slice(),
      settings: this.settings,
      left: this.phase === 'lobby' ? 0 : Math.max(0, Math.round(this.endsAt - now)),
      pattern: shown,
      note: this.note,
      host: this.hostId,
    };
  }
}
