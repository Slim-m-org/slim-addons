const CSS = `
#edge{position:absolute;inset:0;pointer-events:none;opacity:0}
#edge.low{opacity:.5;background:radial-gradient(ellipse at center,rgba(255,40,30,0) 55%,rgba(255,40,30,.5) 100%);animation:lowhp var(--beat,1.1s) ease-in-out infinite}
#edge.health{background:radial-gradient(ellipse at center,rgba(90,220,140,0) 60%,rgba(90,220,140,.4) 100%);animation:edgepulse .5s ease-out}
#edge.ammo{background:radial-gradient(ellipse at center,rgba(245,180,70,0) 60%,rgba(245,180,70,.38) 100%);animation:edgepulse .5s ease-out}
@keyframes lowhp{0%,100%{opacity:.28}50%{opacity:.62}}
@keyframes edgepulse{0%{opacity:1}100%{opacity:0}}
#ammo.low #ammonum{color:var(--warm)}
#ammo.empty{border-color:var(--danger-border)}
#ammo.empty #ammonum{color:var(--danger)}
#ammo .hint{font-size:var(--fs-caption);color:var(--danger);height:0;overflow:hidden;opacity:0;transition:opacity .15s}
#ammo.empty .hint{height:auto;opacity:1}
#ammo.filled{animation:filled .4s ease-out}
@keyframes filled{0%{border-color:var(--accent)}100%{border-color:var(--border)}}
@media(prefers-reduced-motion:reduce){#edge.low{animation:none;opacity:.4}#edge.health,#edge.ammo{animation:none;opacity:0}#ammo.filled{animation:none}}
`;

let styled = false;

const node = (tag: string, id: string): HTMLElement => {
  const e = document.createElement(tag);
  e.id = id;
  return e;
};

export type EdgeKind = 'health' | 'ammo';

export const LOW_HEALTH = 30;

// What the panel says under an empty magazine.
export function emptyText(reloading: boolean, reserve: number): string {
  if (reloading) return 'Reloading';
  return reserve > 0 ? 'Reload' : 'No ammo left';
}

// The magazine's state: empty at 0, low at a quarter or less, and nothing for a blade, which comes in as -1.
export function ammoState(mag: number, size: number): '' | 'low' | 'empty' {
  if (mag < 0) return '';
  if (mag === 0) return 'empty';
  return mag <= Math.max(1, Math.floor(size * 0.25)) ? 'low' : '';
}

// Seconds between pulses of the low health edge: slower at the line, quicker the nearer death.
export const beatSeconds = (hp: number): number => 0.7 + (Math.min(hp, LOW_HEALTH) / LOW_HEALTH) * 0.7;

// What the player's own state looks like at the edges of the screen: low health, a pickup, the gun running dry.
export class Feedback {
  private readonly edge = node('div', 'edge');
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lowNow = false;
  private ammoState = '';
  private wasReloading = false;

  constructor(parent: HTMLElement, private readonly ammoPanel: HTMLElement) {
    if (!styled) {
      styled = true;
      const s = document.createElement('style');
      s.textContent = CSS;
      document.head.appendChild(s);
    }
    parent.appendChild(this.edge);
    const hint = document.createElement('div');
    hint.className = 'hint';
    this.ammoPanel.appendChild(hint);
  }

  // Under a third of your health the screen edge breathes, faster as it gets worse.
  health(hp: number, alive: boolean): void {
    const low = alive && hp > 0 && hp <= LOW_HEALTH;
    if (low === this.lowNow && !low) return;
    this.lowNow = low;
    if (low) {
      this.edge.style.setProperty('--beat', `${beatSeconds(hp).toFixed(2)}s`);
      this.edge.className = 'low';
    } else if (this.edge.className === 'low') this.edge.className = '';
  }

  // A pickup flashes the edge in the colour of what you took.
  pickup(kind: EdgeKind): void {
    if (this.edge.className === 'low') return;
    this.edge.className = '';
    void this.edge.offsetWidth;
    this.edge.className = kind;
    globalThis.clearTimeout(this.timer);
    this.timer = globalThis.setTimeout(() => {
      if (this.edge.className !== 'low') this.edge.className = '';
    }, 520);
  }

  // The count turns amber when the magazine is nearly gone, red and says so when it is empty, and the panel blinks when a reload ends.
  ammo(mag: number, size: number, reserve: number, reloading: boolean): void {
    const state = ammoState(mag, size);
    if (state !== this.ammoState) {
      this.ammoPanel.classList.toggle('low', state === 'low');
      this.ammoPanel.classList.toggle('empty', state === 'empty');
      this.ammoState = state;
    }
    const hint = this.ammoPanel.querySelector('.hint');
    const text = state === 'empty' ? emptyText(reloading, reserve) : '';
    if (hint && hint.textContent !== text) hint.textContent = text;
    if (this.wasReloading && !reloading && mag > 0) {
      this.ammoPanel.classList.remove('filled');
      void this.ammoPanel.offsetWidth;
      this.ammoPanel.classList.add('filled');
    }
    this.wasReloading = reloading;
  }
}
