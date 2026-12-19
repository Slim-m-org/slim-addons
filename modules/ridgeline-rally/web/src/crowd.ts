import type { Track as Interp, Pose } from './interp.ts';

// Where every other kart is drawn right now; the sink is reused for each sample.
export function remotePoses(interps: ReadonlyMap<number, Interp>, mySlot: number, now: number, sink: Pose): Array<Pose & { slot: number }> {
  const out: Array<Pose & { slot: number }> = [];
  for (const [slot, t] of interps) {
    if (slot !== mySlot && t.sample(now, sink)) out.push({ slot, ...sink });
  }
  return out;
}
