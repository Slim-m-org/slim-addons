import { COLORS } from '../consts.ts';
import type { Track } from '../track.ts';
import { hex } from './dom.ts';

export interface Dot { x: number; z: number; color: number; me: boolean; bot: boolean; slot: number }

// A top-down picture of the loop, drawn once, with the karts as dots on top each frame.
export class Minimap {
  private base: HTMLCanvasElement | null = null;
  private fit = { minX: 0, minZ: 0, scale: 1, ox: 0, oy: 0 };
  private size = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  private layout(track: Track, size: number): { minX: number; minZ: number; scale: number; ox: number; oy: number } {
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (let i = 0; i < track.n; i++) {
      minX = Math.min(minX, track.px[i]); maxX = Math.max(maxX, track.px[i]);
      minZ = Math.min(minZ, track.pz[i]); maxZ = Math.max(maxZ, track.pz[i]);
    }
    const pad = size * 0.1;
    const scale = (size - pad * 2) / Math.max(maxX - minX, maxZ - minZ);
    return { minX, minZ, scale, ox: pad + ((size - pad * 2) - (maxX - minX) * scale) / 2, oy: pad + ((size - pad * 2) - (maxZ - minZ) * scale) / 2 };
  }

  static draw(canvas: HTMLCanvasElement, track: Track, widthPx: number, withStart: boolean): { minX: number; minZ: number; scale: number; ox: number; oy: number } {
    const m = new Minimap(canvas);
    const size = Math.min(canvas.width, canvas.height);
    const fit = m.layout(track, size);
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const path = (): void => {
      g.beginPath();
      for (let i = 0; i <= track.n; i++) {
        const k = i % track.n;
        const x = (track.px[k] - fit.minX) * fit.scale + fit.ox;
        const y = (track.pz[k] - fit.minZ) * fit.scale + fit.oy;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
    };
    path();
    g.strokeStyle = 'rgba(0,0,0,.55)';
    g.lineWidth = widthPx + 4;
    g.stroke();
    path();
    g.strokeStyle = '#d9e2f2';
    g.lineWidth = widthPx;
    g.stroke();
    if (withStart) {
      const x = (track.px[0] - fit.minX) * fit.scale + fit.ox;
      const y = (track.pz[0] - fit.minZ) * fit.scale + fit.oy;
      g.fillStyle = '#ff8a1f';
      g.beginPath();
      g.arc(x, y, widthPx * 0.9, 0, Math.PI * 2);
      g.fill();
    }
    return fit;
  }

  setTrack(track: Track): void {
    const s = this.canvas.clientWidth || 178;
    const px = Math.round(s * (window.devicePixelRatio || 1));
    this.size = px;
    this.canvas.width = px;
    this.canvas.height = px;
    this.fit = Minimap.draw(this.canvas, track, Math.max(5, px * 0.045), true);
    const base = document.createElement('canvas');
    base.width = px;
    base.height = px;
    base.getContext('2d', { willReadFrequently: true })!.drawImage(this.canvas, 0, 0);
    this.base = base;
  }

  // `away` are the slots nobody is driving: they are drawn as outlines.
  render(dots: Dot[], away: ReadonlySet<number> = new Set()): void {
    if (!this.base) return;
    const g = this.canvas.getContext('2d', { willReadFrequently: true })!;
    g.clearRect(0, 0, this.size, this.size);
    g.drawImage(this.base, 0, 0);
    const r = this.size * 0.034;
    const sorted = [...dots].sort((a, b) => Number(a.me) - Number(b.me));
    for (const d of sorted) {
      const x = (d.x - this.fit.minX) * this.fit.scale + this.fit.ox;
      const y = (d.z - this.fit.minZ) * this.fit.scale + this.fit.oy;
      g.beginPath();
      g.arc(x, y, d.me ? r * 1.35 : r, 0, Math.PI * 2);
      const gone = away.has(d.slot);
      g.fillStyle = hex(COLORS[d.color % COLORS.length]);
      g.globalAlpha = gone ? 0.35 : 1;
      g.fill();
      g.lineWidth = d.me ? 3 : 1.5;
      g.strokeStyle = d.me ? '#ffffff' : gone ? hex(COLORS[d.color % COLORS.length]) : 'rgba(0,0,0,.6)';
      g.stroke();
      g.globalAlpha = 1;
    }
  }
}
