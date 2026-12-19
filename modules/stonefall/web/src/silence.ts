import * as C from './consts.ts';

// How long each page has been quiet. A hidden page keeps beating but says so, and counts as away after a short while.
export class Silence {
  private readonly quiet = new Map<string, number>();
  private readonly hidden = new Set<string>();

  // Any frame from a visible page.
  hear(id: string): void {
    this.quiet.set(id, 0);
    this.hidden.delete(id);
  }

  // A beat from a hidden page: it is there, but not playing.
  hide(id: string): void { this.hidden.add(id); }

  forget(id: string): void {
    this.quiet.delete(id);
    this.hidden.delete(id);
  }

  clear(): void {
    this.quiet.clear();
    this.hidden.clear();
  }

  // A page that has said nothing for a moment, as when somebody has just closed it.
  silent(id: string): boolean { return (this.quiet.get(id) ?? 0) >= C.HEARTBEAT_S * 1.5; }

  // How long a page may be quiet before it counts as away.
  after(id: string): number { return this.hidden.has(id) ? C.HIDDEN_AWAY : C.AWAY_QUIET; }

  // Advances the watched pages; returns those that have just gone quiet for long enough to be called away.
  tick(dt: number, watched: readonly string[]): string[] {
    const gone: string[] = [];
    for (const id of watched) {
      const before = this.quiet.get(id) ?? 0;
      this.quiet.set(id, before + dt);
      const limit = this.after(id);
      if (before < limit && before + dt >= limit) gone.push(id);
    }
    return gone;
  }
}
