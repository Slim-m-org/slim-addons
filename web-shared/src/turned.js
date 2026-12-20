// Where a page that plays sideways sits on a phone. The outer page holds the game in a frame, and this says how.

/** A phone, where a game has no room upright. A tablet has room both ways and a laptop with a touch screen has a mouse. */
export function isPhone(win) {
  const small = Math.min(win.screen?.width ?? Infinity, win.screen?.height ?? Infinity) < 600;
  return small && win.matchMedia('(pointer:coarse)').matches;
}

/** The frame's size and place: turned a quarter to the right while the page is taller than wide. `still` keeps it upright. */
export function placeFrame(width, height, still = false) {
  if (still || height <= width) return { turned: false, width, height, transform: 'none' };
  return { turned: true, width: height, height: width, transform: `translateX(${width}px) rotate(90deg)` };
}

/** The notch and the bars, as the game sees them once it is turned. */
export function turnInsets(insets, turned) {
  if (!turned) return insets;
  return { top: insets.right, right: insets.bottom, bottom: insets.left, left: insets.top };
}

/** Whether a touch landed where the page thinks it did: a browser that forgets the turn reports a point on something else. */
export function touchFits(target, at) {
  return !!at && !!target?.contains && (at === target || target.contains(at) || at.contains(target));
}
