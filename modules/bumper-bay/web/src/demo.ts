import { newMind, thinkBot } from './bots.ts';
import type { BotMind } from './bots.ts';
import { HILL_GOAL, STEP } from './consts.ts';
import { Sim } from './sim.ts';
import type { Input } from './sim.ts';
import type { Frame } from './view.ts';
import { PH_LOBBY } from './wire.ts';

// A pond of bots bumping about for the start screen to sit over.
export class Demo {
  readonly sim = new Sim(11);
  private minds: BotMind[] = [];
  private acc = 0;

  constructor(readonly count = 5) {
    this.sim.lobby = true;
    this.sim.place(Array.from({ length: count }, (_, i) => i));
    this.minds = Array.from({ length: count }, (_, i) => newMind(40 + i, 0.55 + i * 0.07));
  }

  update(dt: number, ev: (e: number[][]) => void): void {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      const inputs: Array<Input | null> = new Array(8).fill(null);
      this.minds.forEach((m, i) => {
        const b = this.sim.boats[i];
        if (b) inputs[i] = thinkBot(this.sim, b, m, STEP);
      });
      this.sim.step(STEP, inputs);
      if (this.sim.events.length) { ev(this.sim.events); this.sim.events = []; }
    }
  }

  frame(): Frame {
    const s = this.sim;
    return { boats: s.boats.filter((b): b is NonNullable<typeof b> => b !== null), ring: s.ring, pickups: [], pads: [], ph: PH_LOBBY, pt: 0, simT: 0, hill: null, hillScore: [], hillGoal: HILL_GOAL };
  }
}
