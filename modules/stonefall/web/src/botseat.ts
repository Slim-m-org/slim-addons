import { Bot } from './bot.ts';
import * as C from './consts.ts';
import { Engine } from './engine.ts';
import type { EngineEvent, EngineOpts } from './engine.ts';
import { snapshot } from './snapshot.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import type { BoardMsg } from './wire.ts';

const MIN_GAP = 0.12;

// Each bot gets its own stream of choices, so bots in one room do not play alike.
function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

// A bot's quarry, run on the host page, and when it last told everybody how it looks.
export class BotSeat {
  readonly engine: Engine;
  readonly bot: Bot;
  target = '';
  frozen = true;
  private since = 99;
  private sig = '';

  constructor(readonly id: string, level: number, opts: EngineOpts, rand = mulberry32(hashId(id) ^ (opts.seed + 17))) {
    this.engine = new Engine(opts);
    this.bot = new Bot(level, rand);
  }

  // Freezes a timed-mode bot once its clock is up; true on the step that does it.
  stopAtTime(): boolean {
    if (this.frozen || this.engine.time < C.TIMED_SECONDS) return false;
    this.frozen = true;
    return true;
  }

  get level(): number { return this.bot.level; }

  // Steps the bot and its quarry; returns what happened, for the host to route.
  step(dt: number, level: number): EngineEvent[] {
    if (this.frozen || !this.engine.alive) return [];
    if (!this.engine.opts.levelByLines) this.engine.level = level;
    this.bot.update(this.engine, dt);
    this.engine.step(dt);
    this.since += dt;
    return this.engine.drain();
  }

  // Throttled: a board goes out when it changed and its turn has come, and at least once a second.
  due(hz: number, force: boolean): boolean {
    const p = this.engine.cur;
    const sig = `${p?.x},${p?.y},${p?.rot},${this.engine.score},${this.engine.pending()},${this.engine.alive}`;
    const wait = force ? MIN_GAP : 1 / hz;
    if (this.since < wait || (!force && sig === this.sig && this.since < 1)) return false;
    this.since = 0;
    this.sig = sig;
    return true;
  }

  board(rd: number, shared: boolean, fin: boolean): BoardMsg {
    return snapshot(this.engine, rd, this.target, fin, shared);
  }
}
