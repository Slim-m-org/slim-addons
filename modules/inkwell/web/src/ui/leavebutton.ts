import { STUCK_TEXT, leaveApp } from '../leave.js';
import { h } from './dom.ts';

export function leaveButton(): HTMLButtonElement {
  const b = h('button', { class: 'ui-btn', text: 'Leave game', on: { click: () => leaveApp(() => { b.textContent = STUCK_TEXT; }) } });
  return b;
}
