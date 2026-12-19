import type { Driver } from './driver.ts';
import type { Fx } from './session.ts';
import { ITEM_SLICK, type EventMsg, type MetaMsg } from './wire.ts';

export interface EventHost {
  fx: Fx;
  meta(): MetaMsg | null;
  mySlot(): number;
  driver(): Driver;
  // Records this page's lap time and says whether it is a new best.
  lapDone(ms: number): boolean;
}

// Turns the host's race events into what this page shows and feels.
export class RaceEvents {
  constructor(private readonly host: EventHost) {}

  handle(e: EventMsg): void {
    const h = this.host;
    const slot = e.a[0];
    const mine = slot === h.mySlot();
    const who = h.meta()?.racers.find((r) => r.slot === slot);
    switch (e.e) {
      case 'pick': if (mine) h.fx.pick?.(e.a[1]); break;
      case 'use': if (!mine) h.fx.use?.(slot, e.a[1], false); break;
      case 'hit': this.onHit(e.a, mine); break;
      case 'boom': h.fx.boom?.(e.a[0], e.a[1], e.a[2]); break;
      case 'lap':
        if (mine) h.fx.lap?.(e.a[1], e.a[2], e.a[2] > 0 && h.lapDone(e.a[2]));
        break;
      case 'fin':
        if (mine) h.fx.finished?.(e.a[1], e.a[2]);
        else if (who) h.fx.someoneFinished?.(who.name, e.a[1]);
        break;
      default:
    }
  }

  // A slick is felt where this page drove over it; everything else the host decided, so this page takes the result.
  private onHit(a: number[], mine: boolean): void {
    const h = this.host;
    const kind = a[1];
    if (kind === ITEM_SLICK) {
      if (!mine) h.fx.hit?.(a[0], false, kind, 0, 0, '');
      return;
    }
    const by = h.meta()?.racers.find((r) => r.slot === a[5])?.name.replace(' (bot)', '') ?? '';
    if (mine && a[4] === 0) {
      h.driver().k.shieldT = 0;
      h.fx.shieldBlock?.();
    } else if (mine) {
      h.driver().struck();
    }
    if (a[4] === 1) h.fx.hit?.(a[0], mine, kind, a[2], a[3], by);
    else h.fx.boom?.(kind, a[2], a[3]);
  }
}
