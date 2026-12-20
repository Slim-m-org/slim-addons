// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Web Audio for the engine: sound effects from the game's own sound lumps, music from its OPL chip.

const RATE = 44100;
const MUSIC_FRAMES = 2048;
const CHANNELS = 16;

/** The samples of a Doom sound lump: a 8 byte header, 16 bytes of padding either side, unsigned 8 bit mono. */
export function decodeSfx(bytes) {
  if (bytes.length < 8 + 32) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(0, true) !== 3) return null;
  const rate = view.getUint16(2, true) || 11025;
  const count = Math.min(view.getUint32(4, true), bytes.length - 8) - 32;
  if (count <= 0) return null;
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) samples[i] = (bytes[8 + 16 + i] - 128) / 128;
  return { rate, samples };
}

/** Doom's volume 0..127 and separation 0..254 as a gain and a stereo position. */
export function mixOf(vol, sep) {
  return { gain: Math.min(1, Math.max(0, vol / 127)), pan: Math.min(1, Math.max(-1, (sep - 127) / 127)) };
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let sfxBus = null;
  let musicBus = null;
  let musicNode = null;
  const buffers = new Map();
  const voices = new Array(CHANNELS).fill(null);
  const levels = { volume: 0.8, music: 0.7, sfx: 1, muted: false };

  const apply = () => {
    if (!ctx) return;
    master.gain.value = levels.muted ? 0 : levels.volume;
    sfxBus.gain.value = levels.sfx;
    musicBus.gain.value = levels.music;
  };

  const api = {
    get running() {
      return ctx?.state === 'running';
    },
    get enabled() {
      return ctx !== null;
    },
    levels,
    set(next) {
      Object.assign(levels, next);
      apply();
    },
    /** Must run inside a tap or key press, or the browser keeps the sound off. */
    start() {
      if (ctx) return ctx.resume();
      const Ctor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!Ctor) return Promise.resolve();
      ctx = new Ctor({ sampleRate: RATE, latencyHint: 'interactive' });
      master = ctx.createGain();
      sfxBus = ctx.createGain();
      musicBus = ctx.createGain();
      sfxBus.connect(master);
      musicBus.connect(master);
      master.connect(ctx.destination);
      apply();
      return ctx.resume();
    },
    pause() {
      return ctx?.suspend();
    },
    resume() {
      return ctx?.resume();
    },
    /** Starts the music: `fill(frames)` returns the engine's next stereo frames as signed 16 bit samples. */
    attachMusic(fill) {
      if (!ctx || musicNode) return;
      musicNode = ctx.createScriptProcessor(MUSIC_FRAMES, 0, 2);
      musicNode.onaudioprocess = (e) => {
        const left = e.outputBuffer.getChannelData(0);
        const right = e.outputBuffer.getChannelData(1);
        const pcm = fill(left.length);
        for (let i = 0; i < left.length; i++) {
          left[i] = pcm[i * 2] / 32768;
          right[i] = pcm[i * 2 + 1] / 32768;
        }
      };
      musicNode.connect(musicBus);
    },
    sfxStart(lump, bytes, channel, vol, sep) {
      if (!ctx || channel >= CHANNELS) return;
      let buffer = buffers.get(lump);
      if (buffer === undefined) {
        const decoded = decodeSfx(bytes);
        buffer = decoded ? ctx.createBuffer(1, decoded.samples.length, decoded.rate) : null;
        buffer?.copyToChannel(decoded.samples, 0);
        buffers.set(lump, buffer);
      }
      api.sfxStop(channel);
      if (!buffer) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const pan = ctx.createStereoPanner();
      const mix = mixOf(vol, sep);
      gain.gain.value = mix.gain;
      pan.pan.value = mix.pan;
      source.buffer = buffer;
      source.connect(gain).connect(pan).connect(sfxBus);
      const voice = { source, gain, pan, done: false };
      source.onended = () => {
        voice.done = true;
        source.disconnect();
        pan.disconnect();
      };
      voices[channel] = voice;
      source.start();
    },
    sfxParams(channel, vol, sep) {
      const v = voices[channel];
      if (!v || v.done) return;
      const mix = mixOf(vol, sep);
      v.gain.gain.value = mix.gain;
      v.pan.pan.value = mix.pan;
    },
    sfxStop(channel) {
      const v = voices[channel];
      if (v && !v.done) {
        v.done = true;
        try {
          v.source.stop();
        } catch {
          // already ended
        }
      }
      voices[channel] = null;
    },
    sfxPlaying(channel) {
      const v = voices[channel];
      return Boolean(v && !v.done);
    },
    /** A new game file has other sounds under the same lump numbers, so nothing decoded before may be reused. */
    reset() {
      api.stopAll();
      buffers.clear();
    },
    stopAll() {
      for (let i = 0; i < CHANNELS; i++) api.sfxStop(i);
    },
  };
  return api;
}
