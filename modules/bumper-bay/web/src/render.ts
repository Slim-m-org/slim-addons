import { arenaById } from './arena.ts';
import type { Arena } from './arena.ts';
import * as C from './consts.ts';
import { LIFT, drawBoat, drawFx, drawLabel } from './draw.ts';
import type { Cam } from './draw.ts';
import { drawArena } from './draw_arena.ts';
import { drawGround } from './draw_ground.ts';
import { computeLayout, declutter } from './layout.ts';
import type { Layout } from './layout.ts';
import { drawHill, drawRaftMark, raftColor, raftHolder } from './draw_hill.ts';
import { drawPad, drawPickup, pickupScale } from './draw_items.ts';
import { backedBy } from './hud_notes.ts';
import { Fx } from './fx.ts';
import { drawHud } from './hud.ts';
import type { HudScene } from './hud.ts';
import { radiusOf, ringSchedule } from './sim.ts';
import type { Frame } from './view.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import { PH_COUNTDOWN, PH_LOBBY, PH_PLAYING, PH_ROUND_END } from './wire.ts';

export interface Scene extends HudScene {
  frame: Frame | null;
  t: number;
  dt: number;
  arena: number;
  mod: number;
  mode: number;
}

// After a round the pond swells back to full size under the banner instead of staying a tiny puddle.
export function easedRing(frame: Pick<Frame, 'ph' | 'pt' | 'ring'>, swells = true): number {
  if (frame.ph !== PH_ROUND_END || !swells) return frame.ring;
  const k = Math.min(1, Math.max(0, (frame.pt - 0.25) / 1.1));
  return frame.ring + (C.R0 - frame.ring) * k * k * (3 - 2 * k);
}

export class Renderer {
  readonly g: CanvasRenderingContext2D;
  private half: [number, number] = [C.R0 + 1.9, C.R0 + 1.9];
  private arena: Arena = arenaById(0);
  w = 1;
  h = 1;
  dpr = 1;
  quality = 1;
  private ema = 1 / 60;
  private slow = 0;
  cam: Cam = { cx: 0, cy: 0, s: 10 };
  private target: Cam = { cx: 0, cy: 0, s: 10 };
  private lay: Layout = computeLayout({ w: 400, h: 400, touch: false, half: [16.9, 16.9], reserve: { left: 0, right: 0, bottom: 0 }, hud: false, rows: 0 });
  private reserve = { left: 0, right: 0, bottom: 0 };

  constructor(readonly canvas: HTMLCanvasElement, readonly fx: Fx) {
    this.g = canvas.getContext('2d')!;
  }

