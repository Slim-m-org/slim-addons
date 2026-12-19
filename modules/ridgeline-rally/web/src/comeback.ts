const ASK_AGAIN_MS = 1000;

// A page that was hidden or cut off holds an old copy of its kart: it takes the kart back only once the host has answered after the return.
export class Comeback {
  // The page was hidden since its kart was last in the room's hands.
  away = false;
  pending = false;
  private pingN = 0;
  // The first ping since the return: an answer to any later one proves the same.
  private since = 0;
  private askedAt = -1;
  private afterWelcome = false;

  constructor(private readonly ping: (n: number) => void) {}

  hid(): void { this.away = true; }

  // Frames that arrived on wake may be old, so only a ping answered by the host proves the kart is current.
  pend(): void {
    this.pending = true;
    this.since = this.pingN + 1;
    this.askedAt = -1;
    this.ping(++this.pingN);
  }

  // A welcome comes after the reconnect, so the first state frame after it is current.
  welcome(): void {
    this.afterWelcome = true;
    if (this.pending) this.ping(++this.pingN);
  }

  state(): void {
    if (this.afterWelcome) this.pending = false;
    this.afterWelcome = false;
  }

  pong(n: number): void {
    if (n >= this.since && n <= this.pingN) this.pending = false;
  }

  // Asks again every second, as one lost ping would otherwise keep the kart with the bot.
  waiting(now: number): boolean {
    if (this.pending && this.askedAt < 0) this.askedAt = now;
    if (this.pending && now - this.askedAt >= ASK_AGAIN_MS) {
      this.askedAt = now;
      this.ping(++this.pingN);
    }
    return this.pending;
  }

  seated(): void { this.away = false; }
}
