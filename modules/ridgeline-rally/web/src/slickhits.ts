import { SLICK_R } from './kart.ts';
import type { Kart } from './kart.ts';
import type { SlickRec } from './wire.ts';

const SEEN_CAP = 64;
const FRESH_MS = 1400;
const OWN_DROP_MS = 2200;

// Which oil slicks this page has already spun on, so one slick spins a kart once.
export class SlickHits {
  readonly seen = new Map<number, number>();
  readonly hit = new Set<number>();

  ingest(slicks: readonly SlickRec[], now: number): void {
    for (const sl of slicks) if (!this.seen.has(sl.id)) this.seen.set(sl.id, now);
    while (this.seen.size > SEEN_CAP) this.seen.delete(this.seen.keys().next().value as number);
    // A host change restarts the ids, so a hit slick that is gone from the road must not hide the next one with its id.
    for (const id of this.hit) if (!slicks.some((sl) => sl.id === id)) this.hit.delete(id);
  }

  reset(): void {
    this.seen.clear();
    this.hit.clear();
  }

  // The slicks the kart is on now that it has not hit before; a slick the page just dropped itself is skipped.
  touched(slicks: readonly SlickRec[], k: Pick<Kart, 'x' | 'z'>, now: number, ownDropAt: number): number[] {
    const out: number[] = [];
    for (const s of slicks) {
      if (this.hit.has(s.id) || Math.hypot(s.x - k.x, s.z - k.z) > SLICK_R) continue;
      const fresh = now - (this.seen.get(s.id) ?? 0) < FRESH_MS;
      if (fresh && now - ownDropAt < OWN_DROP_MS) continue;
      this.hit.add(s.id);
      out.push(s.id);
    }
    return out;
  }
}
