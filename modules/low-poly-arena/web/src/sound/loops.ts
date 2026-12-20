import type { Samples } from './samples.ts';

// Named loops that run under a bus: each starts when its recording is decoded and then only changes level.
export class Loops {
  private readonly map = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; base: number }>();

  constructor(private readonly samples: Samples) {}

  level(c: BaseAudioContext, bus: AudioNode, name: string, level: number, secs: number): void {
    let loop = this.map.get(name);
    if (!loop) {
      if (level <= 0) return;
      const clip = this.samples.pick(name);
      if (!clip) return;
      const src = c.createBufferSource();
      src.buffer = clip.buffer;
      src.loop = true;
      src.loopStart = clip.start;
      src.loopEnd = clip.start + clip.dur;
      src.playbackRate.value = clip.rate;
      const gain = c.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(bus);
      src.start(0, clip.start);
      loop = { src, gain, base: clip.gain };
      this.map.set(name, loop);
    }
    loop.gain.gain.setTargetAtTime(level * loop.base, c.currentTime, Math.max(0.05, secs / 3));
  }

  end(c: BaseAudioContext): void {
    for (const l of this.map.values()) {
      l.gain.gain.setTargetAtTime(0, c.currentTime, 0.3);
      l.src.stop(c.currentTime + 1.5);
    }
    this.map.clear();
  }
}
