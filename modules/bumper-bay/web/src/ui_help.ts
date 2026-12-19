import * as C from './consts.ts';
import { pickupIcon } from './draw_items.ts';
import { ICON } from './icons.ts';
import { ARENAS } from './arena.ts';
import { MODES, MODIFIERS } from './rules.ts';

const PICK_TEXT = [
  `Much heavier for ${C.HEAVY_TIME} seconds. Hard to shove, slower to turn.`,
  `A burst of speed for ${C.TURBO_TIME} seconds, and your dash recharges twice as fast.`,
  'Hold it, then drop it. Any rival who rolls over it is flung outward. It never throws you or your team.',
  `For ${C.BUBBLE_TIME} seconds hits barely move you, and boats that ram you bounce off.`,
  'Held until used. Throws every boat near you outward.',
  `Held until used. Plants you in place for ${C.ANCHOR_TIME} seconds: nothing can move you.`,
  `For ${C.POGO_TIME} seconds you hop again almost at once, and landings hit much harder.`,
  `Saves you from falling in, once, within ${C.BUOY_TIME} seconds.`,
];

const pickRow = (kind: number): string =>
  `<div class="pk"><canvas width="80" height="80" data-pk="${kind}" aria-hidden="true"></canvas><div><b>${C.PICK_NAMES[kind]}</b><span>${PICK_TEXT[kind]}</span></div></div>`;

export function helpHtml(): string {
  const picks = C.PICK_NAMES.map((_, i) => pickRow(i)).join('');
  const list = (items: ReadonlyArray<{ name: string; blurb: string }>): string => items.map((x) => `<li><b>${x.name}</b> - ${x.blurb}</li>`).join('');
  return `<div class="ui-sheet">
      <header><h2>How to play</h2><button class="ui-btn ui-btn--icon ui-btn--ghost" data-act="close" aria-label="Close">${ICON.close}</button></header>
      <p class="hint" style="font-size:15px;color:#cfe3f8">Everyone drives a round bumper boat on water that keeps draining. Knock the others over the edge. The host picks a mode, an arena and a twist in the lobby.</p>
      <div><h3>Controls</h3><div class="help-grid">
        <div class="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows</div><div>Steer. Boats slide, so brake early near the edge.</div>
        <div class="keys"><kbd>Space</kbd></div><div>Dash. A dash hits much harder, then recharges.</div>
        <div class="keys"><kbd>Shift</kbd></div><div>Hop. Rams pass under you for half a second, and your landing shoves boats beside you. It recharges.</div>
        <div class="keys"><kbd>E</kbd></div><div>Use the item you hold.</div>
        <div class="keys">Controller</div><div>Left stick steers, A or the trigger dashes, B hops, X uses an item.</div>
        <div class="keys">Touch</div><div>Drag on the left to steer, tap Dash, Hop and Item on the right.</div>
      </div></div>
      <div><h3>Out of the water?</h3><p class="hint">Click or tap a boat still afloat to back it, or press Q (A on a controller) to step through them. A pennant in your colour sits over it. If it wins the round, you called it, and the results count your calls.</p></div>
      <div><h3>Pickups</h3><div class="pk-list">${picks}</div></div>
      <div><h3>Modes</h3><ul class="plain">${list(MODES)}</ul></div>
      <div><h3>Arenas</h3><ul class="plain">${list(ARENAS)}</ul></div>
      <div><h3>Twists</h3><ul class="plain">${list(MODIFIERS)}</ul></div>
      <p class="hint">Tip: the dashed line shows where the edge will be in a few seconds.</p>
    </div>`;
}

export function paintPickIcons(root: HTMLElement): void {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-pk]').forEach((c) => {
    const g = c.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height / 2);
    g.fillStyle = '#d9ecff';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 36, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    pickupIcon(g, Number(c.dataset.pk), 58);
    g.setTransform(1, 0, 0, 1, 0, 0);
  });
}
