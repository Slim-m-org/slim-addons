import { ALLIES, newMind, think } from './bots.ts';
import type { Mind } from './bots.ts';
import { STEP } from './consts.ts';
import { Sim } from './sim.ts';
import type { Ev } from './sim-types.ts';
import { frameOfSim } from './view.ts';
import type { Frame } from './view.ts';

// Two bots play the first map behind the start screen, so the page is never a blank board.
export class Demo {
  sim: Sim;
  private minds: Mind[] = [newMind(), newMind()];
  private acc = 0;
  private think = 0;
  private seed = 11;

  constructor() {
    this.sim = this.fresh();
  }

  private fresh(): Sim {
    const s = new Sim({ level: 0, diff: 0, endless: false, crew: 2, seed: this.seed++ }, [true, true]);
    s.buildT = 6;
    return s;
  }

  update(dt: number, events: (e: Ev[]) => void): void {
    this.acc += Math.min(dt, 0.1) * 2;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.think -= STEP;
      if (this.think <= 0) {
        this.think = 0.5;
        this.sim.players.forEach((_, i) => think(this.sim, i, ALLIES[i], this.minds[i]));
        if (this.sim.phase === 'build' && this.sim.wave > 0) this.sim.buildT = Math.min(this.sim.buildT, 4);
      }
      this.sim.step(STEP);
      if (this.sim.events.length) { events(this.sim.events); this.sim.events = []; }
      if (this.sim.over || this.sim.wave > 12) { this.sim = this.fresh(); this.minds = [newMind(), newMind()]; }
    }
  }

  frame(): Frame { return frameOfSim(this.sim, 1, 2, 0); }
}
