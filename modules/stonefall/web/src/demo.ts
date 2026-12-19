import { Bot } from './bot.ts';
import * as C from './consts.ts';
import { Engine } from './engine.ts';
import type { EngineEvent } from './engine.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

// A bot quietly playing behind the menus, so the start screen is not a blank field.
export class Demo {
  engine: Engine;
  private bot: Bot;
  private round = 0;
  private wait = 0;

  constructor(private readonly sink: (e: EngineEvent[]) => void) {
    this.engine = new Engine({ seed: 4, levelByLines: true, level: 1 });
    this.bot = new Bot(C.BOT_MEDIUM, mulberry32(9));
  }

  private fresh(): void {
    this.round++;
    this.engine = new Engine({ seed: 40 + this.round, levelByLines: true, level: 2 });
    this.bot = new Bot(C.BOT_MEDIUM, mulberry32(9 + this.round));
    this.wait = 0;
  }

  update(dt: number): void {
    if (!this.engine.alive) {
      this.wait += dt;
      if (this.wait > 2.2) this.fresh();
      return;
    }
    this.bot.update(this.engine, dt);
    this.engine.step(dt);
    this.sink(this.engine.drain());
  }
}
