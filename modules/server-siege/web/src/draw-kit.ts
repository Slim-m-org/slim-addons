// Shared pen for the hand-drawn look: wobbly ink outlines and flat fills in unit space (one cell is 1).
export const INK = '#2b2a33';
export const PAPER = '#f3ead7';

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const jit = (seed: number, i: number, amt: number): number => (hash(seed * 31 + i) - 0.5) * 2 * amt;

export function pen(c: CanvasRenderingContext2D, w = 0.05): void {
  c.strokeStyle = INK;
  c.lineWidth = w;
  c.lineJoin = 'round';
  c.lineCap = 'round';
}

export function blob(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, seed = 1, line = true): void {
  const n = 12;
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + jit(seed, i % n, 0.045);
    const px = x + Math.cos(a) * rx * k;
    const py = y + Math.sin(a) * ry * k;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (line) c.stroke();
}

export function slab(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, seed = 1, line = true): void {
  const j = (i: number): number => jit(seed, i, 0.018);
  c.beginPath();
  c.moveTo(x + j(1), y + j(2));
  c.lineTo(x + w + j(3), y + j(4));
  c.lineTo(x + w + j(5), y + h + j(6));
  c.lineTo(x + j(7), y + h + j(8));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (line) c.stroke();
}

export function poly(c: CanvasRenderingContext2D, pts: number[], fill: string, line = true): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (line) c.stroke();
}

export function stroke(c: CanvasRenderingContext2D, pts: number[], w = 0.05, color = INK): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
  pen(c, 0.05);
}

export function eye(c: CanvasRenderingContext2D, x: number, y: number, r: number, look = 0): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = '#fff';
  c.fill();
  c.stroke();
  c.beginPath();
  c.arc(x + look * r * 0.4, y, r * 0.5, 0, Math.PI * 2);
  c.fillStyle = INK;
  c.fill();
}

export function shadow(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(30,25,40,0.22)';
  c.fill();
}

export const mix = (a: string, b: string, t: number): string => {
  const pa = Number.parseInt(a.slice(1), 16);
  const pb = Number.parseInt(b.slice(1), 16);
  const ch = (s: number): number => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

export function withUnit(c: CanvasRenderingContext2D, x: number, y: number, cs: number, fn: () => void): void {
  c.save();
  c.translate(x, y);
  c.scale(cs, cs);
  pen(c);
  fn();
  c.restore();
}

// A plush cat or dog, big and darkly outlined so it still reads as one on a phone.
export function plushie(c: CanvasRenderingContext2D, dog: boolean, size = 1): void {
  const k = size;
  const fur = dog ? '#d9a566' : '#f0a24f';
  const dark = dog ? '#7a4a2a' : '#c9772f';
  c.save();
  c.scale(k, k);
  c.lineWidth = 0.07;
  if (dog) {
    blob(c, -0.2, 0.04, 0.09, 0.17, dark, 31);
    blob(c, 0.2, 0.04, 0.09, 0.17, dark, 32);
  } else {
    poly(c, [-0.21, -0.06, -0.2, -0.3, -0.04, -0.15], fur);
    poly(c, [0.21, -0.06, 0.2, -0.3, 0.04, -0.15], fur);
    poly(c, [-0.17, -0.1, -0.17, -0.23, -0.08, -0.14], '#f4a7b3', false);
    poly(c, [0.17, -0.1, 0.17, -0.23, 0.08, -0.14], '#f4a7b3', false);
  }
  blob(c, 0, 0, 0.25, 0.2, fur, 30);
  if (!dog) for (const x of [-0.08, 0, 0.08]) stroke(c, [x, -0.18, x, -0.09], 0.035, dark);
  c.fillStyle = INK;
  for (const x of [-0.1, 0.1]) { c.beginPath(); c.arc(x, -0.02, 0.04, 0, 7); c.fill(); }
  poly(c, [-0.04, 0.04, 0.04, 0.04, 0, 0.09], dog ? INK : '#e9788a');
  if (dog) blob(c, 0, 0.13, 0.04, 0.05, '#e9788a', 33);
  else for (const s of [-1, 1]) { stroke(c, [s * 0.07, 0.07, s * 0.28, 0.04], 0.03); stroke(c, [s * 0.07, 0.1, s * 0.28, 0.13], 0.03); }
  c.restore();
}