  resize(): void {
    this.dpr = Math.min(2, globalThis.devicePixelRatio || 1) * this.quality;
    this.w = Math.max(200, globalThis.innerWidth);
    this.h = Math.max(200, globalThis.innerHeight);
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

  private layout(sc?: Pick<Scene, 'touch' | 'phase' | 'members'>): void {
    const hud = !!sc && sc.phase !== PH_LOBBY;
    const rows = sc ? sc.members.filter((m) => !m.late).length : 0;
    this.lay = computeLayout({ w: this.w, h: this.h, touch: sc?.touch ?? false, half: this.half, reserve: this.reserve, hud, rows });
    this.target = this.lay.cam;
  }

  private ease(dt: number): void {
    const k = 1 - Math.exp(-dt * 9);
    const c = this.cam;
    const t = this.target;
    c.cx += (t.cx - c.cx) * k;
    c.cy += (t.cy - c.cy) * k;
    c.s += (t.s - c.s) * k;
  }

  // The camera frames whichever arena is in play, so a wide river fills a wide screen.
  setArena(arena: Arena): void {
    if (arena === this.arena) return;
    this.arena = arena;
    this.half = arena.half;
  }

  get rotated(): boolean { return this.lay.rot; }

  get layoutNow(): Layout { return this.lay; }

  get arenaNow(): Arena { return this.arena; }

  worldToScreen(x: number, y: number): [number, number] {
    const [rx, ry] = this.lay.rot ? [-y, x] : [x, y];
    return [this.cam.cx + rx * this.cam.s, this.cam.cy + ry * this.cam.s];
  }

  render(sc: Scene): void {
    const g = this.g;
    const { w, h } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    this.setArena(arenaById(sc.arena));
    const was = this.lay.rot;
    this.layout(sc);
    if (was !== this.lay.rot) this.cam = { ...this.target };
    this.ease(sc.dt);
    const frame = sc.frame;
    const cam = this.cam;
    drawGround(g, cam, w, h);
    const [ox, oy] = this.fx.shakeOffset(sc.t);
    const punch = this.lay.rot ? [-this.fx.punchY, this.fx.punchX] : [this.fx.punchX, this.fx.punchY];
    g.save();
    g.translate(ox + punch[0], oy + punch[1]);
    const zoom = 1 + this.fx.zoom * 0.03;
    g.translate(cam.cx, cam.cy);
    g.scale(zoom, zoom);
    if (this.lay.rot) g.rotate(Math.PI / 2);
    g.translate(-cam.cx, -cam.cy);
    this.world(g, sc, frame, cam);
    g.restore();
    this.overlay(g, sc, frame);
    if (this.fx.flash > 0.01) {
      g.fillStyle = `rgba(255,255,255,${this.fx.flash})`;
      g.fillRect(0, 0, w, h);
    }
    drawHud(g, this.lay, sc, frame, this.fx.feed);
  }

  private world(g: CanvasRenderingContext2D, sc: Scene, frame: Frame | null, cam: Cam): void {
    const ring = frame ? easedRing(frame, !this.arena.noSwell) : C.R0;
    const playing = !!frame && frame.ph === PH_PLAYING;
    const simT = frame?.simT ?? 0;
    const ahead = playing ? ringSchedule(this.arena, sc.mode, sc.mod, simT + 5) : 0;
    const shrinking = playing && ring < C.R0 - 0.2 && ahead < ring - 0.05;
    drawArena(g, cam, { arena: this.arena, ring, ahead, simT, t: sc.t, shrinking, mod: sc.mod });
    if (frame) {
      if (frame.hill) drawHill(g, cam, frame, sc.t);
      for (const p of frame.pads) drawPad(g, cam, p, sc.t);
      const mine = frame.boats.find((b) => b.slot === sc.me);
      for (const k of frame.pickups) drawPickup(g, cam, k, { t: sc.t, big: sc.touch, near: !!mine && mine.alive && Math.hypot(mine.x - k.x, mine.y - k.y) < 7 });
      drawFx(g, cam, this.fx, true);
      const boats = [...frame.boats].sort((a, b) => a.y - b.y);
      const beacon = frame.ph === PH_COUNTDOWN ? 1 : frame.ph === PH_PLAYING ? Math.max(0, 1 - simT / 4) : 0;
      for (const b of boats) {
        if (b.alive) this.fx.trail(b.slot, b.x, b.y, b.vx, b.vy, sc.dt);
        const team = sc.members.find((m) => m.slot === b.slot)?.team ?? -1;
        drawBoat(g, cam, b, this.fx, sc.t, { mine: b.slot === sc.me, mod: sc.mod, team, beacon });
      }
    } else drawFx(g, cam, this.fx, true);
    drawFx(g, cam, this.fx, false);
  }

  // Names and floating words are drawn upright in screen space, even when the arena is turned.
  private overlay(g: CanvasRenderingContext2D, sc: Scene, frame: Frame | null): void {
    if (frame) {
      this.labels(g, frame.boats, sc);
      this.pickupNames(g, frame, sc);
      this.raftMark(g, frame, sc);
    }
    this.floaters(g, sc);
  }

  private labels(g: CanvasRenderingContext2D, boats: Frame['boats'], sc: Scene): void {
    const px = Math.max(11, Math.min(17, this.cam.s * 0.62));
    const tags: Array<{ x: number; y: number; w: number; h: number; keep: boolean; text: string; mine: boolean; heavy: number }> = [];
    for (const b of boats) {
      if (!b.alive) continue;
      const m = sc.members.find((q) => q.slot === b.slot);
      if (!m) continue;
      const [x, y] = this.worldToScreen(b.x, b.y);
      const rad = radiusOf(b, sc.mod) * this.cam.s;
      const mine = b.slot === sc.me;
      const text = cut(m.name, 12);
      const tw = text.length * px * 0.62;
      const ty = y - b.z * this.cam.s * LIFT + rad * (mine ? 1.95 : 1.55) + px * 0.3;
      tags.push({ x: x - tw / 2, y: ty - px / 2, w: tw, h: px, keep: mine, text, mine, heavy: b.heavy });
      const top = y - b.z * this.cam.s * LIFT - rad * 1.45;
      if (b.heavy > 0) drawLabel(g, `${Math.ceil(b.heavy)}`, x, top, px * 0.85, '#d3dbea');
      this.flags(g, sc, b.slot, x, top - (b.heavy > 0 ? px : 0));
    }
    declutter(tags, px * 0.9);
    for (const t of tags) drawLabel(g, t.text, t.x + t.w / 2, t.y + px / 2, px, t.mine ? '#ffffff' : '#d8ecff', t.mine ? 1 : 0.92);
  }

  // A small pennant for each person who is backing this boat from the water.
  private flags(g: CanvasRenderingContext2D, sc: Scene, slot: number, x: number, y: number): void {
    const backs = sc.st?.bk;
    if (!backs || sc.phase !== PH_PLAYING) return;
    const who = backedBy(sc.members, backs, slot).slice(0, 4);
    const h = Math.max(18, Math.min(28, this.cam.s * 1.05));
    const gap = h * 0.85;
    who.forEach((m, i) => {
      const fx = x + (i - (who.length - 1) / 2) * gap;
      const mine = m.slot === sc.me;
      if (mine) this.pickRing(g, sc, slot, m.slot);
      g.save();
      g.lineJoin = 'round';
      g.fillStyle = C.COLORS[m.slot] ?? '#fff';
      g.beginPath();
      g.moveTo(fx - h * 0.3, y + h * 0.15);
      g.lineTo(fx - h * 0.3, y - h * 0.95);
      g.lineTo(fx + h * 0.4, y - h * 0.62);
      g.lineTo(fx - h * 0.3, y - h * 0.3);
      g.strokeStyle = 'rgba(10,20,24,0.9)';
      g.lineWidth = mine ? 5 : 3.4;
      g.stroke();
      if (mine) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke(); }
      g.fill();
      g.restore();
    });
  }

