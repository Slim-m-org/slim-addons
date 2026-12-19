import { render } from '../src/sound/bank.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

export const RATE = 48000;

const biquad = (x: Float64Array, b: number[], a: number[]): Float64Array => {
  const y = new Float64Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
};

// The two stages of BS.1770 loudness weighting at 48 kHz.
const weigh = (x: ArrayLike<number>): Float64Array => {
  const a = biquad(Float64Array.from(x), [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]);
  return biquad(a, [1, -2, 1], [1, -1.99004745483398, 0.99007225036621]);
};

export const db = (v: number): number => 20 * Math.log10(Math.max(v, 1e-9));

export interface Level { peak: number; punch: number; mean: number }

// Peak, the loudest 100 ms and the whole-sound average, all weighted, in dB of full scale before any gain is applied.
export function measure(name: string, take = 0): Level {
  const w = render(name, RATE, mulberry32(take * 7919 + name.length * 131 + name.charCodeAt(0)));
  let peak = 0;
  for (const v of w) peak = Math.max(peak, Math.abs(v));
  const sq = weigh(w).map((v) => v * v);
  const win = Math.round(RATE * 0.1);
  let acc = 0;
  let best = 0;
  let total = 0;
  for (let i = 0; i < sq.length; i++) {
    acc += sq[i];
    total += sq[i];
    if (i >= win) acc -= sq[i - win];
    best = Math.max(best, acc / win);
  }
  return { peak: db(peak), punch: db(Math.sqrt(best)), mean: db(Math.sqrt(total / sq.length)) };
}
