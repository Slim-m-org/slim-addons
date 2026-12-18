// What the app listens for from a framed page; a page in a window of its own closes the window instead.
const LEAVE_MESSAGE = 'slimm:leave';
const STILL_HERE_MS = 700;

// Asks the app to close the page. An app too old to listen leaves us here, and `stuck` then says where its own way out is.
export function leaveApp(stuck: () => void): void {
  document.exitPointerLock?.();
  if (window.parent !== window) window.parent.postMessage(LEAVE_MESSAGE, '*');
  else window.close();
  window.setTimeout(stuck, STILL_HERE_MS);
}