  // A ring in your colour around the boat you back, so it is easy to find in a crowd.
  private pickRing(g: CanvasRenderingContext2D, sc: Scene, slot: number, me: number): void {
    const b = sc.frame?.boats.find((q) => q.slot === slot);
    if (!b) return;
    const [x, y] = this.worldToScreen(b.x, b.y);
    const r = radiusOf(b, sc.mod) * this.cam.s * 1.35;
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(10,20,24,0.8)';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = C.COLORS[me] ?? '#fff';
    g.lineWidth = 3;
    g.setLineDash([7, 6]);
    g.lineDashOffset = this.fx.shakeScale > 0 ? -sc.t * 18 : 0;
    g.stroke();
    g.restore();
  }

  // The boat under a screen point that someone out may back, or -1.
  boatAt(frame: Frame | null, me: number, mod: number, px: number, py: number): number {
    let best = -1;
    let bd = Infinity;
    for (const b of frame?.boats ?? []) {
      if (!b.alive || b.slot === me) continue;
      const [x, y] = this.worldToScreen(b.x, b.y);
      const d = Math.hypot(x - px, y - py);
      const reach = Math.max(radiusOf(b, mod) * this.cam.s * 1.5, 30);
      if (d < reach && d < bd) { bd = d; best = b.slot; }
    }
    return best;
  }

  // A short name by each pickup when it appears, or whenever your boat is close.
  private pickupNames(g: CanvasRenderingContext2D, frame: Frame, sc: Scene): void {
    const mine = frame.boats.find((b) => b.slot === sc.me);
    const px = Math.max(11, Math.min(15, this.cam.s * 0.55));
    for (const k of frame.pickups) {
      const near = !!mine && mine.alive && Math.hypot(mine.x - k.x, mine.y - k.y) < 7;
      if (k.age > 4 && !near) continue;
      const [x, y] = this.worldToScreen(k.x, k.y);
      const r = C.PICKUP_R * this.cam.s * pickupScale(sc.touch);
      drawLabel(g, C.PICK_NAMES[k.kind] ?? '', x, y + r * 1.9, px, '#fff3a8', near || k.age < 3.2 ? 1 : Math.max(0, 4 - k.age) / 0.8);
    }
  }

  // The raft is named while the first round is young, and an arrow points to it whenever it is off screen.
  private raftMark(g: CanvasRenderingContext2D, frame: Frame, sc: Scene): void {
    if (!frame.hill) return;
    const [x, y] = this.worldToScreen(frame.hill[0], frame.hill[1]);
    const label = sc.hint && frame.simT < 12 ? 'Hold the raft alone' : '';
    drawRaftMark(g, { x, y, r: C.HILL_R * this.cam.s, color: raftColor(raftHolder(frame)) }, this.w, this.h, label);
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
