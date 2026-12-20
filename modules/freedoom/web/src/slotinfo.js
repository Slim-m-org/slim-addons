// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// What a saved-game row says about itself, and whether its Load button can be pressed.

/** @param {number} at */
export function ago(at) {
  if (!at) return '';
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

/**
 * `d` is what the save store described: null for none, `{ unknown }` when it could not check, or the entry.
 * An unchecked row still lets Load be pressed, so a bad moment on the line does not lock it.
 */
export function slotLine(name, d) {
  if (!d) return { text: `${name}: empty`, canLoad: false };
  if (d.unknown) return { text: `${name}: could not check, try Load`, canLoad: true };
  return { text: `${name}: ${d.label}, ${ago(d.at)}${d.incompatible ? ', from another version' : ''}`, canLoad: d.incompatible !== true };
}

/** The row for the level start, from what `readStart` returned: only a real entry has a label and a time. */
export function startRow(entry) {
  if (!entry) return null;
  if (entry.unknown) return { unknown: true };
  return { label: entry.label, at: entry.at, incompatible: entry.incompatible };
}
