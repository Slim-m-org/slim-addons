import { UPGRADES } from './layout.ts';
import type { Prompt, SvMirror } from './mirror.ts';
import { PHASE_OVER, PHASE_PREP } from './pack.ts';

const CSS = `
.sv{position:fixed;inset:0;pointer-events:none;font:600 14px system-ui,sans-serif;color:#eaf2ff;text-shadow:0 1px 3px rgba(0,0,0,.8);z-index:6}
.sv[hidden]{display:none}
.sv .wave{position:absolute;top:14px;left:50%;transform:translateX(-50%);text-align:center}
.sv .wave b{display:block;font-size:34px;letter-spacing:.12em;line-height:1}
.sv .wave i{font-style:normal;font-size:13px;opacity:.8}
.sv .pts{position:absolute;left:18px;bottom:96px;background:rgba(8,12,24,.55);border:1px solid rgba(160,200,255,.25);border-radius:8px;padding:8px 12px}
.sv .pts b{font-size:24px;display:block;font-variant-numeric:tabular-nums}
.sv .pts small{opacity:.7;font-size:11px;letter-spacing:.08em}
.sv .upg{display:flex;gap:6px;margin-top:6px}
.sv .upg span{width:14px;height:14px;border-radius:3px;border:1px solid rgba(255,255,255,.4)}
.sv .prompt{position:absolute;left:50%;top:62%;transform:translateX(-50%);background:rgba(8,12,24,.6);border:1px solid rgba(160,200,255,.3);border-radius:8px;padding:8px 14px;white-space:nowrap}
.sv .prompt.no{color:#ff9b8f;border-color:rgba(255,120,100,.5)}
.sv .prompt .bar{height:4px;background:rgba(255,255,255,.2);border-radius:2px;margin-top:6px;overflow:hidden}
.sv .prompt .bar div{height:100%;background:#58d3ff}
.sv .tag{position:absolute;transform:translate(-50%,-100%);text-align:center;font-size:13px;background:rgba(8,12,24,.62);border:1px solid rgba(255,106,90,.5);border-radius:6px;padding:4px 8px;min-width:64px}
.sv .tag b{display:block;color:#ff6a5a;font-size:20px;line-height:1}
.sv .tag em{font-style:normal;display:block;height:3px;margin-top:3px;background:rgba(255,255,255,.2)}
.sv .tag em div{height:100%;background:#58d3ff}
.sv .break{position:absolute;top:84px;left:50%;transform:translateX(-50%);font-size:15px;opacity:.9}
.sv .down{position:absolute;left:50%;top:28%;transform:translateX(-50%);text-align:center;color:#ff8a7a;font-size:20px}
.sv .down small{display:block;font-size:13px;color:#eaf2ff;opacity:.85}
.sv .over{position:absolute;inset:0;background:rgba(4,8,18,.78);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
.sv .over h1{margin:0;font-size:40px;letter-spacing:.16em}
.sv .over p{margin:0;font-size:18px}
.sv .over table{margin-top:12px;border-collapse:collapse;font-size:15px;width:auto;min-width:300px;align-self:center}
.sv .over td{padding:3px 14px;text-align:right}
.sv .over td:first-child{text-align:left}
`;

const el = (cls: string, parent?: HTMLElement): HTMLDivElement => {
  const d = document.createElement('div');
  d.className = cls;
  parent?.appendChild(d);
  return d;
};

export interface HudFeed {
  mirror: SvMirror;
  slot: number;
  name: (slot: number) => string;
  where: (slot: number) => { x: number; y: number; z: number } | null;
  project: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };
  prompt: Prompt | null;
  summaryLeftSec: number;
}

const COLORS = ['#ff8a4a', '#58d3ff', '#ffd36a', '#7dff9a'];

