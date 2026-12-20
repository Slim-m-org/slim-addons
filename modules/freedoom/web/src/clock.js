// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Decides how many game tics are due. The engine runs 35 tics a second and counts time from the clock we hand it,
// so the clock we hand it is made from tics: a hidden tab or a slow frame never turns into fast or slow motion.

export const TIC_RATE = 35;
export const TIC_MS = 1000 / TIC_RATE;
const START_MS = 1000;

/** The engine time, in whole milliseconds, at which tic number `n` has just begun. */
export const engineTimeOf = (n) => START_MS + Math.ceil((n * 1000) / TIC_RATE);

/**
 * `maxGap` is the longest frame we believe: a longer one was a hidden tab or a stall, and counts as that long.
 * `maxBurst` is how many tics one frame may run to catch up; what is left over is dropped, not saved for later.
 */
export function createClock({ maxGap = 250, maxBurst = 4 } = {}) {
  let last = null;
  let owed = 0;
  let tics = 0;
  return {
    get tics() {
      return tics;
    },
    /** Forget the time that passed: use it when play starts or comes back from a pause. */
    restart(now) {
      last = now;
      owed = 0;
    },
    /** Counts one tic that the caller runs outside of `due`, and returns its number. */
    take() {
      return ++tics;
    },
    /** The engine times of the tics to run now, oldest first. */
    due(now) {
      if (last === null) last = now;
      owed += Math.min(Math.max(now - last, 0), maxGap);
      last = now;
      const times = [];
      while (owed >= TIC_MS && times.length < maxBurst) {
        owed -= TIC_MS;
        times.push(engineTimeOf(++tics));
      }
      if (owed >= TIC_MS) owed %= TIC_MS;
      return times;
    },
  };
}
