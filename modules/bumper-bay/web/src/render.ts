import * as C from './consts.ts';
import { Pond, drawBoat, drawFx, drawLabel, drawPad, drawPickup } from './draw.ts';
import type { Cam } from './draw.ts';
import { Fx } from './fx.ts';
import { drawHud } from './hud.ts';
import type { HudScene } from './hud.ts';
import { radiusOf, ringAt } from './sim.ts';
import type { Frame } from './view.ts';
import { PH_PLAYING, PH_ROUND_END } from './wire.ts';

export interface Scene extends HudScene {
  frame: Frame | null;
  t: number;
  dt: number;
}

// After a round the pond swells back to full size under the banner instead of staying a tiny puddle.
export function easedRing(frame: Pick<Frame, 'ph' | 'pt' | 'ring'>): number {
  if (frame.ph !== PH_ROUND_END) return frame.ring;
  const k = Math.min(1, Math.max(0, (frame.pt - 0.25) / 1.1));
  return frame.ring + (C.R0 - frame.ring) * k * k * (3 - 2 * k);
}

export class Renderer {
  readonly g: CanvasRenderingContext2D;
  private readonly pond = new Pond();
  w = 1;
  h = 1;
  dpr = 1;
  quality = 1;
  private ema = 1 / 60;
  private slow = 0;
  cam: Cam = { cx: 0, cy: 0, s: 10 };
  private target: Cam = { cx: 0, cy: 0, s: 10 };
  private reserve = { left: 0, right: 0, bottom: 0 };

  constructor(readonly canvas: HTMLCanvasElement, readonly fx: Fx) {
    this.g = canvas.getContext('2d')!;
  }

  resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1) * this.quality;
    this.w = Math.max(200, window.innerWidth);
    this.h = Math.max(200, window.innerHeight);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.layout();
    this.cam = { ...this.target };
  }

  // Draws fewer pixels when frames keep taking too long, and gets them back when there is room.
  adapt(dt: number): void {
    this.ema = this.ema * 0.95 + Math.min(dt, 0.2) * 0.05;
    this.slow += dt;
    if (this.slow < 2) return;
    this.slow = 0;
    if (this.ema > 0.034 && this.quality * 0.8 >= 0.5) this.setQuality(this.quality * 0.8);
    else if (this.ema < 0.019 && this.quality < 1) this.setQuality(Math.min(1, this.quality * 1.15));
  }

  private setQuality(q: number): void {
    this.quality = q;
    this.resize();
  }

  // Panels over the pond shove it aside, so the lobby never hides the boats.
  setReserve(left: number, right: number, bottom: number): void {
    if (left === this.reserve.left && right === this.reserve.right && bottom === this.reserve.bottom) return;
    this.reserve = { left, right, bottom };
    this.layout();
  }

  private layout(): void {
    const topHud = this.w < 520 ? 120 : this.h < 520 ? 56 : 112;
    const bottomHud = (this.w < 520 ? 52 : 70) + this.reserve.bottom;
    const wide = this.w - this.reserve.right - this.reserve.left;
    const room = Math.min(wide - 4, this.h - topHud - bottomHud);
    const s = room / (2 * (C.R0 + (this.w < 520 ? 1.55 : 1.9)));
    this.target = { cx: this.reserve.left + wide / 2, cy: topHud + (this.h - topHud - bottomHud) / 2 + (this.w < 520 ? 6 : 0), s };
  }

  private ease(dt: number): void {
    const k = 1 - Math.exp(-dt * 9);
    const c = this.cam;
    const t = this.target;
    c.cx += (t.cx - c.cx) * k;
    c.cy += (t.cy - c.cy) * k;
    c.s += (t.s - c.s) * k;
  }

  worldToScreen(x: number, y: number): [number, number] {
    return [this.cam.cx + x * this.cam.s, this.cam.cy + y * this.cam.s];
  }

  render(sc: Scene): void {
    const g = this.g;
    const { w, h } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    this.ease(sc.dt);
    const frame = sc.frame;
    const cam = this.cam;
    const [ox, oy] = this.fx.shakeOffset(sc.t);
    g.save();
    g.translate(ox, oy);
    const ring = frame ? easedRing(frame) : C.R0;
    const playing = !!frame && frame.ph === PH_PLAYING;
    const shrinking = playing && frame.simT > C.SHRINK_DELAY;
    const ahead = playing ? ringAt(frame.simT + 5) : 0;
    this.pond.draw(g, cam, ring, sc.t, shrinking, ahead);
    if (frame) {
      for (const p of frame.pads) drawPad(g, cam, p, sc.t);
      for (const k of frame.pickups) drawPickup(g, cam, k, sc.t);
      drawFx(g, cam, this.fx, true);
      const boats = [...frame.boats].sort((a, b) => a.y - b.y);
      for (const b of boats) {
        if (b.alive) this.fx.trail(b.slot, b.x, b.y, b.vx, b.vy, sc.dt);
        drawBoat(g, cam, b, this.fx, sc.t, b.slot === sc.me);
      }
      this.labels(g, boats, sc);
    } else drawFx(g, cam, this.fx, true);
    drawFx(g, cam, this.fx, false);
    this.floaters(g, sc);
    g.restore();
    if (this.fx.flash > 0.01) {
      g.fillStyle = `rgba(255,255,255,${this.fx.flash})`;
      g.fillRect(0, 0, w, h);
    }
    drawHud(g, w, h, sc, frame, this.fx.feed);
  }

  private labels(g: CanvasRenderingContext2D, boats: Frame['boats'], sc: Scene): void {
    const px = Math.max(11, Math.min(17, this.cam.s * 0.62));
    for (const b of boats) {
      if (!b.alive) continue;
      const m = sc.members.find((q) => q.slot === b.slot);
      if (!m) continue;
      const [x, y] = this.worldToScreen(b.x, b.y);
      const rad = radiusOf(b) * this.cam.s;
      const mine = b.slot === sc.me;
      drawLabel(g, m.name.slice(0, 12), x, y + rad * (mine ? 1.95 : 1.55) + px * 0.3, px, mine ? '#ffffff' : '#d8ecff', mine ? 1 : 0.92);
      if (b.heavy > 0) drawLabel(g, `${Math.ceil(b.heavy)}`, x, y - rad * 1.45, px * 0.85, '#d3dbea');
    }
  }

  private floaters(g: CanvasRenderingContext2D, sc: Scene): void {
    const px = Math.max(12, Math.min(18, this.cam.s * 0.7));
    for (const t of this.fx.texts) {
      const [x, y] = this.worldToScreen(t.x, t.y);
      const k = t.life / t.max;
      drawLabel(g, t.text, x, y, px * t.size, t.color, Math.min(1, k * 2.2));
    }
    void sc;
  }
}