// The survival screen furniture: wave, points, what the use key would do, teammates on the floor, and the end of the run.
// Names come from other people, and these lines are set as HTML.
const plain = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class SurvivalHud {
  private readonly root: HTMLDivElement;
  private readonly wave: HTMLDivElement;
  private readonly pts: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly brk: HTMLDivElement;
  private readonly down: HTMLDivElement;
  private readonly over: HTMLDivElement;
  private readonly tags: HTMLDivElement[] = [];
  private last = new Map<string, string>();

  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root = el('sv');
    this.root.hidden = true;
    this.wave = el('wave', this.root);
    this.pts = el('pts', this.root);
    this.prompt = el('prompt', this.root);
    this.brk = el('break', this.root);
    this.down = el('down', this.root);
    this.over = el('over', this.root);
    document.body.appendChild(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  private text(key: string, node: HTMLElement, html: string): void {
    if (this.last.get(key) === html) return;
    this.last.set(key, html);
    node.innerHTML = html;
  }

  update(f: HudFeed): void {
    const z = f.mirror.frame;
    if (!z) {
      this.hide();
      return;
    }
    this.root.hidden = false;
    const me = f.mirror.players.get(f.slot);
    const wave = Math.max(1, z.wave);
    this.text('wave', this.wave, `<b>${z.wave === 0 ? 'GET READY' : `WAVE ${wave}`}</b><i>${z.phase === PHASE_PREP && z.wave > 0 ? 'wave cleared' : z.wave === 0 ? 'repair the boards' : `${z.left} left`}</i>`);
    const owned = me?.upg ?? 0;
    const upg = UPGRADES.map((u, i) => `<span title="${u.name}" style="background:${(owned & (1 << i)) !== 0 ? COLORS[i] : 'transparent'}"></span>`).join('');
    this.text('pts', this.pts, `<small>POINTS</small><b>${me?.points ?? 0}</b><div class="upg">${upg}</div>`);
    this.brk.style.display = z.phase === PHASE_PREP && z.breakMs > 0 ? '' : 'none';
    this.text('brk', this.brk, `${z.wave === 0 ? 'First wave' : 'Next wave'} in ${Math.ceil(z.breakMs / 1000)}`);
    this.showPrompt(f.prompt);
    this.showDown(f, z.phase === PHASE_OVER ? 0 : me?.st ?? 0, me?.rem ?? 0);
    this.tagTeam(f, z.phase === PHASE_OVER);
    this.showOver(f, z.phase === PHASE_OVER);
  }

  private showPrompt(p: Prompt | null): void {
    this.prompt.style.display = p ? '' : 'none';
    if (!p) return;
    this.prompt.className = `prompt${p.ok ? '' : ' no'}`;
    const bar = p.progress > 0 ? `<div class="bar"><div style="width:${Math.round(p.progress * 100)}%"></div></div>` : '';
    this.text('prompt', this.prompt, `${plain(p.text)}${bar}`);
  }

  private showDown(f: HudFeed, st: number, rem: number): void {
    this.down.style.display = st === 0 ? 'none' : '';
    if (st === 0) return;
    this.text('down', this.down, st === 1 ? `You are down<small>A teammate can revive you - ${rem} s left</small>` : 'You are out<small>You are back when the next wave starts</small>');
  }

  private tagTeam(f: HudFeed, over: boolean): void {
    const downed = over ? [] : [...f.mirror.players.values()].filter((p) => p.st === 1 && p.slot !== f.slot);
    while (this.tags.length < downed.length) this.tags.push(el('tag', this.root));
    this.tags.forEach((tag, i) => {
      const p = downed[i];
      const at = p && f.where(p.slot);
      const s = at && f.project(at.x, at.y + 1.2, at.z);
      tag.style.display = s?.visible ? '' : 'none';
      if (!p || !s?.visible) return;
      tag.style.left = `${s.x}px`;
      tag.style.top = `${s.y}px`;
      this.text(`tag${i}`, tag, `<b>+</b>${plain(f.name(p.slot))} ${p.rem} s<em><div style="width:${p.prog}%"></div></em>`);
    });
  }

  private showOver(f: HudFeed, over: boolean): void {
    this.over.style.display = over ? '' : 'none';
    if (!over || !f.mirror.frame) return;
    const z = f.mirror.frame;
    const rows = [...f.mirror.players.values()].map((p) => `<tr><td>${plain(f.name(p.slot))}</td><td>${p.points} points</td></tr>`).join('');
    this.text('over', this.over, `<h1>THE NIGHT TOOK THE STATION</h1><p>You held out to wave ${Math.max(1, z.wave)}</p><p>${z.kills} foes brought down, ${z.earned} points earned</p><table>${rows}</table><p style="opacity:.7;font-size:14px;margin-top:14px">New run in ${f.summaryLeftSec} s</p>`);
  }
}
