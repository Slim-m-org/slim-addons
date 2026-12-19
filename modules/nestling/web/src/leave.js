// Copy this file into your module. Give every page that can fill the screen its own way out.

// What the app listens for from a framed page; a page in a window of its own closes the window instead.
const LEAVE_MESSAGE = 'slimm:leave';
const STILL_HERE_MS = 700;

/** Asks the app to close the page. `stuck` runs if we are still here, which happens on an app too old to listen. */
export function leaveApp(stuck = () => {}) {
  // A sandboxed page cannot know who framed it, so this goes to any parent. Never add data to it.
  if (globalThis.parent !== globalThis) globalThis.parent.postMessage(LEAVE_MESSAGE, '*');
  else globalThis.close();
  globalThis.setTimeout(stuck, STILL_HERE_MS);
}

export const STUCK_TEXT = 'Use the back button at the top left';
