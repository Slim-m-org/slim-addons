import { EARN_AT, REWARD_NAMES } from '../streaks.ts';

const SIZE = 148;
const CSS = `
#radar{position:static;width:${SIZE}px;height:${SIZE}px;border-radius:50%;box-shadow:0 0 0 2px rgba(88,180,216,.5),0 6px 18px rgba(0,0,0,.45)}
#radar+b{margin-top:-6px;width:${SIZE}px;text-align:center;font:600 11px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.12em;color:var(--accent)}
#streaks{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;gap:8px;align-items:stretch;width:max-content;max-width:calc(100vw - 520px)}
#streaks .chip{flex:0 0 auto;min-width:64px;white-space:nowrap;padding:5px 8px;text-align:center;font-size:12px;opacity:.55}
#streaks .chip b{display:block;font-size:13px;line-height:1.2}
@media(max-width:700px){#streaks{bottom:96px;max-width:calc(100vw - 24px)}}
/* Beside the vitals there is room for the key and the count only; the name stays in the tooltip. */
@media(max-width:1100px){#streaks .chip .chipname{display:none}#streaks .chip b{font-size:16px}}
#streaks .chip small{color:var(--muted);font-size:11px}
#streaks .chip.ready{opacity:1;border-color:var(--accent);box-shadow:0 0 12px rgba(88,180,216,.5)}
#streaks .chip.ready small{color:var(--accent);font-weight:700}
#armor{position:absolute;left:22px;bottom:104px;min-width:210px;padding:4px 14px;font-size:12px;letter-spacing:.12em;color:var(--muted)}
#armor .bar>div{background:linear-gradient(90deg,#4aa8ff,#8fd0ff)}
`;

export interface RadarDot { x: number; z: number; sentry: boolean }

export interface ChipView { kind: number; ready: boolean; label: string }

// Only what matters now: every reward that is ready to use, then the next one still to earn once the life has a kill.
export function chipsFor(count: number, ready: number): ChipView[] {
  const out: ChipView[] = [];
  for (let kind = 0; kind < EARN_AT.length; kind++) if (ready & (1 << kind)) out.push({ kind, ready: true, label: 'READY' });
  if (count < 1) return out;
  const next = EARN_AT.findIndex((at) => count < at);
  if (next >= 0) out.push({ kind: next, ready: false, label: `${count} / ${EARN_AT[next]} kills` });
  return out;
}

function div(id: string, cls = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.id = id;
  if (cls) d.className = cls;
  return d;
}

// The extras a mode or a killstreak puts on the screen: reward chips, armour, and the radar.
export class StreakHud {
  private readonly chips: HTMLElement[] = [];
  private readonly streaks = div('streaks', 'hidden');
  private readonly armor = div('armor', 'panel hidden');
  private readonly armorBar = document.createElement('div');
  private readonly radar = document.createElement('canvas');
  private readonly radarTag = document.createElement('b');
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly key = new Map<HTMLElement, string>();

