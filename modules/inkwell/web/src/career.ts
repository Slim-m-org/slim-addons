import type { Net } from '../../../../web-shared/src/net.ts';
import { Stats, type Ranked, type SharedStore } from './stats.ts';
import { createStore } from '../../../../web-shared/src/store.js';
import type { SeenStore } from '../../../../web-shared/src/whatsnew.ts';

const REFRESH_MS = 30000;

// Joins the lifetime numbers, the server's storage and the leaderboard on the start screen.
export class Career {
  private readonly store: ReturnType<typeof createStore>;
  readonly stats: Stats;
  private readAt = -1e9;
  private reading = false;

  constructor(net: () => Net | null, private readonly show: (rows: Ranked[] | null) => void) {
    this.store = createStore((frame: unknown) => {
      const n = net();
      if (!n) throw new Error('offline');
      n.store(frame);
    });
    this.stats = new Stats(() => (this.store.limits?.shared ? (this.store.shared as unknown as SharedStore) : null));
  }

  // The player's own store once the server has answered with its limits.
  ownStore(): SeenStore | null {
    return this.store.limits ? (this.store as unknown as SeenStore) : null;
  }

  onFrame(frame: Record<string, unknown>): void {
    this.store.receive(frame);
    // The store is read again after a reconnect, in case somebody else has played on.
    if (frame.t === 'welcome') this.readAt = -1e9;
  }

  onDown(): void {
    this.store.closed();
  }

  save(nowMs: number, force = false): void {
    void this.stats.flush(nowMs, force).then((saved) => {
      if (saved) this.readAt = -1e9;
    });
  }

  // Called while the start screen is up.
  refresh(nowMs: number): void {
    if (this.reading || !this.store.limits || nowMs - this.readAt < REFRESH_MS) return;
    this.reading = true;
    this.readAt = nowMs;
    this.stats.board().then(this.show, () => undefined).finally(() => (this.reading = false));
  }
}
