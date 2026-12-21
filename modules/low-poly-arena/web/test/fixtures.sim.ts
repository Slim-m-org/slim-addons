import { SIM_DT } from '../src/consts.ts';
import type { Host } from '../src/host.ts';

export { bombHost, onTeam, run as runBomb, stand } from './bombmatch.ts';
export { FakeRoom } from './room.ts';
export { Hand, advance, run as runSurvival } from './survivalbot.ts';
export { playRun } from './nightsim.ts';

// Steps the host a fixed number of ticks, so a test never waits on the clock.
export function simSteps(h: Host, n: number, each?: (i: number) => void): void {
  for (let i = 0; i < n; i++) {
    each?.(i);
    h.step(SIM_DT);
  }
}

// Steps until the condition holds and says how many ticks it took; failing to get there in `maxSteps` is the test's failure.
export function until(h: Host, done: () => boolean, maxSteps: number): number {
  for (let i = 0; i < maxSteps; i++) {
    if (done()) return i;
    h.step(SIM_DT);
  }
  if (done()) return maxSteps;
  throw new Error(`not reached in ${maxSteps} steps`);
}
