// How far into a clip the loudest stretch is looked for: the shot is in the first part, a late echo or the next shot is not it.
const LOOK = 0.6;
// The energy of a shot is measured over this long, so a single click or breath cannot pass for it.
const WINDOW = 0.005;
// The shot is where the clip first reaches this share of its loudest stretch.
const SHARE = 0.55;
// Kept ahead of the onset so the attack is not shaved.
const PRE_ROLL = 0.0025;

// Where a recorded weapon sound really begins: the first stretch as loud as most of the clip's loudest, less a hair so the attack is kept.
export function onsetOf(data: Float32Array, rate: number, start: number, dur: number): number {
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
  return first < 0 ? 0 : Math.max(0, (first * hop) / rate - PRE_ROLL);
}
