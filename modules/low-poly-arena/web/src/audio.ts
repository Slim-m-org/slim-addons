import { ANVIL, BLADE, HUSH, MELEE, SNIPER, SPINDLE, TRIAD, WEAPONS } from './combat.ts';
import { render, SOUNDS, takesOf } from './sound/bank.ts';
import { BEDS, DEFAULT_AMBIENCE, DEFAULT_VOLUME, DUCK, LIMITER, SHOT_GAIN, shotName, STEP_OTHER, STEP_OWN } from './sound/mix.ts';
import { aliasOf, FALLBACK } from './sound/aliases.ts';
import { Samples } from './sound/samples.ts';
import { bindCues } from './sound/cues.ts';
import { room } from './sound/synth.ts';
import type { Surface } from './surfaces.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

export type Spot = [number, number, number];

interface PlayOpts {
  gain?: number;
  rate?: number;
  // Where it comes from; without it the sound is the player's own.
  at?: Spot;
  // Metres at which it is still at full strength.
  near?: number;
  // Something solid is in the way.
  muffled?: boolean;
  // How much of it the surroundings answer with.
  echo?: number;
  delay?: number;
  // Ambience sounds follow the Ambience slider and the ducking; everything else follows Effects.
  bus?: 'ambience' | 'voices';
  // Skips the random pitch drift, for a sound that must be the same each time.
  exact?: boolean;
}

// A sound that can be cut short, like a creature's moan when it dies.
export interface Voice { src: AudioBufferSourceNode; stop: (fade?: number) => void }

const MAX_VOICES = 56;
const REAL_SOUND = 343;
const SHOT_NEAR: Record<number, number> = { 1: 10, 2: 26, 5: 18, 6: 12, 11: 8, 12: 14, 13: 3.5, 14: 10 };
const ECHO: Record<number, number> = { [SNIPER]: 0.75, [ANVIL]: 0.6 };
const ACTION = /^(shot|boom|hit|head|kill|armor|foe|hurt|thwack|swing|sv-(strike|slam|burst)|zm-die)/;

