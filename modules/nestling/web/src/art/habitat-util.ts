// SPDX-License-Identifier: MIT
export interface Box { x: number; y: number; w: number; h: number }

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sky(c: CanvasRenderingContext2D, b: Box, top: string, bottom: string): void {
  const g = c.createLinearGradient(0, b.y, 0, b.y + b.h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  c.fillStyle = g;
  c.fillRect(b.x, b.y, b.w, b.h);
}

export function cloud(c: CanvasRenderingContext2D, x: number, y: number, s: number, col: string): void {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, s, s * 0.28, 0, 0, Math.PI * 2);
  c.ellipse(x - s * 0.35, y - s * 0.12, s * 0.45, s * 0.26, 0, 0, Math.PI * 2);
  c.ellipse(x + s * 0.3, y - s * 0.16, s * 0.4, s * 0.24, 0, 0, Math.PI * 2);
  c.fill();
}

/** Ridge line across the box: base height frac, amplitude frac, bumpiness. */
export function ridge(c: CanvasRenderingContext2D, b: Box, base: number, amp: number, seed: number, col: string, pointy = 0): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const r = rng(seed);
  const n = 14;
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(b.x, b.y + b.h);
  const ph = r() * 6;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const wave = Math.sin(u * 5 + ph) * 0.5 + Math.sin(u * 11 + ph * 2) * 0.25;
    const jag = pointy * (r() - 0.5) * 1.4;
    const px = b.x + u * b.w;
    const py = b.y + b.h * (base - amp * (wave + jag));
    pts.push([px, py]);
    c.lineTo(px, py);
  }
  c.lineTo(b.x + b.w, b.y + b.h);
  c.closePath();
  c.fill();
  return pts;
}
