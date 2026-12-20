import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Sound } from '../src/audio.ts';
import { cleanSettings, DEFAULTS, RANGES } from '../src/prefs.ts';

interface Fake { kind: string; out: Fake[]; [k: string]: unknown }

// A context that only records how the graph is wired.
function fakeContext(): { ctx: BaseAudioContext; nodes: Fake[]; destination: Fake } {
  const nodes: Fake[] = [];
  const param = (): unknown => new Proxy({ value: 0 }, { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => undefined), set: (t, k, v) => { (t as Record<string | symbol, unknown>)[k] = v; return true; } });
  const make = (kind: string): Fake => {
    const n: Fake = new Proxy({ kind, out: [] as Fake[] } as Fake, {
      get: (t, k) => {
        if (k in t) return t[k as string];
        if (k === 'connect') return (to: Fake): Fake => { t.out.push(to); return to; };
        if (k === 'start' || k === 'stop') return () => undefined;
        t[k as string] = param();
        return t[k as string];
      },
      set: (t, k, v) => { t[k as string] = v; return true; },
    });
    nodes.push(n);
    return n;
  };
  const destination = make('destination');
  const ctx = {
    currentTime: 0, sampleRate: 44100, destination, state: 'running',
    createGain: () => make('gain'), createBiquadFilter: () => make('biquad'), createDynamicsCompressor: () => make('compressor'), createWaveShaper: () => make('shaper'),
    createOscillator: () => make('osc'), createBufferSource: () => make('source'), createStereoPanner: () => make('pan'),
    createBuffer: () => ({ getChannelData: () => new Float32Array(8) }),
  } as unknown as BaseAudioContext;
  return { ctx, nodes, destination };
}

// Every path from a source to the speakers, as the kinds of node it passes.
function reaches(from: Fake, to: Fake, seen = new Set<Fake>()): boolean {
  if (from === to) return true;
  if (seen.has(from)) return false;
  seen.add(from);
  return from.out.some((n) => reaches(n, to, seen));
}

test('everything reaches the speakers through a compressor and a soft clip, so no mix can come out painful', () => {
  const { ctx, nodes, destination } = fakeContext();
  const s = new Sound();
  s.attach(ctx);
  const comp = nodes.find((n) => n.kind === 'compressor')!;
  const clip = nodes.find((n) => n.kind === 'shaper')!;
  assert.ok(comp && clip, 'a compressor and a clip exist');
  for (const src of nodes.filter((n) => n.kind === 'osc' || n.kind === 'source')) {
    assert.ok(reaches(src, comp) && reaches(comp, clip) && reaches(clip, destination), 'every sound passes the limiter');
  }
  assert.ok(!nodes.some((n) => n !== clip && n.out.includes(destination)), 'nothing bypasses the clip to the speakers');
  const curve = clip.curve as Float32Array;
  assert.ok(Math.max(...curve) <= 0.8 + 1e-6 && Math.min(...curve) >= -0.8 - 1e-6, 'the clip never goes past its ceiling');
});

test('the engine has its own slider, kept under the effects volume', () => {
  const { ctx, nodes } = fakeContext();
  const s = new Sound();
  s.attach(ctx);
  s.setVolumes(0.5, 0.4, 0.25);
  const gains = nodes.filter((n) => n.kind === 'gain').map((n) => (n.gain as { value: number }).value);
  assert.ok(gains.some((v) => Math.abs(v - 0.5) < 1e-9), 'the engine bus is its slider times two');
  assert.ok(gains.some((v) => Math.abs(v - 0.45) < 1e-9), 'effects still scale by 0.9');
  assert.ok(gains.some((v) => Math.abs(v - 0.2) < 1e-9), 'music still scales by 0.5');
  s.setVolumes(0.9, 0.4);
  assert.equal(s.engineVol, 0.25, 'an old call with two numbers leaves the engine slider alone');
});

test('settings saved before the engine slider load as they were and take its default', () => {
  const old = cleanSettings({ fx: 0.3, music: 0.2, quality: 1, shake: false, steer: 1.2 });
  assert.equal(old.fx, 0.3);
  assert.equal(old.music, 0.2);
  assert.equal(old.engine, undefined);
  assert.equal({ ...DEFAULTS, ...old }.engine, DEFAULTS.engine);
  assert.equal(cleanSettings({ engine: 7 }).engine, RANGES.engine[1]);
  assert.equal(cleanSettings({ engine: 'loud' }).engine, undefined);
});
