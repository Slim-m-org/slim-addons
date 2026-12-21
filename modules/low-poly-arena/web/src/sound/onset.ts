// Where a recorded weapon sound really begins: its first sample over a tenth of its peak, less a hair so the attack is kept.
export function onsetOf(data: Float32Array, rate: number, start: number, dur: number): number {
  const from = Math.floor(start * rate);
  const to = Math.min(data.length, Math.floor((start + dur) * rate));
  let peak = 0;
  for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(data[i]));
  for (let i = from; i < to; i++) if (Math.abs(data[i]) > peak * 0.1) return Math.max(0, (i - from) / rate - 0.003);
  return 0;
}
