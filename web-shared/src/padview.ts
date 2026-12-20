// How the on screen pad looks. Every game draws its buttons with this, so a thumb learns them once.
import { ARC_SIZE, MAIN_SIZE, padScale, type Spot } from './padlayout.ts';
import { PAD_ICONS, type PadIcon } from './padicons.ts';

export interface PadButton {
  id: string;
  label: string;
  icon: PadIcon;
  spot: Spot;
  // Dragging on from this button turns the view too.
  turns?: boolean;
}

// Spelled out in full: the build looks for these to hand a turned game the right sides.
const SAFE = { left: 'env(safe-area-inset-left,0px)', right: 'env(safe-area-inset-right,0px)', bottom: 'env(safe-area-inset-bottom,0px)' };

export const PAD_CSS = `
.sp-btn{position:absolute;right:calc(var(--sp-k,1)*var(--x)*1px + ${SAFE.right});bottom:calc(var(--sp-k,1)*var(--y)*1px + ${SAFE.bottom});width:calc(var(--sp-k,1)*var(--d)*1px);height:calc(var(--sp-k,1)*var(--d)*1px);transform:translate(50%,50%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;margin:0;padding:0;border:0;border-radius:50%;background:rgba(15,17,19,.62);box-shadow:inset 0 0 0 1.5px rgba(236,237,239,.5);color:#ecedef;font:600 11px/1 var(--font,system-ui,sans-serif);pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;cursor:default}
.sp-btn svg{width:calc(var(--sp-k,1)*20px);height:calc(var(--sp-k,1)*20px);fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.sp-btn span{pointer-events:none;white-space:nowrap;text-shadow:0 1px 2px rgba(0,0,0,.7)}
.sp-btn.main{box-shadow:inset 0 0 0 2.5px var(--accent,#58b4d8);font-size:14px}
.sp-btn.main svg{width:calc(var(--sp-k,1)*30px);height:calc(var(--sp-k,1)*30px)}
.sp-btn.on{background:var(--accent,#58b4d8);color:var(--accent-on,#070e12)}
.sp-btn.on span{text-shadow:none}
.sp-btn.wait{color:rgba(236,237,239,.55)}
.sp-btn.wait::after{content:'';position:absolute;inset:0;border-radius:50%;pointer-events:none;background:conic-gradient(var(--accent,#58b4d8) calc(var(--c,0)*360deg),transparent 0);-webkit-mask:radial-gradient(closest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(closest-side,transparent calc(100% - 4px),#000 calc(100% - 3px))}
.sp-stick,.sp-rest{position:absolute;width:calc(var(--sp-k,1)*116px);height:calc(var(--sp-k,1)*116px);border-radius:50%;pointer-events:none;transform:translate(-50%,-50%)}
.sp-stick{background:rgba(15,17,19,.5);box-shadow:inset 0 0 0 2px rgba(236,237,239,.55)}
.sp-rest{left:calc(var(--sp-k,1)*92px + ${SAFE.left});bottom:calc(var(--sp-k,1)*92px + ${SAFE.bottom});transform:translate(-50%,50%);background:rgba(15,17,19,.35);box-shadow:inset 0 0 0 2px rgba(236,237,239,.35)}
.sp-knob{position:absolute;left:50%;top:50%;width:44%;height:44%;margin:-22% 0 0 -22%;border-radius:50%;background:rgba(236,237,239,.75)}
.sp-stick .sp-knob{background:var(--accent,#58b4d8)}
.sp-pad{position:fixed;inset:0;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none}
.sp-pad[hidden]{display:none}
.sp-look,.sp-zone{position:absolute;pointer-events:auto;touch-action:none}
.sp-look{inset:0}
.sp-zone{left:0;bottom:0;width:42%;height:78%}
`;

let styled = false;

/** Puts the pad's look in the page once, and keeps its size right. */
export function installPadStyle(doc: Document = document): void {
  if (styled) return;
  styled = true;
  const style = doc.createElement('style');
  style.textContent = PAD_CSS;
  doc.head.appendChild(style);
  const size = (): void => doc.documentElement.style.setProperty('--sp-k', padScale(innerWidth, innerHeight).toFixed(3));
  addEventListener('resize', size);
  size();
}

const SVG = 'http://www.w3.org/2000/svg';

export function padIcon(name: PadIcon): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of PAD_ICONS[name]) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

export function padButton(b: PadButton): HTMLButtonElement {
  const e = document.createElement('button');
  e.type = 'button';
  e.className = b.spot.size >= MAIN_SIZE ? 'sp-btn main' : 'sp-btn';
  e.dataset.pad = b.id;
  e.setAttribute('aria-label', b.label);
  e.style.cssText = `--x:${b.spot.right.toFixed(1)};--y:${b.spot.bottom.toFixed(1)};--d:${b.spot.size || ARC_SIZE}`;
  const word = document.createElement('span');
  word.textContent = b.label;
  e.append(padIcon(b.icon), word);
  return e;
}
