// Bucket fill on a plain RGBA buffer, so the rule can be tested without a canvas.

const TOLERANCE = 56;

const close = (d: Uint8ClampedArray, i: number, r: number, g: number, b: number): boolean =>
  Math.abs(d[i] - r) <= TOLERANCE && Math.abs(d[i + 1] - g) <= TOLERANCE && Math.abs(d[i + 2] - b) <= TOLERANCE;

// One byte per pixel, 1 where the region around (sx, sy) reaches. The edge is grown by a pixel so the soft rim of a line is covered.
export function floodMask(rgba: Uint8ClampedArray, w: number, h: number, sx: number, sy: number): Uint8Array {
  const mask = new Uint8Array(w * h);
  const x0 = Math.min(w - 1, Math.max(0, sx));
  const y0 = Math.min(h - 1, Math.max(0, sy));
  const at = (y0 * w + x0) * 4;
  const [r, g, b] = [rgba[at], rgba[at + 1], rgba[at + 2]];
  const stack = [x0, y0];
  while (stack.length) {
    const y = stack.pop() as number;
    let x = stack.pop() as number;
    while (x >= 0 && !mask[y * w + x] && close(rgba, (y * w + x) * 4, r, g, b)) x--;
    x++;
    let up = false;
    let down = false;
    while (x < w && !mask[y * w + x] && close(rgba, (y * w + x) * 4, r, g, b)) {
      mask[y * w + x] = 1;
      if (y > 0) {
        const open = !mask[(y - 1) * w + x] && close(rgba, ((y - 1) * w + x) * 4, r, g, b);
        if (open && !up) stack.push(x, y - 1);
        up = open;
      }
      if (y < h - 1) {
        const open = !mask[(y + 1) * w + x] && close(rgba, ((y + 1) * w + x) * 4, r, g, b);
        if (open && !down) stack.push(x, y + 1);
        down = open;
      }
      x++;
    }
  }
  return grow(mask, w, h);
}

function grow(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = mask.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) continue;
      if ((x > 0 && mask[y * w + x - 1]) || (x < w - 1 && mask[y * w + x + 1]) || (y > 0 && mask[(y - 1) * w + x]) || (y < h - 1 && mask[(y + 1) * w + x])) out[y * w + x] = 1;
    }
  }
  return out;
}
