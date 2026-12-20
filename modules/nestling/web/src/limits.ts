import { MSGS_PER_SEC, SYNC_GAP_MS } from './consts.ts';

// What the host allows one page: so many messages a second, and a full reply at most once a second.
export class Limits {
  private readonly budget = new Map<string, { at: number; n: number }>();
  private readonly replied = new Map<string, number>();

  allow(from: string, now: number): boolean {
    const b = this.budget.get(from);
    if (!b || now - b.at >= 1000) {
      this.budget.set(from, { at: now, n: 1 });
      return true;
    }
    b.n++;
    return b.n <= MSGS_PER_SEC;
  }

  // True when the page was answered less than a second ago; otherwise this counts as the answer.
  replyTooSoon(from: string, now: number, kind = 'sync'): boolean {
    const key = `${from}|${kind}`;
    const soon = now - (this.replied.get(key) ?? -1e9) < SYNC_GAP_MS;
    this.replied.set(key, now);
    return soon;
  }

  forget(id: string): void {
    this.budget.delete(id);
    for (const k of [...this.replied.keys()]) if (k.startsWith(`${id}|`)) this.replied.delete(k);
  }
}
