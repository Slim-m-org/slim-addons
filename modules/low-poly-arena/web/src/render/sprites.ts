import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';

function paint(size: number, alpha: (x: number, y: number) => number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = (j * size + i) * 4;
      const a = Math.max(0, Math.min(1, alpha(((i + 0.5) / size) * 2 - 1, ((j + 0.5) / size) * 2 - 1)));
      data[k] = data[k + 1] = data[k + 2] = 255;
      data[k + 3] = a * 255;
    }
  }
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

// A soft round light.
export const glowTexture = (): DataTexture => paint(64, (x, y) => Math.max(0, 1 - Math.hypot(x, y)) ** 2.2);

// A ragged puff.
export function smokeTexture(): DataTexture {
  const rnd = mulberry32(3);
  const lumps = Array.from({ length: 14 }, () => [(rnd() - 0.5) * 1.1, (rnd() - 0.5) * 1.1, 0.2 + rnd() * 0.3]);
  return paint(64, (x, y) => {
    let a = 0;
    for (const [cx, cy, r] of lumps) a += Math.max(0, 1 - Math.hypot(x - cx, y - cy) / r) * 0.4;
    return Math.min(0.85, a) * Math.max(0, 1 - Math.hypot(x, y) ** 3);
  });
}

// A chipped hole with a scorched rim.
export function holeTexture(): DataTexture {
  const rnd = mulberry32(8);
  const spikes = Array.from({ length: 24 }, () => 0.6 + rnd() * 0.4);
  return paint(32, (x, y) => {
    const a = ((Math.atan2(y, x) / 6.2832 + 1) % 1) * 24;
    const i = Math.floor(a);
    const reach = spikes[i] + (spikes[(i + 1) % 24] - spikes[i]) * (a - i);
    const d = Math.hypot(x, y);
    return d < 0.34 ? 1 : Math.max(0, (1 - d / reach) * 1.1);
  });
}
