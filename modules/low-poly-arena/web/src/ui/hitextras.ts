import type { HitShape } from './hitmarker.ts';

const CSS = `
#dnums{position:absolute;inset:0;pointer-events:none;overflow:hidden}
#dnums b{position:absolute;left:0;top:0;font:700 18px var(--mono);color:#fff;text-shadow:0 0 3px #000,0 1px 4px rgba(0,0,0,.8);animation:dnum .8s ease-out forwards;will-change:transform,opacity}
#dnums b.head{color:#ffb02e;font-size:22px}
#dnums b.kill{color:#ff5a4d;font-size:24px}
#dnums b.armor{color:#8fd8ff}
@keyframes dnum{0%{opacity:0;translate:0 0}12%{opacity:1}100%{opacity:0;translate:0 -46px}}
#killline{position:absolute;left:50%;top:57%;transform:translateX(-50%);text-align:center;opacity:0;pointer-events:none;white-space:nowrap;text-shadow:0 0 4px #000,0 2px 8px rgba(0,0,0,.8)}
#killline b{display:block;font:700 20px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:#ff5a4d}
#killline span{display:block;margin-top:2px;font:600 14px var(--mono);color:#fff}
#killline.on{animation:killline 1.1s ease-out forwards}
@keyframes killline{0%{opacity:0;scale:1.25}10%{opacity:1;scale:1}70%{opacity:1}100%{opacity:0}}
#arcs{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
#arcs b{position:absolute;left:-90px;top:-210px;width:180px;height:60px;border-radius:50%;background:radial-gradient(ellipse at 50% 100%,rgba(255,40,30,.95),rgba(255,40,30,0) 70%);filter:drop-shadow(0 0 5px rgba(0,0,0,.8));transform-origin:90px 210px}
@media(prefers-reduced-motion:reduce){#dnums b{animation-duration:.4s}#killline.on{animation:none;opacity:1}}
`;

let styled = false;
function style(): void {
  if (styled) return;
  styled = true;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.appendChild(s);
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, id = '', cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (id) e.id = id;
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

const MAX_NUMBERS = 8;

// Damage figures float up from where the shot landed; they are only drawn when the player asks for them.
export class DamageNumbers {
  private readonly layer = node('div', 'dnums');

  constructor(parent: HTMLElement) {
    style();
    parent.appendChild(this.layer);
  }

  show(x: number, y: number, dmg: number, shape: HitShape): void {
    const b = node('b', '', shape === 'body' || shape === 'foe' ? '' : shape, String(Math.round(dmg)));
    b.style.transform = `translate(${Math.round(x + (Math.random() - 0.5) * 24)}px,${Math.round(y)}px)`;
    this.layer.appendChild(b);
    window.setTimeout(() => b.remove(), 850);
    while (this.layer.children.length > MAX_NUMBERS) this.layer.firstElementChild?.remove();
  }
}

// A short line at the middle of the screen when you take somebody out.
export class KillLine {
  private readonly box = node('div', 'killline');
  private readonly head = node('b');
  private readonly sub = node('span');

  constructor(parent: HTMLElement) {
    style();
    this.box.append(this.head, this.sub);
    parent.appendChild(this.box);
  }

  show(name: string, detail: string): void {
    this.head.textContent = 'Eliminated';
    this.sub.textContent = detail ? `${name}  ${detail}` : name;
    this.box.className = '';
    // Reading the size restarts the animation.
    void this.box.offsetWidth;
    this.box.className = 'on';
  }
}

interface Arc { el: HTMLElement; at: number; world: number; life: number }

const ARC_MAX = 5;

// Wedges that point at whoever hurt you and keep pointing at them as you turn.
export class DamageArcs {
  private readonly layer = node('div', 'arcs');
  private readonly arcs: Arc[] = [];

  constructor(parent: HTMLElement) {
    style();
    parent.appendChild(this.layer);
  }

  // `world` is the direction of the attacker in the world, as a yaw.
  add(world: number, dmg: number, nowMs: number): void {
    const el = node('b');
    const power = Math.min(1.5, 0.75 + dmg / 55);
    el.style.scale = `${power} ${0.8 + power * 0.5}`;
    this.layer.appendChild(el);
    this.arcs.push({ el, at: nowMs, world, life: 900 + Math.min(dmg, 60) * 8 });
    while (this.arcs.length > ARC_MAX) this.arcs.shift()?.el.remove();
  }

  update(camYaw: number, nowMs: number): void {
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      const age = nowMs - a.at;
      if (age > a.life) {
        a.el.remove();
        this.arcs.splice(i, 1);
        continue;
      }
      a.el.style.opacity = String(1 - (age / a.life) ** 2);
      a.el.style.transform = `rotate(${((camYaw - a.world) * 180) / Math.PI}deg)`;
    }
  }
}
