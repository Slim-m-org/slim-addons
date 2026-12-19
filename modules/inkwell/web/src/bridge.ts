// Offers a picture to the app, which asks the player before it writes anything; a page cannot download by itself.
export type SaveState = 'asking' | 'saved' | 'cancelled' | 'unavailable' | 'old';

interface Native { postMessage(text: string): void }

function nativeBridge(): Native | null {
  const g = globalThis as unknown as { chrome?: { webview?: Native }; webkit?: { messageHandlers?: { slimm?: Native } } };
  return g.chrome?.webview ?? g.webkit?.messageHandlers?.slimm ?? null;
}

const framed = (): boolean => globalThis.parent !== (globalThis as unknown as Window);

// The app answers from the frame around us, or from a desktop runner's own script, which has no sender or is this window.
const fromApp = (e: MessageEvent): boolean => !e.source || e.source === globalThis.parent || e.source === (globalThis as unknown as Window);

// A button only makes sense where something could answer: inside the app's frame or a desktop runner.
export const canOfferSave = (): boolean => framed() || nativeBridge() !== null;

const ANSWER_MS = 1500;
// A reply later than that is still taken: the player may take a while over the app's own prompt.
const LISTEN_MS = 10 * 60 * 1000;
const REPLY = new Set(['asking', 'saved', 'cancelled', 'unavailable']);

export function savePicture(name: string, dataUrl: string, onState: (s: SaveState) => void): void {
  const png = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const message = { type: 'slimm:save-picture', name, png };
  let heard = false;
  const listen = (e: MessageEvent): void => {
    if (!fromApp(e)) return;
    const d = e.data as { type?: string; result?: string } | null;
    if (d?.type !== 'slimm:saved' || !d.result || !REPLY.has(d.result)) return;
    heard = true;
    onState(d.result as SaveState);
    if (d.result !== 'asking') globalThis.removeEventListener('message', listen);
  };
  globalThis.addEventListener('message', listen);
  const native = nativeBridge();
  if (native) native.postMessage(JSON.stringify(message));
  else globalThis.parent.postMessage(message, '*');
  setTimeout(() => {
    if (!heard) onState('old');
  }, ANSWER_MS);
  setTimeout(() => globalThis.removeEventListener('message', listen), LISTEN_MS);
}
