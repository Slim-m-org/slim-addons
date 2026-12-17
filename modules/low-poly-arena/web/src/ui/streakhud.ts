import { EARN_AT, REWARD_NAMES } from '../streaks.ts';

const SIZE = 148;
const CSS = `
#radar{position:absolute;left:16px;top:16px;width:${SIZE}px;height:${SIZE}px;border-radius:50%;box-shadow:0 0 0 2px rgba(63,224,192,.5),0 6px 18px rgba(0,0,0,.45)}
#radar+b{position:absolute;left:16px;top:${SIZE + 20}px;width:${SIZE}px;text-align:center;font:600 11px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.12em;color:var(--accent)}
#streaks{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;gap:8px;align-items:stretch}
#streaks .chip{min-width:112px;padding:5px 10px;text-align:center;font-size:12px;opacity:.55}
#streaks .chip b{display:block;font-size:13px}
#streaks .chip small{color:var(--muted);font-size:11px}
#streaks .chip.ready{opacity:1;border-color:var(--accent);box-shadow:0 0 12px rgba(63,224,192,.5)}
#streaks .chip.ready small{color:var(--accent);font-weight:700}
#armor{position:absolute;left:22px;bottom:104px;min-width:210px;padding:4px 14px;font-size:12px;letter-spacing:.12em;color:var(--muted)}
#armor .bar>div{background:linear-gradient(90deg,#4aa8ff,#8fd0ff)}
#ladder{position:absolute;top:84px;left:50%;transform:translateX(-50%);padding:4px 16px;font-size:13px;font-weight:700;white-space:nowrap}
#ladder small{color:var(--muted);font-weight:500;margin-left:8px}
`;

export interface RadarDot { x: number; z: number; sentry: boolean }

function div(id: string, cls = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.id = id;
  if (cls) d.className = cls;
  return d;
}

// The extras a mode or a killstreak puts on the screen: reward chips, armour, the weapon ladder and the radar.
export class StreakHud {
  private readonly chips: HTMLElement[] = [];
  private readonly streaks = div('streaks', 'hidden');
  private readonly armor = div('armor', 'panel hidden');
  private readonly armorBar = document.createElement('div');
  private readonly ladder = div('ladder', 'panel hidden');
  private readonly radar = document.createElement('canvas');
  private readonly radarTag = document.createElement('b');
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly key = new Map<HTMLElement, string>();

  constructor(parent: HTMLElement) {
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
      chip.append(document.createElement('b'), document.createElement('small'));
      this.chips.push(chip);
      this.streaks.appendChild(chip);
    }
    const bar = div('', 'bar');
    bar.appendChild(this.armorBar);
    this.armor.append(document.createTextNode('ARMOUR'), bar);
    parent.append(this.radar, this.radarTag, this.streaks, this.armor, this.ladder);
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
    this.chips.forEach((chip, kind) => {
      const on = (ready & (1 << kind)) !== 0;
      chip.classList.toggle('ready', on);
      this.text(chip.firstElementChild as HTMLElement, `${3 + kind}  ${REWARD_NAMES[kind]}`);
      this.text(chip.lastElementChild as HTMLElement, on ? 'READY' : `${Math.min(count, EARN_AT[kind])} / ${EARN_AT[kind]} kills`);
    });
  }

  setLadder(level: number, total: number, next: string): void {
    this.ladder.classList.toggle('hidden', level < 1);
    if (level < 1) return;
    this.text(this.ladder, `Weapon ${level} of ${total}${next ? `  -  next: ${next}` : '  -  last weapon'}`);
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
    c.strokeStyle = 'rgba(63,224,192,.28)';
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
    g.addColorStop(0, 'rgba(63,224,192,0)');
    g.addColorStop(0.1, 'rgba(63,224,192,.34)');
    g.addColorStop(0.1001, 'rgba(63,224,192,0)');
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
