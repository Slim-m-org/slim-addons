// A hidden frame stops drawing while its own document still says it is on screen, so the app tells the page and the page's document then tells the truth.

const VISIBLE_MESSAGE = 'slimm:visible';

/** Makes document.hidden and visibilitychange follow what the app says, on top of what the browser knows. Import this file once, before anything reads them. */
export function followHost(win = globalThis) {
  const doc = win.document;
  const own = (name) => Object.getOwnPropertyDescriptor(Object.getPrototypeOf(doc), name)?.get ?? Object.getOwnPropertyDescriptor(win.Document?.prototype ?? {}, name)?.get;
  const really = own('hidden');
  if (!really || win.top === win.self) return () => undefined;
  let away = false;
  const hidden = () => away || really.call(doc);
  Object.defineProperty(doc, 'hidden', { configurable: true, get: hidden });
  Object.defineProperty(doc, 'visibilityState', { configurable: true, get: () => (hidden() ? 'hidden' : 'visible') });
  const listen = (e) => {
    // Only the frame above is believed, and an app always has a real origin, which another sandboxed page never has.
    // A turned game has its own outer page above it, which has checked the same thing.
    if (e.source !== win.parent || (!win.__slimTurned && (!e.origin || e.origin === 'null'))) return;
    if (e.data?.type !== VISIBLE_MESSAGE || typeof e.data.visible !== 'boolean') return;
    const was = hidden();
    away = !e.data.visible;
    if (hidden() !== was) doc.dispatchEvent(new win.Event('visibilitychange'));
  };
  win.addEventListener('message', listen);
  return () => win.removeEventListener('message', listen);
}

if (globalThis.document) followHost();
