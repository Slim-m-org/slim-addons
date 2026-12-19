import { POINTS } from './consts.ts';
import type { RacerMeta } from './wire.ts';

export interface Tally { id: string; name: string; pts: number; wins: number; races: number }

// Points over the races this page has watched finish, so a room can play a small championship.
export class Championship {
  readonly tally = new Map<string, Tally>();
  races = 0;

  score(racers: readonly RacerMeta[]): void {
    if (!racers.some((r) => !r.bot && r.finishMs >= 0)) return;
    this.races++;
    for (const r of racers) {
      if (r.bot) continue;
      const row = this.tally.get(r.name) ?? { id: r.id, name: r.name, pts: 0, wins: 0, races: 0 };
      row.id = r.id;
      row.races++;
      if (r.finishMs >= 0) row.pts += POINTS[r.place - 1] ?? 0;
      if (r.place === 1 && r.finishMs >= 0) row.wins++;
      this.tally.set(r.name, row);
    }
  }

  // The room's points table among the names still in the room, best first.
  table(present: readonly string[]): Tally[] {
    return [...this.tally.values()].filter((t) => present.includes(t.name)).sort((a, b) => b.pts - a.pts || b.wins - a.wins);
  }
}
