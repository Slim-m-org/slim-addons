export interface Params { ticket: string; socket: string; test: boolean; solo: boolean; theme: 'light' | 'dark' }

// The app passes everything in the page address; a missing or odd theme means dark.
export function parseParams(hash: string): Params {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const socket = q.get('s') ?? '';
  return {
    ticket: (q.get('t') ?? '').slice(0, 512),
    socket: /^wss?:\/\//.test(socket) ? socket.slice(0, 1024) : '',
    test: q.get('test') === '1',
    solo: q.get('solo') === '1',
    theme: q.get('theme') === 'light' ? 'light' : 'dark',
  };
}
