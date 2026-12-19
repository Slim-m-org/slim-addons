import { COLS, ROWS } from './consts.ts';
import { ENEMIES, statsOf } from './content.ts';
import { INK, blob, jit, pen, plushie, poly, stroke } from './draw-kit.ts';
import { MAP_UNIT, background } from './draw-map.ts';
import { drawEnemy } from './draw-enemies.ts';
import { drawTower } from './draw-towers.ts';
import { drawSpotHint } from './hint.ts';
import type { Fx } from './fx.ts';
import type { Frame } from './view.ts';

export interface Placing { kind: number; cx: number; cy: number; ok: boolean }
export interface Scene {
  frame: Frame | null;
  level: number;
  t: number;
  fx: Fx;
  colors: string[];
  selected: number;
  placing: Placing | null;
  hover: [number, number] | null;
  hint: [number, number] | null;
  cursor: [number, number] | null;
  lives: number;
  maxLives: number;
}

export class Renderer {
  cs = 40;
  ox = 0;
  oy = 0;
  rotated = false;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private rect = { x: 0, y: 0, w: 0, h: 0 };
  private readonly c: CanvasRenderingContext2D;
  private bg = '#0f1113';

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!;
  }

  resize(): void {
    this.dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    this.w = globalThis.innerWidth;
    this.h = globalThis.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.bg = getComputedStyle(document.documentElement).getPropertyValue('--surface-sunken').trim() || '#0f1113';
    this.layout();
  }

  setRect(x: number, y: number, w: number, h: number): void {
    this.rect = { x, y, w, h };
    this.layout();
  }

  private layout(): void {
    const { x, y, w, h } = this.rect;
    this.rotated = h > w * 1.12;
    const cols = this.rotated ? ROWS : COLS;
    const rows = this.rotated ? COLS : ROWS;
    // Spare room on every side so the spawn gate and the server at the road ends are not cut off.
    this.cs = Math.max(8, Math.min(w / (cols + 1), h / (rows + 1)));
    this.ox = x + (w - cols * this.cs) / 2;
    this.oy = y + (h - rows * this.cs) / 2;
  }

  toScreen(wx: number, wy: number): [number, number] {
    return this.rotated ? [this.ox + (ROWS - wy) * this.cs, this.oy + wx * this.cs] : [this.ox + wx * this.cs, this.oy + wy * this.cs];
  }

  toWorld(sx: number, sy: number): [number, number] {
    return this.rotated ? [(sy - this.oy) / this.cs, ROWS - (sx - this.ox) / this.cs] : [(sx - this.ox) / this.cs, (sy - this.oy) / this.cs];
  }

  cellAt(sx: number, sy: number): [number, number] | null {
    const [wx, wy] = this.toWorld(sx, sy);
    const cx = Math.floor(wx);
    const cy = Math.floor(wy);
    return cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS ? [cx, cy] : null;
  }

  private sprite(x: number, y: number, fn: () => void): void {
    const [sx, sy] = this.toScreen(x, y);
    this.c.save();
    this.c.translate(sx, sy);
    this.c.scale(this.cs, this.cs);
    pen(this.c);
    fn();
    this.c.restore();
  }

  render(sc: Scene): void {
    const c = this.c;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = this.bg;
    c.fillRect(0, 0, this.w, this.h);
    if (this.rect.w < 20) return;
    c.save();
    const sh = sc.fx.shakePx;
    if (sh > 0) c.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    this.map(sc.level);
    this.patches(sc);
    this.mines(sc);
    this.auras(sc);
    this.rangeRings(sc);
    this.actors(sc);
    this.shots(sc);
    this.overlay(sc);
    c.restore();
    this.banner(sc);
  }

  private map(level: number): void {
    const c = this.c;
    const bgc = background(level);
    c.save();
    c.translate(this.ox, this.oy);
    if (this.rotated) {
      c.translate(ROWS * this.cs, 0);
      c.rotate(Math.PI / 2);
    }
    const k = this.cs / MAP_UNIT;
    c.scale(k, k);
    c.drawImage(bgc, 0, 0);
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,0.35)';
    c.lineWidth = 2;
    const cols = this.rotated ? ROWS : COLS;
    const rows = this.rotated ? COLS : ROWS;
    c.strokeRect(this.ox, this.oy, cols * this.cs, rows * this.cs);
  }

  private cracks(sc: Scene): void {
    for (const w of sc.fx.charges) {
      const u = w.t / 0.25;
      this.sprite(w.x, w.y, () => {
        const c = this.c;
        c.globalAlpha = 0.35 + 0.5 * u;
        c.setLineDash([0.18, 0.12]);
        c.beginPath();
        c.ellipse(0, 0, w.r * (1 - 0.55 * u), w.r * (1 - 0.55 * u) * 0.8, 0, 0, Math.PI * 2);
        c.strokeStyle = '#e0b43a';
        c.lineWidth = 0.07;
        c.stroke();
        c.setLineDash([]);
        c.globalAlpha = 1;
      });
    }
    for (const k of sc.fx.cracks) {
      const u = Math.min(1, k.t / 0.16);
      const fade = k.t < 0.9 ? 1 : Math.max(0, 1 - (k.t - 0.9) / 0.7);
      const reach = Math.min(1.5, k.r * 0.42);
      this.sprite(k.x, k.y, () => {
        const c = this.c;
        c.globalAlpha = fade;
        blob(c, 0, 0, reach * 0.8 * u, reach * 0.8 * u * 0.8, 'rgba(70,52,34,0.22)', 0, false);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + jit(k.seed, i, 0.3);
          const len = reach * u * (0.55 + 0.45 * (0.5 + jit(k.seed, 20 + i, 0.5)));
          const left: number[] = [];
          const right: number[] = [];
          for (let j = 0; j <= 4; j++) {
            const f = j / 4;
            const ang = a + jit(k.seed, 40 + i * 5 + j, 0.35);
            const px = Math.cos(ang) * len * f;
            const py = Math.sin(ang) * len * f * 0.8;
            const half = 0.06 * (1 - f);
            left.push(px - Math.sin(ang) * half, py + Math.cos(ang) * half);
            right.unshift(px + Math.sin(ang) * half, py - Math.cos(ang) * half);
          }
          const pts = [...left];
          for (let j = 0; j < right.length; j += 2) pts.push(right[j], right[j + 1]);
          poly(c, pts, '#2a2018');
        }
        c.globalAlpha = 1;
        if (k.t < 0.16) {
          const f = 1 - k.t / 0.16;
          blob(c, 0, 0, k.r * 0.55 * (0.4 + 0.6 * u), k.r * 0.55 * (0.4 + 0.6 * u) * 0.8, `rgba(255,246,214,${(0.75 * f).toFixed(2)})`, 0, false);
        }
      });
    }
  }

  private patches(sc: Scene): void {
    this.cracks(sc);
    for (const p of sc.fx.patches) {
      const left = 1 - p.t / p.dur;
      this.sprite(p.x, p.y, () => {
        const c = this.c;
        c.globalAlpha = Math.min(1, left * 3) * 0.85;
        if (p.kind === 'plush') {
          blob(c, 0, 0, p.r * 0.85, p.r * 0.7, 'rgba(241,231,208,0.35)', 3);
          plushie(c, p.variant === 1, 1.35);
        } else {
          blob(c, 0, 0, p.r, p.r * 0.8, 'rgba(212,85,63,0.28)', 7);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + sc.t;
            const fx = Math.cos(a) * p.r * 0.5;
            const fy = Math.sin(a) * p.r * 0.35;
            const h = 0.2 + Math.abs(Math.sin(sc.t * 7 + i)) * 0.14;
            poly(c, [fx - 0.07, fy, fx, fy - h, fx + 0.07, fy], i % 2 ? '#e0a63a' : '#d4553f');
          }
        }
        c.globalAlpha = 1;
      });
    }
  }

  private mines(sc: Scene): void {
    for (const m of sc.fx.mines.values()) {
      this.sprite(m.x, m.y, () => {
        const c = this.c;
        blob(c, 0, 0.04, 0.12, 0.08, '#3b3b44', 2);
        stroke(c, [0, -0.02, 0.04, -0.1], 0.03);
        blob(c, 0.04, -0.12, 0.03 + (Math.sin(sc.t * 6 + m.x) > 0.5 ? 0.012 : 0), 0.03, '#d4553f', 3, false);
      });
    }
  }

  private auras(sc: Scene): void {
    const f = sc.frame;
    if (!f) return;
    for (const t of f.towers) {
      if (t[2] !== 0) continue;
      const st = statsOf(0, t[5], t[6]);
      this.sprite(t[3] + 0.5, t[4] + 0.5, () => {
        const c = this.c;
        const wob = 1 + Math.sin(sc.t * 2 + t[0]) * 0.03;
        c.beginPath();
        for (let i = 0; i <= 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          const r = st.range * wob * (1 + Math.sin(a * 5 + sc.t * 1.5) * 0.05);
          if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.closePath();
        c.fillStyle = `rgba(120,170,70,${0.16 + t[5] * 0.03})`;
        c.fill();
        c.strokeStyle = 'rgba(100,150,60,0.55)';
        c.lineWidth = 0.025;
        c.setLineDash([0.08, 0.07]);
        c.stroke();
        c.setLineDash([]);
        for (let i = 0; i < 5 + t[5] * 2; i++) {
          const ph = (sc.t * 0.35 + i * 0.19) % 1;
          const a = i * 2.4 + t[0];
          const r = st.range * (0.3 + 0.6 * ((i * 0.37) % 1));
          c.beginPath();
          c.arc(Math.cos(a) * r, Math.sin(a) * r * 0.9 - ph * 0.4, 0.03 + (i % 3) * 0.012, 0, 7);
          c.fillStyle = `rgba(160,210,90,${0.7 * (1 - ph)})`;
          c.fill();
        }
      });
    }
  }

  private rangeRings(sc: Scene): void {
    const f = sc.frame;
    const ring = (x: number, y: number, r: number, color: string): void => {
      this.sprite(x, y, () => {
        const c = this.c;
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.fillStyle = color.replace('1)', '0.12)');
        c.fill();
        c.strokeStyle = color;
        c.lineWidth = 0.03;
        c.setLineDash([0.1, 0.08]);
        c.stroke();
        c.setLineDash([]);
      });
    };
    const sel = f?.towers.find((t) => t[0] === sc.selected);
    if (sel) {
      const st = statsOf(sel[2], sel[5], sel[6]);
      ring(sel[3] + 0.5, sel[4] + 0.5, st.range, 'rgba(88,180,216,1)');
    }
    const p = sc.placing;
    if (p) ring(p.cx + 0.5, p.cy + 0.5, statsOf(p.kind, 0, 0).range, p.ok ? 'rgba(88,180,216,1)' : 'rgba(212,85,63,1)');
  }

  private actors(sc: Scene): void {
    const f = sc.frame;
    const list: Array<{ y: number; draw: () => void }> = [];
    const p = sc.placing;
    if (f) {
      for (const t of f.towers) {
        list.push({ y: this.rotated ? t[3] : t[4], draw: () => this.tower(sc, t) });
      }
      for (const e of f.enemies) list.push({ y: this.rotated ? e.x : e.y, draw: () => this.enemy(sc, e) });
    }
    if (p) list.push({ y: 99, draw: () => this.sprite(p.cx + 0.5, p.cy + 0.5, () => { this.c.globalAlpha = 0.7; drawTower(this.c, p.kind, { a: 0, b: 0, t: sc.t, act: 0, color: '#fff' }); this.c.globalAlpha = 1; }) });
    list.sort((a, b) => a.y - b.y);
    for (const l of list) l.draw();
    if (sc.hint && !p) this.sprite(sc.hint[0] + 0.5, sc.hint[1] + 0.5, () => drawSpotHint(this.c, sc.t));
    if (sc.hover && !p) this.cellMark(sc.hover[0], sc.hover[1]);
    if (sc.cursor) this.cursorMark(sc.cursor[0], sc.cursor[1]);
    if (f) this.stacks(f.enemies);
  }

  // Enemies walking on top of each other read as one; say how many are in the pile.
  private stacks(list: Array<{ x: number; y: number; type: number }>): void {
    const cells = new Map<string, { n: number; x: number; y: number }>();
    for (const e of list) {
      const key = `${Math.round(e.x * 2.5)},${Math.round(e.y * 2.5)}`;
      const g = cells.get(key);
      if (g) { g.n++; g.x = Math.min(g.x, e.x); g.y = Math.min(g.y, e.y); } else cells.set(key, { n: 1, x: e.x, y: e.y });
    }
    const c = this.c;
    for (const g of cells.values()) {
      if (g.n < 3) continue;
      const [sx, sy] = this.toScreen(g.x, g.y);
      const text = `x${g.n}`;
      c.font = `700 ${Math.round(Math.max(11, this.cs * 0.3))}px "IBM Plex Mono", ui-monospace, monospace`;
      const w = c.measureText(text).width + 10;
      const h = Math.max(15, this.cs * 0.38);
      const y = sy - this.cs * 0.75;
      c.fillStyle = INK;
      c.beginPath();
      c.roundRect(sx - w / 2, y - h / 2, w, h, h / 2);
      c.fill();
      c.fillStyle = '#f3ead7';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, sx, y + 1);
      c.textBaseline = 'alphabetic';
    }
  }

  // The keyboard cursor: a bold outline with corner ticks, so it reads on any ground.
  private cursorMark(cx: number, cy: number): void {
    this.sprite(cx + 0.5, cy + 0.5, () => {
      const c = this.c;
      c.lineJoin = 'round';
      for (const [color, width] of [['#2b2a33', 0.14], ['#ffd45e', 0.07]] as const) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.roundRect(-0.46, -0.46, 0.92, 0.92, 0.12);
        c.stroke();
      }
    });
  }

  private cellMark(cx: number, cy: number): void {
    this.sprite(cx + 0.5, cy + 0.5, () => {
      this.c.strokeStyle = 'rgba(255,255,255,0.55)';
      this.c.lineWidth = 0.04;
      this.c.beginPath();
      this.c.roundRect(-0.46, -0.46, 0.92, 0.92, 0.12);
      this.c.stroke();
    });
  }

  private tower(sc: Scene, t: number[]): void {
    const act = sc.fx.actOf(t[0]);
    const sel = t[0] === sc.selected;
    this.sprite(t[3] + 0.5, t[4] + 0.5, () => {
      const c = this.c;
      const color = sc.colors[t[1]] ?? '#fff';
      c.beginPath();
      c.ellipse(0, 0.4, 0.44, 0.15, 0, 0, Math.PI * 2);
      c.fillStyle = 'rgba(30,25,40,0.25)';
      c.fill();
      c.beginPath();
      c.ellipse(0, 0.4, 0.4, 0.13, 0, 0, Math.PI * 2);
      c.lineWidth = sel ? 0.09 : 0.065;
      c.strokeStyle = color;
      c.stroke();
      if (sel) { c.lineWidth = 0.025; c.strokeStyle = '#fff'; c.beginPath(); c.ellipse(0, 0.4, 0.46, 0.17, 0, 0, Math.PI * 2); c.stroke(); }
      pen(c);
      const breathe = Math.sin(sc.t * 2.2 + t[0]) * 0.012;
      c.translate(0, breathe - act * 0.03);
      drawTower(c, t[2], { a: t[5], b: t[6], t: sc.t + t[0] * 0.7, act, color });
      c.translate(0, -breathe);
      const tiers = t[5] + t[6];
      for (let i = 0; i < tiers; i++) {
        c.beginPath();
        c.arc(-0.2 + i * 0.1, 0.53, 0.035, 0, 7);
        c.fillStyle = i < t[5] ? '#e0b43a' : '#8ec7e8';
        c.fill();
        c.lineWidth = 0.02;
        c.stroke();
      }
    });
  }

  private enemy(sc: Scene, e: { id: number; type: number; x: number; y: number; hp: number; flags: number }): void {
    const def = ENEMIES[e.type];
    this.sprite(e.x, e.y, () => {
      const c = this.c;
      const lift = def.air ? -0.18 : 0;
      if (!def.air) { c.beginPath(); c.ellipse(0, 0.3 * def.size / 0.4 * 0.7, def.size * 0.9, def.size * 0.25, 0, 0, 7); c.fillStyle = 'rgba(30,25,40,0.22)'; c.fill(); }
      c.translate(0, lift);
      drawEnemy(c, e.type, sc.t + e.id * 0.37, e.flags, def.size);
      c.translate(0, -lift);
      if (e.hp < 0.999 || def.boss) {
        const w = def.size * 1.6;
        const y = -def.size * 1.35 + lift;
        c.fillStyle = 'rgba(20,18,28,0.75)';
        c.fillRect(-w / 2 - 0.02, y - 0.02, w + 0.04, 0.1);
        c.fillStyle = e.hp > 0.5 ? '#6fbf73' : e.hp > 0.25 ? '#e0b43a' : '#d4553f';
        c.fillRect(-w / 2, y, w * Math.max(0, e.hp), 0.06);
      }
    });
  }

  private shots(sc: Scene): void {
    const fx = sc.fx;
    for (const s of fx.shots) {
      const u = Math.min(1, s.t / s.dur);
      const x = s.x0 + (s.x1 - s.x0) * u;
      const y = s.y0 + (s.y1 - s.y0) * u - Math.sin(u * Math.PI) * 0.9;
      this.sprite(x, y, () => {
        const c = this.c;
        c.rotate(u * 7);
        plushie(c, s.variant === 1, 1.1);
      });
    }
    const c = this.c;
    for (const z of fx.zaps) {
      c.beginPath();
      for (let i = 0; i < z.pts.length; i += 2) {
        const [sx, sy] = this.toScreen(z.pts[i], z.pts[i + 1]);
        const jx = i > 0 ? jit(i + Math.floor(sc.t * 30), 1, 4) : 0;
        if (i === 0) c.moveTo(sx, sy);
        else c.lineTo(sx + jx, sy + jx * 0.6);
      }
      c.strokeStyle = z.t < 0.08 ? '#d8ffe4' : '#7ad89a';
      c.lineWidth = Math.max(2, this.cs * 0.07);
      c.lineJoin = 'round';
      c.stroke();
    }
    for (const r of fx.rings) {
      if (r.t < 0) continue;
      const u = r.t / r.dur;
      this.sprite(r.x, r.y, () => {
        c.globalAlpha = 1 - u;
        c.beginPath();
        c.arc(0, 0, r.r * (0.3 + 0.7 * u), 0, Math.PI * 2);
        c.strokeStyle = r.color;
        c.lineWidth = r.w * (1 - u * 0.5);
        c.stroke();
        c.globalAlpha = 1;
      });
    }
    for (const s of fx.slams) {
      const u = s.t / 0.3;
      this.sprite(s.x, s.y, () => {
        c.rotate(-0.5 + u * 0.1);
        c.globalAlpha = 1 - u;
        stroke(c, [0, 0.0, 0.05, -0.55 * (1 - u * 0.7)], 0.07, '#7a5a3a');
        poly(c, [-0.14, -0.7 * (1 - u * 0.7), 0.2, -0.7 * (1 - u * 0.7), 0.2, -0.5 * (1 - u * 0.7), -0.14, -0.5 * (1 - u * 0.7)], '#9aa3ad');
        c.globalAlpha = 1;
      });
    }
    for (const f of fx.flings) {
      const u = f.t / 0.6;
      const lift = Math.sin(u * Math.PI) * 1.1;
      this.sprite(f.x + f.dx * u * 1.6, f.y + f.dy * u * 1.6 - lift, () => {
        c.globalAlpha = 1 - u * u;
        c.rotate(u * 6 * (f.dx >= 0 ? 1 : -1));
        drawEnemy(c, f.type, sc.t, 0, ENEMIES[f.type].size);
        c.globalAlpha = 1;
      });
    }
    for (const p of fx.puffs) {
      this.sprite(p.x, p.y, () => {
        c.globalAlpha = 1 - p.t / p.dur;
        c.beginPath();
        c.arc(0, 0, p.size, 0, 7);
        c.fillStyle = p.color;
        c.fill();
        c.globalAlpha = 1;
      });
    }
  }

  private overlay(sc: Scene): void {
    const c = this.c;
    for (const t of sc.fx.texts) {
      const [sx, sy] = this.toScreen(t.x, t.y);
      c.globalAlpha = 1 - t.t / 0.9;
      c.font = `600 ${Math.round(Math.max(11, this.cs * 0.34))}px "IBM Plex Mono", ui-monospace, monospace`;
      c.textAlign = 'center';
      c.lineWidth = 3;
      c.strokeStyle = INK;
      c.strokeText(t.s, sx, sy - t.t * this.cs * 0.8);
      c.fillStyle = t.color;
      c.fillText(t.s, sx, sy - t.t * this.cs * 0.8);
      c.globalAlpha = 1;
    }
    if (sc.fx.flash > 0) {
      c.fillStyle = `rgba(212,85,63,${Math.min(0.28, sc.fx.flash)})`;
      c.fillRect(this.rect.x, this.rect.y, this.rect.w, this.rect.h);
    }
    if (sc.lives > 0 && sc.lives <= Math.max(4, sc.maxLives * 0.2)) {
      const g = c.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.35, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.7);
      g.addColorStop(0, 'rgba(212,85,63,0)');
      g.addColorStop(1, `rgba(212,85,63,${0.16 + Math.sin(sc.t * 4) * 0.05})`);
      c.fillStyle = g;
      c.fillRect(this.rect.x, this.rect.y, this.rect.w, this.rect.h);
    }
  }

  private banner(sc: Scene): void {
    const b = sc.fx.banner;
    if (!b) return;
    const c = this.c;
    const u = b.t / 2.4;
    const a = u < 0.15 ? u / 0.15 : u > 0.8 ? (1 - u) / 0.2 : 1;
    const cx = this.rect.x + this.rect.w / 2;
    const cy = this.rect.y + this.rect.h * 0.28;
    c.save();
    c.globalAlpha = Math.max(0, a);
    const big = Math.max(20, Math.min(46, this.rect.w * 0.08));
    c.font = `600 ${big}px "IBM Plex Sans", system-ui, sans-serif`;
    c.textAlign = 'center';
    const w = Math.max(c.measureText(b.text).width, b.sub ? 280 : 0) + 60;
    c.fillStyle = 'rgba(23,25,28,0.86)';
    c.strokeStyle = b.boss ? '#d4756b' : '#6c757e';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(cx - w / 2, cy - big, w, b.sub ? big * 2.1 : big * 1.5, 10);
    c.fill();
    c.stroke();
    c.fillStyle = '#ecedef';
    c.fillText(b.text, cx, cy + big * 0.1);
    if (b.sub) {
      c.font = `400 ${Math.max(12, big * 0.34)}px "IBM Plex Sans", system-ui, sans-serif`;
      c.fillStyle = '#a7aeb6';
      c.fillText(b.sub, cx, cy + big * 0.8);
    }
    c.restore();
  }
}
