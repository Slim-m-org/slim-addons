// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudio } from '../src/audio.js';

function fakeContext() {
  const made = [];
  const node = () => ({ connect: () => node(), disconnect() {}, gain: { value: 1 }, pan: { value: 0 }, start() {}, stop() {} });
  globalThis.AudioContext = class {
    constructor() {
      this.state = 'running';
      this.destination = node();
    }
    resume() {
      return Promise.resolve();
    }
    createGain = node;
    createStereoPanner = node;
    createBufferSource = () => node();
    createBuffer(channels, length, rate) {
      const buffer = { length, rate, copyToChannel() {} };
      made.push(buffer);
      return buffer;
    }
  };
  return made;
}

const lump = (samples) => {
  const bytes = new Uint8Array(8 + samples).fill(128);
  new DataView(bytes.buffer).setUint16(0, 3, true);
  new DataView(bytes.buffer).setUint16(2, 11025, true);
  new DataView(bytes.buffer).setUint32(4, samples, true);
  return bytes;
};

test('a sound decoded for one game file is not reused for the same lump number in the next', () => {
  const made = fakeContext();
  const audio = createAudio();
  audio.start();
  audio.sfxStart(5, lump(100), 0, 100, 128);
  audio.sfxStart(5, lump(100), 1, 100, 128);
  assert.equal(made.length, 1, 'the same lump is decoded once');
  audio.reset();
  audio.sfxStart(5, lump(200), 0, 100, 128);
  assert.equal(made.length, 2, 'after a new game file it is decoded again');
});
