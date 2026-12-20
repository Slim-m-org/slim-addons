// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// What the page keeps between visits in the relay's one saved value, which may be 2048 bytes of JSON.

export const DEFAULTS = { v: 1, volume: 0.8, music: 0.7, sfx: 1, sens: 1, muted: false, skill: 3, level: 1, reached: 1 };

const clamp = (n, lo, hi, fallback) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback);

/** Whatever the relay held, made safe: a value from an older page, or one written by hand, never breaks the page. */
export function readPrefs(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  return {
    v: 1,
    volume: clamp(o.volume, 0, 1, DEFAULTS.volume),
    music: clamp(o.music, 0, 1, DEFAULTS.music),
    sfx: clamp(o.sfx, 0, 1, DEFAULTS.sfx),
    sens: clamp(o.sens, 0.2, 3, DEFAULTS.sens),
    muted: o.muted === true,
    skill: Math.round(clamp(o.skill, 1, 5, DEFAULTS.skill)),
    level: Math.round(clamp(o.level, 1, 9, DEFAULTS.level)),
    reached: Math.round(clamp(o.reached, 1, 9, DEFAULTS.reached)),
  };
}

export const prefsText = (p) => JSON.stringify(p);
