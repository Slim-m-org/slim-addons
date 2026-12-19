import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';

const SIZE = 512;

// Value noise that repeats every `period` cells, so the texture tiles without a seam.
function lattice(period: number, seed: number): (u: number, v: number) => number {
  const rnd = mulberry32(seed);
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  return (u, v) => {
    const x = u * period;
    const y = v * period;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = fade(x - i);
    const fy = fade(y - j);
    const at = (a: number, b: number): number => g[(b % period) * period + (a % period)];
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
    const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return top + (low - top) * fy;
  };
}

function layered(base: number, octaves: number, seed: number): (u: number, v: number) => number {
  const layers = Array.from({ length: octaves }, (_, o) => lattice(base << o, seed + o * 31));
  return (u, v) => {
    let sum = 0;
    let amp = 0.5;
    let total = 0;
    for (const f of layers) {
      sum += f(u, v) * amp;
      total += amp;
      amp *= 0.52;
    }
    return sum / total;
  };
}

let shared: DataTexture | null = null;

// Red: soft billows for clouds and their shadows. Green: fine grain for surfaces. One texture serves the whole game.
export function noiseTexture(): DataTexture {
  if (shared) return shared;
  const billow = layered(5, 6, 71);
  const grain = layered(24, 4, 907);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const k = (j * SIZE + i) * 4;
      data[k] = billow(i / SIZE, j / SIZE) * 255;
      data[k + 1] = grain(i / SIZE, j / SIZE) * 255;
      data[k + 3] = 255;
    }
  }
  const t = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  shared = t;
  return t;
}
