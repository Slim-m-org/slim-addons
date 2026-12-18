// A bad line between a page and the dev relay: delay, jitter and loss, in front of any local port.
// A websocket cannot lose a message, so a lost packet is a stall while it is sent again, and the stream stays in order.
import net from 'node:net';

// delay and jitter are one way, in ms; loss is the chance that a chunk waits one retransmit (stallMs) before it gets through.
export async function startNetem(target, { delay = 0, jitter = 0, loss = 0, stallMs = 220 } = {}) {
  const server = net.createServer((client) => {
    const upstream = net.connect(target, '127.0.0.1');
    for (const [from, to] of [[client, upstream], [upstream, client]]) {
      let last = 0;
      from.on('data', (chunk) => {
        const wait = delay + (Math.random() * 2 - 1) * jitter + (Math.random() < loss ? stallMs : 0);
        // Never overtake the chunk before it.
        last = Math.max(last, Date.now() + Math.max(0, wait));
        setTimeout(() => { if (!to.destroyed) to.write(chunk); }, last - Date.now());
      });
      from.on('close', () => setTimeout(() => to.destroy(), last - Date.now() + 1));
      from.on('error', () => to.destroy());
    }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { port: server.address().port, close: () => new Promise((ok) => { server.closeAllConnections?.(); server.close(ok); }) };
}
