import { selfEffect } from './items.ts';
import type { Kart } from './kart.ts';
import { FLAG_DONE, ITEM_BITS, ITEM_MAX, ITEM_NONE, ITEM_SHIFT, ITEM_SLICK, type KartRec } from './wire.ts';

const PENDING_MS = 1500;

export interface ItemHost {
  racing(): boolean;
  rec(): KartRec | undefined;
  clock(): number;
  kart(): Kart;
  // Tells the effects and the host that the held item was used.
  fire(item: number): void;
}

// The held item as this page shows it: one use hides it until the host's next frame confirms it is gone.
export class ItemUse {
  private pending = { item: 0, at: -1e9 };
  slickAt = -1e9;

  constructor(private readonly h: ItemHost) {}

  reset(): void {
    this.pending = { item: 0, at: -1e9 };
  }

  held(): number {
    const rec = this.h.rec();
    const held = rec ? (rec.flags >> ITEM_SHIFT) & ITEM_BITS : 0;
    const item = held <= ITEM_MAX ? held : 0;
    if (item !== 0 && item === this.pending.item && this.h.clock() - this.pending.at < PENDING_MS) return 0;
    return item;
  }

  use(): void {
    if (!this.h.racing()) return;
    const item = this.held();
    if (item === ITEM_NONE || ((this.h.rec()?.flags ?? 0) & FLAG_DONE) !== 0) return;
    this.pending = { item, at: this.h.clock() };
    if (!selfEffect(item, this.h.kart()) && item === ITEM_SLICK) this.slickAt = this.h.clock();
    this.h.fire(item);
  }
}
