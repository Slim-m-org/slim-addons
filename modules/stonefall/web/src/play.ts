import * as C from './consts.ts';
import { DEFAULT_HANDLING, Repeater } from './controls.ts';
import { Engine, isMajor } from './engine.ts';
import type { EngineEvent } from './engine.ts';
import { Grid } from './grid.ts';
import { pickTarget } from './rubble.ts';
import { laneSpan } from './teamplay.ts';
import type { Rival } from './rubble.ts';
import { snapshot } from './snapshot.ts';
import type { Handling } from './controls.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import type { BoardMsg } from './wire.ts';

const MIN_GAP = 0.12;

export type Action = 'left' | 'right' | 'soft' | 'hard' | 'cw' | 'ccw' | 'flip' | 'hold' | 'target';

export interface RunSetup {
  self: string;
  rd: number;
  seed: number;
  mode: number;
  slot: number;
  lane: number;
  lanes: number;
  width: number;
  grid: Grid | null;
}

export interface PlayLink {
  board(b: BoardMsg): void;
  attack(to: string, n: number): void;
  lock(kind: number, cells: ReadonlyArray<readonly [number, number]>): void;
  events(list: EngineEvent[]): void;
  rivals(): Rival[];
  // Cells held by other players' falling pieces on a shared board.
  blocked(x: number, y: number): boolean;
  // Columns of lanes whose player is out or away on a shared board.
  idleCols(): ReadonlySet<number> | null;
  coop(list: EngineEvent[]): void;
}

// The columns of this player's lane, which the autoplayer keeps to.
function laneOf(setup: RunSetup, idle: () => ReadonlySet<number> | null): { lo: number; hi: number } {
  const [lo, hi] = laneSpan(setup.lane, setup.lanes, setup.width, idle() ?? new Set());
  return { lo, hi };
}

// This player's own run: their quarry, their keys, and what they tell the others. Input is applied to it at once.
export class LocalPlay {
  readonly engine: Engine;
  readonly setup: RunSetup;
  frozen = true;
  finished = false;
  target = '';
  chosen = '';
  targetMode: number = C.TARGET_RANDOM;
  private readonly repeater = new Repeater(DEFAULT_HANDLING);
  private since = 99;
  private sig = '';
  private readonly rand: () => number;

  constructor(setup: RunSetup, private readonly link: PlayLink, handling: Handling, targetMode: number) {
    this.setup = setup;
    this.rand = mulberry32(setup.seed ^ 0x51ed);
    const shared = setup.mode === C.MODE_COOP;
    const versus = setup.mode === C.MODE_VERSUS;
    this.engine = new Engine({
      seed: shared ? setup.seed + setup.slot * 7919 : setup.seed,
      rubbleSeed: setup.seed * 31 + setup.slot,
      level: shared || versus ? 0 : 1,
      levelByLines: !shared && !versus,
      grid: setup.grid ?? undefined,
      spawnCenter: shared ? (setup.width / setup.lanes) * (setup.lane + 0.5) : undefined,
      blocked: shared ? (x, y) => link.blocked(x, y) : undefined,
      idleCols: shared ? () => link.idleCols() : undefined,
      lane: shared ? () => laneOf(setup, () => link.idleCols()) : undefined,
    });
    this.engine.drain();
    this.setHandling(handling);
    this.targetMode = targetMode;
  }

  get shared(): boolean { return this.setup.mode === C.MODE_COOP; }

  setHandling(h: Handling): void {
    this.repeater.handling = h;
    this.engine.softRate = h.sdf;
  }

  go(): void { this.frozen = false; }

  stop(): void {
    this.frozen = true;
    this.repeater.clear();
    this.engine.soft = false;
  }

  press(a: Action, down: boolean, touch = false): void {
    if (this.frozen || this.finished || !this.engine.alive) {
      if (!down) this.release(a);
      return;
    }
    if (a === 'left' || a === 'right') {
      const dir = a === 'left' ? -1 : 1;
      if (down) {
        this.repeater.press(dir, touch);
        this.engine.moveX(dir);
      } else this.repeater.release(dir);
    } else if (a === 'soft') this.engine.soft = down;
    else if (down) this.oneShot(a);
  }

  private release(a: Action): void {
    if (a === 'left') this.repeater.release(-1);
    else if (a === 'right') this.repeater.release(1);
    else if (a === 'soft') this.engine.soft = false;
  }

  private oneShot(a: Action): void {
    const e = this.engine;
    if (a === 'cw') e.rotate(1);
    else if (a === 'ccw') e.rotate(-1);
    else if (a === 'flip') e.rotate(2);
    else if (a === 'hold') e.hold();
    else if (a === 'hard') e.hardDrop();
    else if (a === 'target') this.targetMode = (this.targetMode + 1) % C.TARGET_NAMES.length;
    this.flush();
  }

  receive(n: number, from: string): void {
    if (this.shared) return;
    this.engine.receive(n, from);
  }

  setLevel(level: number): void { this.engine.level = level; }

  update(dt: number, level: number): void {
    const e = this.engine;
    this.since += dt;
    if (this.frozen || this.finished || !e.alive) {
      if (!e.alive && this.since >= 1) this.send(true);
      return;
    }
    if (!e.opts.levelByLines) e.level = level;
    const n = this.repeater.update(dt);
    for (let i = 0; i < n && this.repeater.dir !== 0; i++) if (!e.moveX(this.repeater.dir)) break;
    e.step(dt);
    this.flush();
    this.checkFinish();
    this.send(false);
  }

  private checkFinish(): void {
    const e = this.engine;
    const mode = this.setup.mode;
    if (mode === C.MODE_TIMED && e.time >= C.TIMED_SECONDS) this.finish();
    if (mode === C.MODE_RACE && e.lines >= C.RACE_LINES) this.finish();
  }

  private finish(): void {
    this.finished = true;
    this.stop();
    this.send(true, true);
  }

  // Passes on what the engine just did: sounds and sparks, gravel out, a co-op piece to the host.
  private flush(): void {
    const list = this.engine.drain();
    if (list.length === 0) return;
    for (const ev of list) {
      if (ev.t === 'clear' && ev.sent > 0 && this.setup.mode === C.MODE_VERSUS) this.sendAttack(ev.sent);
      if (ev.t === 'lock' && this.shared) this.link.lock(ev.kind, ev.cells);
    }
    if (this.shared) this.link.coop(list);
    this.link.events(list);
    if (list.some(isMajor)) this.send(true);
  }

  private sendAttack(n: number): void {
    const to = pickTarget(this.targetMode, this.setup.self, this.link.rivals(), this.chosen, this.rand);
    if (!to) return;
    this.target = to;
    this.link.attack(to, n);
  }

  private send(force: boolean, fin = false): void {
    const e = this.engine;
    const p = e.cur;
    const sig = `${p?.x},${p?.y},${p?.rot},${e.score},${e.pending()},${e.alive}`;
    const due = this.since >= 1 / C.BOARD_HZ && sig !== this.sig;
    const skip = force ? this.since < MIN_GAP : !due && this.since < C.BOARD_KEEPALIVE_S;
    if (skip && !fin) return;
    this.since = 0;
    this.sig = sig;
    this.link.board(snapshot(e, this.setup.rd, this.target, fin || this.finished, this.shared));
  }
}
