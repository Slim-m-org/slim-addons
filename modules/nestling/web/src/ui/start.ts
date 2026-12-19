import { drawBird, drawHabitat, LOOKS } from '../art/index.ts';
import { h, setText } from '../../../../../web-shared/src/dom.ts';
import { leaveButton } from '../../../../../web-shared/src/leavebutton.ts';

export interface StartActions { enter(): void; tutorial(): void; rules(): void; settings(): void }
export interface StartView { online: boolean; detail: string; here: number; running: boolean }

const COVER = [['forest', 'robin'], ['wetland', 'kingfisher'], ['grassland', 'skylark'], ['mountain', 'puffin']] as const;

function cover(): HTMLCanvasElement {
  const c = h('canvas', { class: 'cover', attrs: { 'aria-hidden': 'true' } });
  const w = 560;
  const hh = 245;
  c.width = w * 2;
  c.height = hh * 2;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.scale(2, 2);
  const cell = w / COVER.length;
  COVER.forEach(([kind, id], i) => {
    drawHabitat(ctx, kind, i * cell, 0, cell, hh);
    const look = LOOKS[id];
    if (look) drawBird(ctx, look, i * cell + cell / 2, hh * 0.58, cell * 0.95);
  });
  return c;
}

export class StartScreen {
  readonly el = h('section', { class: 'screen start on' });
  private readonly status = h('div', { class: 'status' });
  private readonly play = h('button', { class: 'ui-btn ui-btn--primary ui-btn--lg', text: 'Play' });

  constructor(a: StartActions) {
    this.play.addEventListener('click', () => a.enter());
    this.el.append(h('div', { class: 'ui-panel hero' },
      cover(),
      h('h1', { class: 'ui-title hero-title', text: 'Nestling' }),
      h('p', { class: 'ui-muted', text: 'Welcome birds to a valley of canopy, reeds, heath and crag. Chain their talents, nest well, and finish the season with the richest valley.' }),
      h('div', { class: 'row' }, this.play,
        h('button', { class: 'ui-btn', text: 'Learn to play', on: { click: () => a.tutorial() } }),
        h('button', { class: 'ui-btn', text: 'Rules', on: { click: () => a.rules() } }),
        h('button', { class: 'ui-btn', text: 'Settings', on: { click: () => a.settings() } }),
        leaveButton()),
      this.status));
  }

  update(v: StartView): void {
    this.play.disabled = !v.online;
    this.status.classList.toggle('bad', !v.online && v.detail !== '');
    if (!v.online) setText(this.status, v.detail || 'Connecting...');
    else if (v.running) setText(this.status, 'A game is in progress. Press Play to join the table.');
    else setText(this.status, v.here <= 1 ? 'You are the first one here. Press Play to start a table.' : `${v.here} here already. Press Play to join them.`);
    setText(this.play, v.running ? 'Join the game' : 'Play');
  }
}
