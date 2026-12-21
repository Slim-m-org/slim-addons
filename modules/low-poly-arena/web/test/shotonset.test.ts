import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WEAPONS } from '../src/combat.ts';
import { CLIPS, SHEET_FILES } from '../src/sound/clips.ts';
import { shotName } from '../src/sound/mix.ts';
import { render } from '../src/sound/bank.ts';
import { onsetOf, shotOnsetOf } from '../src/sound/onset.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

// One audio frame: the shortest the output can be late.
const FRAME_MS = (128 / 44100) * 1000;
const GUNS = WEAPONS.map((w, i) => i).filter((i) => !WEAPONS[i].melee);
const RATE = 44100;
// A recorded crack rises over a few milliseconds, so it is allowed that much after the source starts.
const CRACK_MS = 8;

// The first millisecond whose peak is 40% of the loudest millisecond in the clip's first 600 ms, counted from where playback starts.
function crackMs(data: Float32Array, rate: number, from: number, dur: number): number {
  const block = Math.floor(rate / 1000);
  const end = Math.min(data.length, from + Math.floor(Math.min(dur, 0.6) * rate));
  const peaks: number[] = [];
  for (let i = from; i + block <= end; i += block) peaks.push(Math.max(...data.subarray(i, i + block).map(Math.abs)));
  const top = Math.max(...peaks);
  return peaks.findIndex((p) => p >= top * 0.4);
}

function sheet(): Float32Array | null {
  const file = fileURLToPath(new URL(`../assets/sounds/${SHEET_FILES[2]}`, import.meta.url));
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0 || !r.stdout) return null;
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.byteLength / 4));
}

test('a recorded clip with a quiet lead-in before the blast is started at the blast', () => {
  const data = new Float32Array(RATE);
  for (let i = 300; i < 420; i++) data[i] = 0.15 * Math.sin(i);
  for (let i = 5000; i < 9000; i++) data[i] = 0.5 * Math.sin(i * 0.3) * Math.exp(-(i - 5000) / 3000);
  const at = shotOnsetOf(data, RATE, 0, 1);
  assert.ok(Math.abs(at - 5000 / RATE) < 0.008, `starts at ${at}`);
});

test('a shot after a long quiet hiss is started at the shot, and a clip of nothing at its start', () => {
  const data = new Float32Array(RATE);
  for (let i = 0; i < 20000; i++) data[i] = 0.015 * Math.sin(i * 1.7);
  for (let i = 20000; i < 22000; i++) data[i] = 0.4 * Math.sin(i * 0.2);
  assert.ok(Math.abs(shotOnsetOf(data, RATE, 0, 1) - 20000 / RATE) < 0.008);
  assert.equal(shotOnsetOf(new Float32Array(RATE), RATE, 0, 1), 0);
});

test('every gun starts its synthesised shot inside one audio frame', () => {
  for (const i of GUNS) {
    const wave = render(shotName(i), RATE, mulberry32(7));
    assert.ok(crackMs(wave, RATE, 0, wave.length / RATE) <= FRAME_MS, WEAPONS[i].name);
  }
});

// The action clips keep the plain rule: their first stroke is quiet and is part of the sound.
const ACTION_LEADS_MS: Record<string, number> = { rack: 2, pump: 51, bolt: 10, magOut: 73 };

test('recorded shots start at their crack with nothing loud cut or left before it, and action clips keep their first stroke', (t) => {
  const data = sheet();
  if (!data) {
    if (process.env.CI) assert.fail('ffmpeg is missing in CI, so the recorded sheet was not checked');
    return t.skip('ffmpeg is not installed, so the sheet cannot be decoded here');
  }
  let checked = 0;
  for (const i of GUNS) {
    for (const [, start, dur] of CLIPS[shotName(i)] ?? []) {
      const lead = shotOnsetOf(data, RATE, start, dur);
      const late = crackMs(data, RATE, Math.floor((start + lead) * RATE), dur - lead);
      assert.ok(late <= CRACK_MS, `${WEAPONS[i].name} take at ${start}s cracks ${late} ms after it starts`);
      const from = Math.floor((start + lead) * RATE);
      const end = Math.min(data.length, from + Math.floor(Math.min(dur - lead, 0.6) * RATE));
      let peak = 0;
      for (let k = from; k < end; k++) peak = Math.max(peak, Math.abs(data[k]));
      let before = 0;
      // A quiet click far ahead of the blast is what was cut on purpose; the crack's own rising edge may not be.
      for (let k = Math.max(Math.floor(start * RATE), from - Math.floor(0.015 * RATE)); k < from; k++) before = Math.max(before, Math.abs(data[k]));
      assert.ok(before <= peak * 0.3, `${WEAPONS[i].name} take at ${start}s skips the edge of its crack at ${before / peak} of its peak`);
      checked++;
    }
  }
  assert.ok(checked >= 10);
  for (const [name, ms] of Object.entries(ACTION_LEADS_MS)) {
    const [, start, dur] = CLIPS[name][0];
    assert.ok(Math.abs(onsetOf(data, RATE, start, dur) * 1000 - ms) < 12, `${name} lead`);
  }
});
