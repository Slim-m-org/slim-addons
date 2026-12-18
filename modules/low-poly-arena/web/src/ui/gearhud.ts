import { el } from './ui.ts';
import { BLAST_R } from '../grenades.ts';

const CSS = `
#gear{position:absolute;right:22px;bottom:122px;display:flex;flex-direction:column;align-items:flex-end;gap:5px;padding:7px 12px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
#gear .row{display:flex;align-items:center;gap:8px}
#gear kbd{font-size:11px;padding:0 6px}
#gear .pip{width:12px;height:19px;border-radius:5px 5px 4px 4px;background:#6c7a52;box-shadow:inset 0 -5px 0 rgba(0,0,0,.25),0 0 0 1px rgba(0,0,0,.5);position:relative;transition:opacity .15s,transform .15s}
#gear .pip::before{content:"";position:absolute;left:3px;top:-5px;width:6px;height:5px;border-radius:2px 2px 0 0;background:#9aa2ad}
#gear .pip.off{opacity:.18;transform:scale(.8)}
#gear .fuse{width:100%;height:4px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden}
#gear .fuse div{height:100%;width:100%;background:var(--warm);transform-origin:left}
#gear .fuse.hot div{background:var(--danger)}
#zipHint{position:absolute;left:50%;bottom:168px;transform:translateX(-50%);padding:6px 14px;font-size:14px;white-space:nowrap}
#zipHint kbd{margin-right:6px}
.nm{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none}
.nm b{position:absolute;left:-13px;top:-13px;width:26px;height:26px;border-radius:50%;border:3px solid var(--warm);box-shadow:0 0 0 1px rgba(0,0,0,.6),0 0 14px rgba(245,160,74,.7);animation:nm .5s ease-in-out infinite alternate}
.nm.hot b{border-color:var(--danger);box-shadow:0 0 0 1px rgba(0,0,0,.6),0 0 16px rgba(255,90,77,.85)}
.nm b::after{content:"";position:absolute;left:8px;top:3px;width:4px;height:12px;background:currentColor;border-radius:2px;color:var(--warm)}
.nm.hot b::after{color:var(--danger)}
.nm span{position:absolute;left:-30px;top:16px;width:60px;text-align:center;font:700 11px ui-monospace,Menlo,Consolas,monospace;color:#fff;text-shadow:0 1px 3px #000}
.nm i{position:absolute;left:-9px;top:-9px;width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:22px solid var(--warm);filter:drop-shadow(0 0 3px rgba(0,0,0,.8))}
.nm.hot i{border-bottom-color:var(--danger)}
@keyframes nm{from{transform:scale(.88)}to{transform:scale(1.1)}}
@media(prefers-reduced-motion:reduce){.nm b{animation:none}}
`;

export interface Threat { x: number; y: number; visible: boolean; bearing: number; metres: number }

// What the grenade hand and the zipline put on screen: the count, the fuse while cooking, a prompt, and a marker for each live grenade near you.
export class GearHud {
  private readonly box = el('div', 'gear', 'panel hidden');
  private readonly pips = [el('i', '', 'pip'), el('i', '', 'pip')];
  private readonly fuse = el('div', '', 'fuse');
  private readonly meleeKey = el('kbd', '', '', 'V');
  private readonly meleeText = el('span');
  private readonly fuseBar = el('div');
  private readonly hint = el('div', 'zipHint', 'panel hidden');
  private readonly marks: HTMLElement[] = [];
  private readonly layer = el('div', '', 'hud');

  constructor(parent: HTMLElement) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const row = el('div', '', 'row');
    row.append(el('kbd', '', '', 'G'), ...this.pips);
    this.fuse.appendChild(this.fuseBar);
    const melee = el('div', '', 'row');
    melee.append(this.meleeKey, this.meleeText);
    this.box.append(row, this.fuse, melee);
    this.layer.append(this.box, this.hint);
    parent.appendChild(this.layer);
  }

  // `cook` is the fuse still left from 0 to 1, or -1 when no pin is out.
  setGrenades(count: number, shown: boolean, cook: number): void {
    this.box.classList.toggle('hidden', !shown);
    this.pips.forEach((p, i) => p.classList.toggle('off', i >= count));
    this.fuse.style.visibility = cook >= 0 ? 'visible' : 'hidden';
    if (cook >= 0) {
      this.fuseBar.style.transform = `scaleX(${Math.max(0, Math.min(1, cook))})`;
      this.fuse.classList.toggle('hot', cook < 0.34);
    }
  }

  // The key of the quick melee, named where the weapon is.
  setMelee(key: string, text: string): void {
    if (this.meleeKey.textContent !== key) this.meleeKey.textContent = key;
    if (this.meleeText.textContent !== text) this.meleeText.textContent = text;
  }

  setHint(key: string, text: string | null): void {
    this.hint.classList.toggle('hidden', text === null);
    if (text === null) return;
    this.hint.textContent = '';
    this.hint.append(el('kbd', '', '', key), document.createTextNode(text));
  }

  setThreats(list: Threat[], w: number, h: number): void {
    while (this.marks.length < list.length) {
      const m = el('div', '', 'nm');
      m.append(el('i'), el('b'), el('span'));
      this.layer.appendChild(m);
      this.marks.push(m);
    }
    const ring = Math.min(w, h) * 0.34;
    this.marks.forEach((m, i) => {
      const t = list[i];
      m.style.display = t ? 'block' : 'none';
      if (!t) return;
      const onScreen = t.visible && t.x > 30 && t.x < w - 30 && t.y > 30 && t.y < h - 30;
      m.classList.toggle('hot', t.metres < BLAST_R);
      const dot = m.children[1] as HTMLElement;
      const arrow = m.children[0] as HTMLElement;
      const label = m.children[2] as HTMLElement;
      dot.style.display = onScreen ? 'block' : 'none';
      arrow.style.display = onScreen ? 'none' : 'block';
      label.textContent = `${Math.round(t.metres)} m`;
      if (onScreen) m.style.transform = `translate(${t.x}px,${t.y}px)`;
      else {
        m.style.transform = `translate(${w / 2 + Math.sin(t.bearing) * ring}px,${h / 2 - Math.cos(t.bearing) * ring}px)`;
        arrow.style.transform = `rotate(${t.bearing}rad)`;
      }
    });
  }
}
