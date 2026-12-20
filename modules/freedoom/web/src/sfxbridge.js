// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// What the engine calls for sound effects, wired to the audio object. The bytes are read from the engine's heap.

export function sfxBridge(audio, heapOf) {
  return {
    sfxStart: (lump, ptr, len, channel, vol, sep) => audio.sfxStart(lump, heapOf().subarray(ptr, ptr + len), channel, vol, sep),
    sfxParams: (channel, vol, sep) => audio.sfxParams(channel, vol, sep),
    sfxStop: (channel) => audio.sfxStop(channel),
    sfxPlaying: (channel) => audio.sfxPlaying(channel),
  };
}
