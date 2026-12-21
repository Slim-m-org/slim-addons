import { CamoLocker, type OwnStore } from './camolocker.ts';
import { careerPoints } from './camo.ts';
import type { Net } from '../../../../web-shared/src/net.ts';
import { Stats, type Ranked, type SharedStore } from './stats.ts';
import { NightLog, type NightRow, type NightStore } from './survival/nights.ts';
import { createStore } from '../../../../web-shared/src/store.js';
import type { SeenStore } from '../../../../web-shared/src/whatsnew.ts';

const REFRESH_MS = 30000;
const NIGHT_RETRY_MS = 5000;

// Joins the lifetime numbers, the server's storage and the leaderboard on the start screen.
export class Career {
  private readonly store: ReturnType<typeof createStore>;
  readonly stats: Stats;
  readonly camos: CamoLocker;
  readonly nights: NightLog;
  private readAt = -1e9;
  private triedAt = -1e9;
  private reading = false;

  constructor(net: () => Net | null, private readonly show: (rows: Ranked[] | null, nights: NightRow[]) => void, private readonly changed: () => void = () => undefined) {
    this.store = createStore((frame: unknown) => {
      const n = net();
      if (!n) throw new Error('offline');
      n.store(frame);
    });
    this.camos = new CamoLocker(() => (this.store.limits ? (this.store as unknown as OwnStore) : null), changed);
    this.stats = new Stats(() => (this.store.limits?.shared ? (this.store.shared as unknown as SharedStore) : null));
    this.nights = new NightLog(() => (this.store.limits?.shared ? (this.store.shared as unknown as NightStore) : null));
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
    this.sendNights();
    void this.stats.flush(nowMs, force).then((saved) => {
      if (saved) this.readAt = -1e9;
      this.changed();
    });
  }

  private sendNights(): void {
    void this.nights.flush().then((saved) => {
      if (saved) this.readAt = -1e9;
    });
  }

  // Kills that count toward the weapon camos, saved and not yet.
  points(): number {
    return careerPoints(this.stats.lifetime());
  }

  // Called while the start screen is up.
  refresh(nowMs: number): void {
    if (nowMs - this.triedAt > NIGHT_RETRY_MS) {
      this.triedAt = nowMs;
      this.sendNights();
    }
    if (this.reading || !this.store.limits || nowMs - this.readAt < REFRESH_MS) return;
    this.reading = true;
    this.readAt = nowMs;
    Promise.all([this.stats.board(), this.nights.board()]).then(([rows, nights]) => {
      this.show(rows, nights);
      this.changed();
    }, () => undefined).finally(() => (this.reading = false));
  }
}
