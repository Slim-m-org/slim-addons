// How many of each command a sender may have the host act on per second; a flood is dropped, never queued.
const BUDGET: Record<string, number> = { p: 40, u: 8, h: 10, set: 6, go: 3, again: 3, me: 4, away: 6, ping: 4 };

export class SenderLimits {
  private readonly seen = new Map<string, { at: number; n: number }>();

  allow(sender: string, kind: string, nowMs: number): boolean {
    const key = `${sender}|${kind}`;
    const row = this.seen.get(key);
    if (!row || nowMs - row.at >= 1000) {
      this.seen.set(key, { at: nowMs, n: 1 });
      return true;
    }
    row.n++;
    return row.n <= (BUDGET[kind] ?? 10);
  }

  forget(sender: string): void {
    for (const key of [...this.seen.keys()]) if (key.startsWith(`${sender}|`)) this.seen.delete(key);
  }
}
