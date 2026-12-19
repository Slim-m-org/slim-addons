import * as C from './consts.ts';

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

export const dot = (slot: number): string => `<span class="dot" style="background:${C.COLORS[slot] ?? '#fff'}"></span>`;
