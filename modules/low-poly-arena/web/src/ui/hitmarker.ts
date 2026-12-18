export type HitShape = 'body' | 'head' | 'armor' | 'foe' | 'kill';

// Each confirmed hit has its own shape and colour; a guess made before the host answers is thin and grey.
const CSS = `
#hit2{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
#hit2 i{position:absolute;left:-1.5px;top:-14px;width:3px;height:9px;opacity:0;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.7),0 0 6px rgba(0,0,0,.55)}
#hit2 u{position:absolute;left:-14px;top:-14px;width:28px;height:28px;border:2px solid #fff;border-radius:50%;opacity:0;box-shadow:0 0 0 1px rgba(0,0,0,.6),inset 0 0 0 1px rgba(0,0,0,.45)}
#hit2 s{position:absolute;left:-6px;top:-30px;width:0;height:0;opacity:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:9px solid #ffb02e;filter:drop-shadow(0 0 1px #000) drop-shadow(0 0 3px rgba(0,0,0,.8))}
#hit2 i:nth-of-type(1){transform:rotate(45deg) translateY(-3px)}
#hit2 i:nth-of-type(2){transform:rotate(135deg) translateY(-3px)}
#hit2 i:nth-of-type(3){transform:rotate(225deg) translateY(-3px)}
#hit2 i:nth-of-type(4){transform:rotate(315deg) translateY(-3px)}
#hit2.on i{animation:hit2tick .34s ease-out forwards}
#hit2.on u,#hit2.on s{animation:hit2ring .34s ease-out forwards}
#hit2.head i{background:#ff9a1f;height:13px;width:4px}
#hit2.head s{opacity:1;animation:hit2ring .42s ease-out forwards}
#hit2.armor i{background:#7fd0ff;height:7px;width:5px;left:-2.5px}
#hit2.armor i:nth-of-type(1){transform:rotate(0deg) translateY(-3px)}
#hit2.armor i:nth-of-type(2){transform:rotate(90deg) translateY(-3px)}
#hit2.armor i:nth-of-type(3){transform:rotate(180deg) translateY(-3px)}
#hit2.armor i:nth-of-type(4){transform:rotate(270deg) translateY(-3px)}
#hit2.foe i{background:#ffd23f}
#hit2.foe u{border-color:#ffd23f;border-radius:3px;transform:rotate(45deg);width:20px;height:20px;left:-10px;top:-10px}
#hit2.kill i{background:#ff3b30;height:16px;width:4px}
#hit2.kill u{border-color:#ff3b30}
#hit2.on.kill i,#hit2.on.kill u{animation-duration:.6s}
#hit2.guess i{background:#e8e8e8;opacity:.6;width:2px;left:-1px;animation:hit2guess .16s linear forwards}
#hit2.guess u,#hit2.guess s{display:none}
@keyframes hit2tick{0%{opacity:1;transform:var(--r) translateY(-1px) scale(1.5)}25%{opacity:1;transform:var(--r) translateY(-4px) scale(1)}100%{opacity:0;transform:var(--r) translateY(-9px) scale(.9)}}
@keyframes hit2ring{0%{opacity:1;scale:.5}100%{opacity:0;scale:1.7}}
@keyframes hit2guess{0%{opacity:.65}100%{opacity:0}}
@media(prefers-reduced-motion:reduce){#hit2.on i,#hit2.on u,#hit2.on s{animation-duration:.2s}}
`;

const ROT = ['rotate(45deg)', 'rotate(135deg)', 'rotate(225deg)', 'rotate(315deg)'];
const ROT_PLUS = ['rotate(0deg)', 'rotate(90deg)', 'rotate(180deg)', 'rotate(270deg)'];

export class HitMarker {
  readonly root = document.createElement('div');
  private readonly ticks: HTMLElement[] = [];

  constructor(parent: HTMLElement) {
    this.root.id = 'hit2';
    for (let i = 0; i < 4; i++) this.ticks.push(this.root.appendChild(document.createElement('i')));
    this.root.append(document.createElement('u'), document.createElement('s'));
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    parent.appendChild(this.root);
  }

  show(shape: HitShape, guess = false, power = 1): void {
    this.root.style.scale = String(guess ? 1 : power);
    const plus = shape === 'armor';
    this.ticks.forEach((t, i) => t.style.setProperty('--r', `${plus ? ROT_PLUS[i] : ROT[i]}`));
    this.root.className = '';
    // Reading the size restarts the animations.
    void this.root.offsetWidth;
    this.root.className = guess ? 'on guess' : `on ${shape}`;
  }
}
