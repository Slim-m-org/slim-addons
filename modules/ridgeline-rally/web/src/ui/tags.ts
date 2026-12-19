import { COLORS } from '../consts.ts';
import type { KartView } from '../kartviews.ts';
import { el, hex } from './dom.ts';

export interface Projected { x: number; y: number; d: number; behind: boolean }

const TAG_RANGE = 80;
const TAG_GAP_X = 110;
const TAG_GAP_Y = 26;

// A name over each nearby kart; tags that would sit on top of each other are skipped, the nearest kart wins.
export class NameTags {
  private readonly pool = new Map<number, HTMLElement>();

  constructor(private readonly root: HTMLElement, private readonly project: (x: number, y: number, z: number) => Projected) {}

  place(views: KartView[], on: boolean): void {
    const live = new Set<number>();
    if (on) {
      const shown: Array<{ x: number; y: number }> = [];
      const near: Array<{ v: KartView; p: Projected }> = [];
      for (const v of views) {
        if (v.me || !v.name) continue;
        const p = this.project(v.x, v.y + 2.6, v.z);
        if (!p.behind && p.d <= TAG_RANGE) near.push({ v, p });
      }
      near.sort((a, b) => a.p.d - b.p.d);
      for (const { v, p } of near) {
        if (shown.some((o) => Math.abs(o.x - p.x) < TAG_GAP_X && Math.abs(o.y - p.y) < TAG_GAP_Y)) continue;
        shown.push(p);
        live.add(v.slot);
        this.show(v, p);
      }
    }
    for (const [slot, t] of this.pool) {
      if (!live.has(slot)) {
        t.remove();
        this.pool.delete(slot);
      }
    }
  }

  private show(v: KartView, p: Projected): void {
    let t = this.pool.get(v.slot);
    if (!t) {
      t = el('div', 'ntag', '', this.root);
      this.pool.set(v.slot, t);
    }
    const label = v.name.replace(' (bot)', '');
    if (t.textContent !== label) t.textContent = label;
    t.style.borderBottomColor = hex(COLORS[v.color % COLORS.length]);
    t.style.opacity = String(Math.max(0.35, 1 - p.d / 90));
    t.style.transform = `translate(${p.x.toFixed(0)}px,${p.y.toFixed(0)}px) translate(-50%,-100%)`;
    t.style.left = '0';
    t.style.top = '0';
  }
}
