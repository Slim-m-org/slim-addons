import { TEAM_DEFS } from './teamdefs.ts';
import type { RosterMsg, WorldMsg } from './wire.ts';

// What a page knows about teams: who is on which, and the score the host last sent.
export class TeamView {
  private readonly of = new Map<number, number>();
  scores: number[] = [0, 0];

  onRoster(r: RosterMsg): void {
    this.of.clear();
    const tm = r.tm;
    if (tm) r.s.forEach((e, i) => this.of.set(e.slot, tm[i] ?? 0));
    if (!tm) this.scores = [0, 0];
  }

  onWorld(w: WorldMsg): void {
    if (w.ts && this.of.size > 0) this.scores = [w.ts[0] ?? 0, w.ts[1] ?? 0];
  }

  get on(): boolean {
    return this.of.size > 0;
  }

  teamOf(slot: number): number {
    return this.of.get(slot) ?? -1;
  }

  allied(a: number, b: number): boolean {
    const t = this.teamOf(a);
    return a !== b && t >= 0 && t === this.teamOf(b);
  }

  // The team ahead on score, or -1 for level.
  leader(): number {
    return this.scores[0] === this.scores[1] ? -1 : this.scores[0] > this.scores[1] ? 0 : 1;
  }

  // Whether this player's team won the round that just ended, or undefined when it is not a team round.
  won(mySlot: number): boolean | undefined {
    if (!this.on) return undefined;
    const lead = this.leader();
    return lead >= 0 && this.teamOf(mySlot) === lead;
  }

  headline(): string {
    const lead = this.leader();
    return lead < 0 ? '' : `${TEAM_DEFS[lead].name} team`;
  }
}