export class Audio3 {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  // The beds go through their own level and a ducker that drops them while there is action.
  private bedBus: GainNode | null = null;
  private ducker: GainNode | null = null;
  private echoes: GainNode | null = null;
  private hall: ConvolverNode | null = null;
  private voiceBus: GainNode | null = null;
  private readonly samples = new Samples();
  private readonly loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; base: number }>();
  private fwd: Spot = [0, 0, -1];
  private readonly waves = new Map<string, AudioBuffer[]>();
  private readonly lastTake = new Map<string, number>();
  private voices = 0;
  private hallOf = -1;
  private ear: Spot = [0, 0, 0];
  private beds: Array<{ src: AudioBufferSourceNode; gain: GainNode; panner: PannerNode | null }> = [];
  private bedOf = -1;
  private birdLeft = 3;
  private heartLeft = 0;
  private stepAt = 0;
  private reloading: AudioBufferSourceNode[] = [];
  private spinRun = 0;
  private spinLast = 0;
  private zipVoice: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  constructor() {
    bindCues(this);
  }

  volume = DEFAULT_VOLUME;
  ambienceLevel = DEFAULT_AMBIENCE;

  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const c = new Ctor({ latencyHint: 'interactive' });
      this.ctx = c;
      const limit = c.createDynamicsCompressor();
      limit.threshold.value = LIMITER.threshold;
      limit.knee.value = LIMITER.knee;
      limit.ratio.value = LIMITER.ratio;
      limit.attack.value = LIMITER.attack;
      limit.release.value = LIMITER.release;
      this.master = c.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(limit);
      this.bedBus = c.createGain();
      this.bedBus.gain.value = this.ambienceLevel;
      this.ducker = c.createGain();
      this.ducker.connect(this.bedBus);
      this.bedBus.connect(limit);
      limit.connect(c.destination);
      this.echoes = c.createGain();
      this.hall = c.createConvolver();
      this.echoes.connect(this.hall);
      this.hall.connect(this.master);
      this.voiceBus = c.createGain();
      this.voiceBus.connect(this.master);
      this.samples.load(c);
      this.warm([...SOUNDS]);
    } catch {
      this.ctx = null;
    }
  }

  // Works the sounds out a few at a time, so the first shot does not stall a frame.
  private warm(left: string[]): void {
    const name = left.shift();
    if (!name || !this.ctx) return;
    if (!this.samples.ready(name)) this.take(name, 0);
    window.setTimeout(() => this.warm(left), 12);
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  setAmbience(v: number): void {
    this.ambienceLevel = v;
    if (this.bedBus) this.bedBus.gain.value = v;
  }

  // Drops the beds while something is going on and lets them back up afterwards.
  private duck(): void {
    const c = this.ctx;
    const g = this.ducker?.gain;
    if (!c || !g) return;
    const now = c.currentTime;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(DUCK.depth, now, DUCK.attack);
    g.setTargetAtTime(1, now + DUCK.hold, DUCK.release);
  }

  private take(name: string, i: number): AudioBuffer {
    const c = this.ctx!;
    const list = this.waves.get(name) ?? [];
    this.waves.set(name, list);
    if (!list[i]) {
      const wave = render(name, c.sampleRate, mulberry32(i * 7919 + name.length * 131 + name.charCodeAt(0)));
      list[i] = c.createBuffer(1, wave.length, c.sampleRate);
      list[i].copyToChannel(wave, 0);
    }
    return list[i];
  }

  private pick(name: string): AudioBuffer {
    const n = takesOf(name);
    let i = Math.floor(Math.random() * n);
    // The same take twice running is what makes footsteps sound like a machine.
    if (n > 1 && i === this.lastTake.get(name)) i = (i + 1) % n;
    this.lastTake.set(name, i);
    return this.take(name, i);
  }

  private distance(at: Spot): number {
    return Math.hypot(at[0] - this.ear[0], at[1] - this.ear[1], at[2] - this.ear[2]);
  }

  play(name: string, o: PlayOpts = {}): AudioBufferSourceNode | null {
    return this.begin(name, o)?.src ?? null;
  }

  // Like play, but the caller can cut the sound off.
  voice(name: string, o: PlayOpts = {}): Voice | null {
    return this.begin(name, o);
  }

  // The recording when its sheet has been decoded, the synth until then and if it never is.
  private begin(wanted: string, o: PlayOpts): Voice | null {
    const c = this.ctx;
    if (!c || !this.master || !this.echoes || this.voices >= MAX_VOICES) return null;
    const name = aliasOf(wanted);
    const { gain = 1, rate = 1, at, near = 3, muffled = false, echo = 0.25, delay = 0, bus, exact = false } = o;
    const d = at ? this.distance(at) : 0;
    if (ACTION.test(name) && d < 45) this.duck();
    if (at && (gain * near) / Math.max(near, d) < 0.006) return null;
    const clip = this.samples.pick(name);
    const src = c.createBufferSource();
    let level: GainNode;
    let length = 0;
    if (clip) {
      src.buffer = clip.buffer;
      length = clip.dur;
      src.playbackRate.value = rate * clip.rate * (exact ? 1 : 0.96 + Math.random() * 0.08);
      level = c.createGain();
      level.gain.value = gain * clip.gain * (muffled ? 0.5 : 1);
    } else {
      src.buffer = this.pick(FALLBACK[name] ?? name);
      src.playbackRate.value = rate * (exact ? 1 : 0.97 + Math.random() * 0.06);
      level = c.createGain();
      level.gain.value = gain * (muffled ? 0.5 : 1);
    }
    src.connect(level);
    let end: AudioNode = level;
    // Air takes the top off distant sounds, and walls take more; a source behind the listener loses its top too.
    const open = Math.min(muffled ? 850 : 20000, 20000 / (1 + (d / 55) ** 1.4), at ? this.behindOpen(at) : 20000);
    if (open < 15000) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = open;
      end.connect(f);
      end = f;
    }
    if (at) {
      const p = this.panner(at, near);
      end.connect(p);
      end = p;
    }
    end.connect(bus === 'ambience' ? this.ducker! : bus === 'voices' ? this.voiceBus! : this.master);
    if (echo > 0 && bus !== 'ambience') {
      const send = c.createGain();
      // Far things are heard mostly by what comes back off the walls.
      send.gain.value = echo * (1 + Math.min(2, d / 40));
      end.connect(send);
      send.connect(this.echoes);
    }
    this.voices++;
    const key = clip?.key;
    src.onended = () => {
      this.voices--;
      if (key) this.samples.release(key);
      end.disconnect();
    };
    const when = c.currentTime + delay;
    if (clip) src.start(when, clip.start, length);
    else src.start(when);
    const stop = (fade = 0.06): void => {
      const now = c.currentTime;
      level.gain.cancelScheduledValues(now);
      level.gain.setTargetAtTime(0, now, fade / 3);
      try {
        src.stop(now + fade);
      } catch {
        // Already finished.
      }
    };
    return { src, stop };
  }

  // 20000 in front of the listener, falling to a muffled 1800 Hz straight behind.
  private behindOpen(at: Spot): number {
    const dx = at[0] - this.ear[0];
    const dy = at[1] - this.ear[1];
    const dz = at[2] - this.ear[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1.5) return 20000;
    const cos = (dx * this.fwd[0] + dy * this.fwd[1] + dz * this.fwd[2]) / len;
    return cos > 0 ? 20000 : 20000 * Math.pow(1800 / 20000, Math.min(1, -cos));
  }

  // Cuts or restores every creature voice at once, as the tower's toll does.
  gateVoices(open: boolean, fade = 0.08): void {
    const c = this.ctx;
    if (!c || !this.voiceBus) return;
    this.voicesOpen = open;
    this.voiceBus.gain.cancelScheduledValues(c.currentTime);
    this.voiceBus.gain.setTargetAtTime(open ? 1 : 0, c.currentTime, fade / 3);
  }

  get position(): Spot {
    return this.ear;
  }

  voicesOpen = true;

  // A named loop under the ambience bus, started when its recording is ready and faded to `level`.
  bedLevel(name: string, level: number, secs = 1.5): void {
    const c = this.ctx;
    if (!c || !this.ducker) return;
    let loop = this.loops.get(name);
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
      gain.connect(this.ducker);
      src.start(0, clip.start);
      loop = { src, gain, base: clip.gain };
      this.loops.set(name, loop);
    }
    loop.gain.gain.setTargetAtTime(level * loop.base, c.currentTime, Math.max(0.05, secs / 3));
  }

  // Lets every named loop go, as the page does between runs.
  endBeds(): void {
    const c = this.ctx;
    if (!c) return;
    for (const l of this.loops.values()) {
      l.gain.gain.setTargetAtTime(0, c.currentTime, 0.3);
      l.src.stop(c.currentTime + 1.5);
    }
    this.loops.clear();
  }

  get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  // For tests and the demo: how much memory the decoded sheets take.
  get decodedBytes(): number {
    return this.samples.decodedBytes();
  }

  private panner(at: Spot, near: number): PannerNode {
    const p = this.ctx!.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = near;
    p.rolloffFactor = 1;
    this.place(p, at);
    return p;
  }

  private place(p: PannerNode, at: Spot): void {
    if (p.positionX) {
      p.positionX.value = at[0];
      p.positionY.value = at[1];
      p.positionZ.value = at[2];
    } else p.setPosition(...at);
  }

  listen(at: Spot, yaw: number, pitch: number): void {
    this.ear = at;
    const f: Spot = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    this.fwd = f;
    const l = this.ctx?.listener;
    if (!l) return;
    if (l.positionX) {
      l.positionX.value = at[0];
      l.positionY.value = at[1];
      l.positionZ.value = at[2];
      l.forwardX.value = f[0];
      l.forwardY.value = f[1];
      l.forwardZ.value = f[2];
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(...at);
      l.setOrientation(...f, 0, 1, 0);
    }
  }

  // Wind, birds and the stream in the forest; the plant room's hum in the arena.
  ambience(map: number, playing: boolean, stream: Spot | null, dt: number): void {
    const c = this.ctx;
    if (!c || !this.master) return;
    if (this.hallOf !== map) {
      this.hallOf = map;
      const forest = map === 1;
      const yard = map === 2;
      const ir = yard ? room(c.sampleRate, 1.7, [[0.017, 0.6], [0.043, 0.42], [0.071, 0.3], [0.13, 0.18]], 0.16, mulberry32(7)) : forest ? room(c.sampleRate, 2.6, [[0.11, 0.35], [0.24, 0.22], [0.41, 0.14]], 0.08, mulberry32(5)) : room(c.sampleRate, 1.3, [[0.021, 0.7], [0.038, 0.5], [0.061, 0.4], [0.094, 0.25]], 0.22, mulberry32(6));
      const b = c.createBuffer(2, ir[0].length, c.sampleRate);
      ir.forEach((d, i) => b.copyToChannel(d, i));
      this.hall!.buffer = b;
      this.echoes!.gain.value = forest ? 0.55 : yard ? 0.6 : 0.75;
    }
    const want = playing ? map : -1;
    if (want !== this.bedOf) {
      this.bedOf = want;
      for (const b of this.beds) b.src.stop();
      this.beds = want >= 0 ? (BEDS[want] ?? []).map((b) => this.bed(b.name, b.gain, b.stream ? stream ?? [0, 0, 0] : null)) : [];
    }
    const creek = this.beds[1]?.panner;
    if (creek && stream) this.place(creek, stream);
    if (want === 2) {
      this.birdLeft -= dt;
      if (this.birdLeft > 0) return;
      this.birdLeft = 3 + Math.random() * 9;
      const a = Math.random() * 6.28;
      const r = 5 + Math.random() * 18;
      this.play('creak', { at: [this.ear[0] + Math.cos(a) * r, this.ear[1] + 1 + Math.random() * 5, this.ear[2] + Math.sin(a) * r], gain: 0.42, near: 6, echo: 0.5, rate: 0.85 + Math.random() * 0.3 });
      return;
    }
    if (want !== 1) return;
    this.birdLeft -= dt;
    if (this.birdLeft > 0) return;
    this.birdLeft = 2.5 + Math.random() * 8;
    const a = Math.random() * 6.28;
    const r = 14 + Math.random() * 30;
    this.play('bird', { at: [this.ear[0] + Math.cos(a) * r, this.ear[1] + 8, this.ear[2] + Math.sin(a) * r], gain: 0.22, near: 12, echo: 0.6, rate: 0.9 + Math.random() * 0.2 });
  }

  private bed(name: string, gain: number, at: Spot | null): { src: AudioBufferSourceNode; gain: GainNode; panner: PannerNode | null } {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.take(name, 0);
    src.loop = true;
    const g = c.createGain();
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.linearRampToValueAtTime(gain, c.currentTime + 1.5);
    src.connect(g);
    const panner = at ? this.panner(at, 2.5) : null;
    if (panner) g.connect(panner);
    (panner ?? g).connect(this.ducker!);
    src.start();
    return { src, gain: g, panner };
  }

  shot(weapon: number, at: Spot | null, muffled: boolean): void {
    const d = at ? this.distance(at) : 0;
    const gain = SHOT_GAIN[weapon] ?? 0.6;
    const near = SHOT_NEAR[weapon] ?? (weapon === BLADE || weapon === MELEE ? 3 : 7);
    // A rifle heard across the valley arrives after the bullet does.
    const spin = weapon === SPINDLE ? this.spinUp() : 1;
    this.play(shotName(weapon), { at: at ?? undefined, gain, near, muffled: muffled && d > 6, echo: ECHO[weapon] ?? 0.4, delay: weapon === SNIPER ? d / REAL_SOUND : 0, rate: spin });
    if (at || weapon === BLADE || weapon === MELEE) return;
    if (weapon === 1) this.play('pump', { gain: 0.4, delay: 0.2, echo: 0.1 });
    if (weapon === SNIPER) this.play('bolt', { gain: 0.36, delay: 0.36, echo: 0.1 });
    if (weapon === HUSH) this.play('rack', { gain: 0.3, delay: 0.3, echo: 0.1 });
    if (weapon === ANVIL || weapon === SPINDLE || weapon === HUSH || weapon === 1) return;
    this.play('brass', { gain: 0.1, delay: (weapon === 0 || weapon === TRIAD ? 0.42 : 0.75) + Math.random() * 0.15, echo: 0.15 });
  }

  // The spindle climbs in pitch as it spools up and drops back when it has been quiet.
  private spinUp(): number {
    const now = performance.now();
    this.spinRun = now - this.spinLast > 450 ? 0 : this.spinRun + 1;
    this.spinLast = now;
    return 1 + 0.28 * Math.min(1, this.spinRun / (WEAPONS[SPINDLE].spool?.steps ?? 16));
  }

  // `shells` rounds go in one at a time for a gun that loads that way; the rest of the guns swap a magazine.
  reload(weapon: number, secs: number, shells = 0): void {
    if (weapon === BLADE) return;
    this.cancelReload();
    const at = (name: string, k: number, gain: number): void => {
      const src = this.play(name, { gain, delay: k * secs, echo: 0.08 });
      if (src) this.reloading.push(src);
    };
    const shell = WEAPONS[weapon].shell;
    if (shell) {
      for (let i = 0; i < shells; i++) at('shell', (0.35 + i * shell) / secs, 0.34);
      at('pump', 0.93, 0.42);
      return;
    }
    if (weapon === ANVIL) {
      at('magOut', 0.1, 0.4);
      for (const k of [0.4, 0.5, 0.6]) at('shell', k, 0.22);
      at('magIn', 0.8, 0.46);
      return;
    }
    if (weapon === HUSH) {
      at('rack', 0.3, 0.3);
      at('magIn', 0.7, 0.3);
      return;
    }
    at('magOut', 0.12, 0.36);
    at('magIn', 0.62, 0.46);
    at(weapon === SNIPER ? 'bolt' : 'rack', 0.8, 0.42);
  }

  // A shot into a one-at-a-time reload leaves the rounds still to come unloaded.
  cancelReload(): void {
    for (const src of this.reloading.splice(0)) {
      try {
        src.stop();
      } catch {
        // Already finished.
      }
    }
  }

  impact(kind: 'stone' | 'metal' | 'wood' | 'earth' | 'body', at: Spot): void {
    this.play(`impact-${kind}`, { at, gain: 0.32, near: 3, echo: 0.15 });
  }

  whiz(at: Spot): void {
    this.play('whiz', { at, gain: 0.5, near: 2.5, echo: 0.05 });
  }

  step(on: Surface, at: Spot | null, muffled: boolean, loud: number): void {
    this.play(`step-${on}`, { at: at ?? undefined, gain: (at ? STEP_OTHER.gain : STEP_OWN) * loud, near: at ? STEP_OTHER.near : 2.6, muffled, echo: 0.12, rate: 0.94 + Math.random() * 0.12 });
  }

  // The player's own feet, kept to the same stride as the bob of the gun.
  walk(walked: number, speed: number, on: Surface, quiet: boolean): void {
    const n = Math.floor((walked * 1.42) / Math.PI);
    if (n === this.stepAt) return;
    this.stepAt = n;
    if (speed > 1) this.step(on, null, false, (0.55 + speed / 14) * (quiet ? 0.3 : 1));
  }

  land(force: number, on: Surface): void {
    const k = Math.min(1, force / 11);
    this.play('land', { gain: 0.1 + 0.4 * k, echo: 0.15 });
    this.step(on, null, false, 0.8 + k);
  }

  // Beats while health is low, faster as it falls.
  heartbeat(hp: number, dt: number): void {
    if (hp <= 0 || hp > 35) return;
    this.heartLeft -= dt;
    if (this.heartLeft > 0) return;
    this.heartLeft = 0.6 + hp / 70;
    this.play('heart', { gain: 0.55 * (1 - hp / 50), echo: 0 });
  }

  boom(at: Spot, muffled: boolean): void {
    const d = this.distance(at);
    this.play('boom', { at, gain: 1, near: 16, muffled: muffled && d > 5, echo: 0.9, delay: Math.min(0.5, d / REAL_SOUND) });
  }

  bounce(at: Spot, speed: number): void {
    this.play('bounce', { at, gain: Math.min(0.55, 0.12 + speed * 0.04), near: 3, echo: 0.2 });
  }

  // The loop of a ride, louder and higher the faster it goes; false lets it die away.
  zipRide(riding: boolean, speed: number): void {
    const c = this.ctx;
    if (!c || !this.master) return;
    if (riding && !this.zipVoice) {
      const src = c.createBufferSource();
      src.buffer = this.take('zipLoop', 0);
      src.loop = true;
      const gain = c.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(this.master);
      src.start();
      this.zipVoice = { src, gain };
    }
    const v = this.zipVoice;
    if (!v) return;
    const k = Math.min(1, speed / 13);
    v.gain.gain.setTargetAtTime(riding ? 0.14 + 0.2 * k : 0, c.currentTime, 0.07);
    v.src.playbackRate.setTargetAtTime(0.75 + 0.5 * k, c.currentTime, 0.1);
    if (!riding) {
      v.src.stop(c.currentTime + 0.5);
      this.zipVoice = null;
    }
  }

  // Somebody else's ride going by.
  zipPass(at: Spot, muffled: boolean): void {
    this.play('zipPass', { at, gain: 0.42, near: 5, muffled, echo: 0.3 });
  }

  // A sound of the player's own, as it is.
  own(name: string, gain: number, rate = 1): void {
    this.play(name, { gain, rate, echo: 0.12 });
  }
}
