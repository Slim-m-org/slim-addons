import { deflateSync } from 'node:zlib';

// A tiny RGB canvas with the few drawing calls the map pictures need, and a PNG writer; no dependencies.
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: Buffer): number => {
  let c = 0xffffffff;
  for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer): Buffer => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
};

export type Rgb = [number, number, number];

export class Canvas {
  px: Uint8Array;
  constructor(readonly w: number, readonly h: number, bg: Rgb = [20, 22, 28]) {
    this.px = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) this.px.set(bg, i * 3);
  }
  set(x: number, y: number, c: Rgb, a = 1): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    for (let k = 0; k < 3; k++) this.px[i + k] = Math.round(this.px[i + k] * (1 - a) + c[k] * a);
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: Rgb, a = 1): void {
    for (let y = Math.floor(Math.min(y0, y1)); y <= Math.ceil(Math.max(y0, y1)); y++) for (let x = Math.floor(Math.min(x0, x1)); x <= Math.ceil(Math.max(x0, x1)); x++) this.set(x, y, c, a);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Rgb, a = 1): void {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / (n || 1), y0 + ((y1 - y0) * i) / (n || 1), c, a);
  }
  dot(x: number, y: number, r: number, c: Rgb, a = 1): void {
    this.rect(x - r, y - r, x + r, y + r, c, a);
  }
  text(x: number, y: number, s: string, c: Rgb = [235, 235, 235], scale = 2): void {
    let cx = x;
    for (const ch of s.toUpperCase()) {
      const g = GLYPHS[ch] ?? 0;
      for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if ((g >> ((4 - r) * 3 + (2 - q))) & 1) this.rect(cx + q * scale, y + r * scale, cx + q * scale + scale - 1, y + r * scale + scale - 1, c);
      cx += 4 * scale;
    }
  }
  blit(o: Canvas, x: number, y: number): void {
    for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) this.set(x + i, y + j, [...o.px.subarray((j * o.w + i) * 3, (j * o.w + i) * 3 + 3)] as Rgb);
  }
  png(): Buffer {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h);
    for (let y = 0; y < this.h; y++) {
      raw[y * (this.w * 3 + 1)] = 0;
      Buffer.from(this.px.buffer, y * this.w * 3, this.w * 3).copy(raw, y * (this.w * 3 + 1) + 1);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  }
}

// 3 by 5 glyphs, five rows of three bits from the top.
const rows = (s: string): number => parseInt(s.replace(/ /g, ''), 2);
const GLYPHS: Record<string, number> = Object.fromEntries(Object.entries({
  A: '010 101 111 101 101', B: '110 101 110 101 110', C: '011 100 100 100 011', D: '110 101 101 101 110', E: '111 100 110 100 111', F: '111 100 110 100 100', G: '011 100 101 101 011',
  H: '101 101 111 101 101', I: '111 010 010 010 111', J: '001 001 001 101 010', K: '101 101 110 101 101', L: '100 100 100 100 111', M: '101 111 111 101 101', N: '110 101 101 101 101',
  O: '010 101 101 101 010', P: '110 101 110 100 100', Q: '010 101 101 111 011', R: '110 101 110 101 101', S: '011 100 010 001 110', T: '111 010 010 010 010', U: '101 101 101 101 111',
  V: '101 101 101 101 010', W: '101 101 111 111 101', X: '101 101 010 101 101', Y: '101 101 010 010 010', Z: '111 001 010 100 111',
  0: '111 101 101 101 111', 1: '010 110 010 010 111', 2: '110 001 010 100 111', 3: '110 001 010 001 110', 4: '101 101 111 001 001', 5: '111 100 110 001 110', 6: '011 100 111 101 111',
  7: '111 001 010 010 010', 8: '111 101 111 101 111', 9: '111 101 111 001 110', '.': '000 000 000 000 010', ':': '000 010 000 010 000', '-': '000 000 111 000 000', '/': '001 001 010 100 100', '%': '101 001 010 100 101', ' ': '000 000 000 000 000',
}).map(([k, v]) => [k, rows(v)]));
