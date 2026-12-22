/**
 * Opens the page's socket from the ticket in its address, and takes the same seat back after a drop.
 * `onFrame` gets every parsed frame; `onEnd` gets a sentence once the connection is over for good.
 */

const RETRY_MS = 1000;
const SEAT_KEPT_MS = 28000;
// A loaded page can miss the relay's hello window; the ticket outlives it, so the first socket may be redone.
const FIRST_TRIES = 3;
const FIRST_WINDOW_MS = 100000;

const ENDINGS = {
  replaced: 'This is open in another window.',
  room_full: 'The room is full.',
  removed: 'You no longer have access to this.',
  module_off: 'This app was turned off or updated.',
};

/** The socket the app named, which must be on the server this page came from. */
function socketAddress(text) {
  const url = new URL(text);
  if (url.host !== location.host || !/^wss?:$/.test(url.protocol)) throw new Error('not this server');
  return `${url.protocol}//${location.host}${url.pathname}`;
}

export function connect({ onFrame, onDrop, onEnd }) {
  const params = new URLSearchParams(location.hash.slice(1));
  const address = socketAddress(params.get('s'));
  let opening = { ticket: params.get('t') };
  let socket = null;
  let resume = null;
  let droppedAt = 0;
  let over = false;
  let tries = 1;
  const startedAt = Date.now();

  function end(reason) {
    over = true;
    onEnd(ENDINGS[reason] ?? 'The connection was lost. Close this and open it again.');
  }

  function open() {
    const ws = new WebSocket(address);
    socket = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 1, ...opening }));
    ws.onmessage = ({ data }) => {
      const frame = JSON.parse(data);
      if (frame.t === 'welcome') {
        resume = frame.resume;
        droppedAt = 0;
      }
      if (!resume && frame.t === 'bye' && frame.reason === 'too_slow') return ws.close();
      if (frame.t === 'bye') return end(frame.reason);
      onFrame(frame);
    };
    ws.onclose = () => {
      if (over) return;
      if (!resume && tries < FIRST_TRIES && Date.now() - startedAt <= FIRST_WINDOW_MS) {
        tries++;
        setTimeout(open, RETRY_MS);
        return;
      }
      onDrop();
      droppedAt ||= Date.now();
      if (!resume || Date.now() - droppedAt > SEAT_KEPT_MS) return end();
      opening = { resume };
      setTimeout(open, RETRY_MS);
    };
  }

  open();
  return (frame) => {
    if (socket.readyState !== WebSocket.OPEN) throw new Error('not connected');
    socket.send(JSON.stringify(frame));
  };
}
