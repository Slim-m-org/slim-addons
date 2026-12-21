// Where a recorded weapon sound really begins: its first sample over a tenth of its peak, less a hair so the attack is kept.
export function onsetOf(data: Float32Array, rate: number, start: number, dur: number): number {
  const from = Math.floor(start * rate);
  const to = Math.min(data.length, Math.floor((start + dur) * rate));
  let peak = 0;
  for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(data[i]));
  for (let i = from; i < to; i++) if (Math.abs(data[i]) > peak * 0.1) return Math.max(0, (i - from) / rate - 0.003);
  return 0;
}

// How far into a clip the loudest stretch is looked for: the shot is in the first part, a late echo or the next shot is not it.
const LOOK = 0.6;
// The energy of a shot is measured over this long, so a single click or breath cannot pass for it.
const WINDOW = 0.005;
// The shot is where the clip first reaches this share of its loudest stretch.
const SHARE = 0.55;
// Kept ahead of the onset so the attack is not shaved.
const PRE_ROLL = 0.0015;
// How many milliseconds the rising edge is followed back, and the share of the peak that still counts as part of it.
const BACK = 12;
const EDGE = 0.25;

// Where a recorded gun shot really begins: the first stretch as loud as most of the clip's loudest, less a hair so the attack is kept.
export function shotOnsetOf(data: Float32Array, rate: number, start: number, dur: number): number {
  const from = Math.floor(start * rate);
  const to = Math.min(data.length, Math.floor((start + Math.min(dur, LOOK)) * rate));
  const win = Math.max(1, Math.floor(WINDOW * rate));
  const hop = Math.max(1, Math.floor(rate / 1000));
  const rms: number[] = [];
  let loudest = 0;
  for (let i = from; i + win <= to; i += hop) {
    let sum = 0;
    for (let k = i; k < i + win; k++) sum += data[k] * data[k];
    const level = Math.sqrt(sum / win);
    rms.push(level);
    loudest = Math.max(loudest, level);
  }
  const first = rms.findIndex((level) => level >= loudest * SHARE && level > 0);
  if (first < 0) return 0;
  // The window only notices the crack once it is well up, so its rising edge is looked back for the first stretch that reaches a quarter of the peak.
  let peak = 0;
  for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(data[i]));
  const block = (k: number): number => {
    let top = 0;
    for (let i = from + k * hop; i < from + (k + 1) * hop && i < to; i++) top = Math.max(top, Math.abs(data[i]));
    return top;
  };
  let k = first;
  for (let j = Math.max(0, first - BACK); j < first; j++) {
    if (block(j) >= peak * EDGE) {
      k = j;
      break;
    }
  }
  return Math.max(0, (k * hop) / rate - PRE_ROLL);
}