  constructor(parent: HTMLElement, corner: HTMLElement = parent) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.radar.id = 'radar';
    this.radar.className = 'hidden';
    this.radarTag.className = 'hidden';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.radar.width = this.radar.height = Math.round(SIZE * dpr);
    this.radar.style.width = this.radar.style.height = `${SIZE}px`;
    this.ctx = this.radar.getContext('2d');
    this.ctx?.scale(dpr, dpr);
    for (let kind = 0; kind < EARN_AT.length; kind++) {
      const chip = div('', 'panel chip');
      const head = document.createElement('b');
      head.append(document.createElement('span'), document.createElement('span'));
      (head.lastElementChild as HTMLElement).className = 'chipname';
      chip.append(head, document.createElement('small'));
      this.chips.push(chip);
      this.streaks.appendChild(chip);
    }
    const bar = div('', 'bar');
    bar.appendChild(this.armorBar);
    this.armor.append(document.createTextNode('ARMOUR'), bar);
    corner.append(this.radar, this.radarTag);
    parent.append(this.streaks, this.armor);
  }

  private text(e: HTMLElement, value: string): void {
    if (this.key.get(e) === value) return;
    this.key.set(e, value);
    e.textContent = value;
  }

  setStreaks(show: boolean, count: number, ready: number, armor: number): void {
    this.streaks.classList.toggle('hidden', !show);
    this.armor.classList.toggle('hidden', !show || armor < 1);
    if (!show) return;
    this.armorBar.style.width = `${Math.min(100, armor * 2)}%`;
    const shown = chipsFor(count, ready);
    this.streaks.classList.toggle('hidden', shown.length === 0);
    this.chips.forEach((chip, kind) => {
      const view = shown.find((v) => v.kind === kind);
      chip.classList.toggle('hidden', !view);
      if (!view) return;
      chip.classList.toggle('ready', view.ready);
      const head = chip.firstElementChild as HTMLElement;
      this.text(head.firstElementChild as HTMLElement, String(3 + kind));
      this.text(head.lastElementChild as HTMLElement, ` ${REWARD_NAMES[kind]}`);
      chip.title = REWARD_NAMES[kind];
      this.text(chip.lastElementChild as HTMLElement, view.label);
    });
  }

  // A small round map with you in the middle, facing up, and everyone else as dots.
  drawRadar(on: boolean, leftSec: number, me: { x: number; z: number; yaw: number }, dots: RadarDot[], range: number, timeMs: number): void {
    this.radar.classList.toggle('hidden', !on);
    this.radarTag.classList.toggle('hidden', !on);
    const c = this.ctx;
    if (!on || !c) return;
    this.text(this.radarTag, `RADAR ${Math.ceil(leftSec)}s`);
    const r = SIZE / 2;
    c.clearRect(0, 0, SIZE, SIZE);
    c.save();
    c.beginPath();
    c.arc(r, r, r - 1, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = 'rgba(8,16,22,.86)';
    c.fillRect(0, 0, SIZE, SIZE);
    c.strokeStyle = 'rgba(88,180,216,.28)';
    c.lineWidth = 1;
    for (const k of [0.33, 0.66]) {
      c.beginPath();
      c.arc(r, r, (r - 1) * k, 0, Math.PI * 2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(r, 2);
    c.lineTo(r, SIZE - 2);
    c.moveTo(2, r);
    c.lineTo(SIZE - 2, r);
    c.stroke();
    const sweep = (timeMs / 1500) * Math.PI * 2;
    const g = c.createConicGradient(sweep - Math.PI * 0.6, r, r);
    g.addColorStop(0, 'rgba(88,180,216,0)');
    g.addColorStop(0.1, 'rgba(88,180,216,.34)');
    g.addColorStop(0.1001, 'rgba(88,180,216,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, SIZE, SIZE);
    const fx = -Math.sin(me.yaw);
    const fz = -Math.cos(me.yaw);
    const rx = Math.cos(me.yaw);
    const rz = -Math.sin(me.yaw);
    for (const d of dots) {
      const dx = d.x - me.x;
      const dz = d.z - me.z;
      let sx = ((dx * rx + dz * rz) / range) * (r - 6);
      let sy = (-(dx * fx + dz * fz) / range) * (r - 6);
      const far = Math.hypot(sx, sy) > r - 6;
      if (far) {
        const k = (r - 6) / Math.hypot(sx, sy);
        sx *= k;
        sy *= k;
      }
      c.fillStyle = d.sentry ? '#ffc46b' : '#ff5a4d';
      c.globalAlpha = far ? 0.55 : 1;
      if (d.sentry) c.fillRect(r + sx - 3, r + sy - 3, 6, 6);
      else {
        c.beginPath();
        c.arc(r + sx, r + sy, 3.4, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(r, r - 6);
    c.lineTo(r + 4.5, r + 5);
    c.lineTo(r, r + 2.5);
    c.lineTo(r - 4.5, r + 5);
    c.closePath();
    c.fill();
    c.restore();
  }
}
