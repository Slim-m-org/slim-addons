export interface Params { ticket: string; socket: string; theme: 'light' | 'dark'; solo: boolean; test: boolean }

export function readParams(): Params {
  let raw = '';
  try { raw = location.hash.slice(1); } catch { raw = ''; }
  const q = new URLSearchParams(raw);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the page may not rewrite its URL */ }
  const socket = q.get('s') ?? '';
  return { ticket: (q.get('t') ?? '').slice(0, 512), socket: /^wss?:\/\//.test(socket) ? socket.slice(0, 1024) : '', theme: q.get('theme') === 'light' ? 'light' : 'dark', solo: q.get('solo') === '1', test: q.get('test') === '1' };
}
