import * as C from './consts.ts';
import { drawLabel, pickupIcon, shade } from './draw.ts';
import type { FeedLine } from './fx.ts';
import type { Frame } from './view.ts';
import { PH_COUNTDOWN, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END } from './wire.ts';
import type { Member, StateMsg } from './wire.ts';

export interface HudScene {
  members: Member[];
  me: number;
  st: StateMsg | null;
  t: number;
  hint: boolean;
  touch: boolean;
  phase: number;
  phaseT: number;
  spectating: boolean;
}

const FONT = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function drawHud(g: CanvasRenderingContext2D, w: number, h: number, sc: HudScene, frame: Frame | null, feed: FeedLine[] = []): void {
  const st = sc.st;
  if (!st) return;
  if (sc.phase !== PH_LOBBY) scoreStrip(g, w, sc, frame);
  if (sc.phase === PH_COUNTDOWN) countdown(g, w, h, sc);
  else if (sc.phase === PH_PLAYING) playing(g, w, h, sc, frame);
  else if (sc.phase === PH_ROUND_END) roundEnd(g, w, h, sc);
  if (sc.phase !== PH_LOBBY) killFeed(g, w, feed, sc.phase === PH_ROUND_END);
  if (sc.phase !== PH_LOBBY && sc.phase !== PH_MATCH_END) self(g, w, h, sc, frame);
  if (sc.spectating && sc.phase !== PH_LOBBY && sc.phase !== PH_MATCH_END) {
    drawLabel(g, 'You are watching. You join the next round.', w / 2, h - 112, 15, '#ecedef');
  }
}

export const bannerY = (w: number): number => (w < 640 ? 160 : 92);

function killFeed(g: CanvasRenderingContext2D, w: number, feed: FeedLine[], ended: boolean): void {
  const phone = w < 640;
  const centred = phone || ended;
  const y0 = phone ? bannerY(w) + 34 : ended ? bannerY(w) + 82 : 80;
  feed.forEach((f, i) => {
    const text = f.text;
    g.save();
    g.font = `800 ${phone ? 13 : 14}px ${FONT}`;
    const tw = g.measureText(text).width;
    g.restore();
    const x = centred ? w / 2 : 16 + tw / 2;
    drawLabel(g, text, x, y0 + i * 20, phone ? 13 : 14, f.color, Math.min(1, f.life * 1.5));
  });
}

function scoreStrip(g: CanvasRenderingContext2D, w: number, sc: HudScene, frame: Frame | null): void {
  const list = sc.members.filter((m) => !m.late || sc.phase === PH_MATCH_END).sort((a, b) => a.slot - b.slot);
  if (list.length === 0) return;
  const compact = w < 640;
  const chipW = Math.min(compact ? 74 : 132, (w - 12) / list.length - 6);
  const chipH = compact ? 42 : 40;
  const total = list.length * (chipW + 6) - 6;
  let x = (w - total) / 2;
  const y = 10;
  const target = sc.st?.settings.target ?? 5;
  for (const m of list) {
    const b = frame?.boats.find((q) => q.slot === m.slot);
    const out = b ? !b.alive : false;
    const col = C.COLORS[m.slot] ?? '#fff';
    g.save();
    g.globalAlpha = out && sc.phase === PH_PLAYING ? 0.5 : 1;
    roundRect(g, x, y, chipW, chipH, 12);
    g.fillStyle = 'rgba(23,25,28,0.78)';
    g.fill();
    g.lineWidth = m.slot === sc.me ? 2.5 : 1.2;
    g.strokeStyle = m.slot === sc.me ? '#ffffff' : 'rgba(255,255,255,0.18)';
    g.stroke();
    g.fillStyle = col;
    g.beginPath();
    g.arc(x + 12, y + 13, 5, 0, Math.PI * 2);
    g.fill();
    g.font = `800 ${compact ? 10 : 12}px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#ecedef';
    g.fillText(m.name.slice(0, compact ? 7 : 11), x + (compact ? 21 : 26), y + 13);
    pips(g, x + 12, y + chipH - 11, m.wins, target, col, chipW - 24);
    g.restore();
    x += chipW + 6;
  }
  const rd = sc.st?.rd ?? 0;
  if (rd > 0) drawLabel(g, `Round ${rd} - first to ${target}`, w / 2, y + chipH + 12, 12, '#a7aeb6', 0.9);
}

function pips(g: CanvasRenderingContext2D, x: number, y: number, wins: number, target: number, col: string, room: number): void {
  const step = Math.min(14, room / target);
  const r = Math.min(4.6, step * 0.36);
  for (let i = 0; i < target; i++) {
    g.beginPath();
    g.arc(x + r + i * step, y, r, 0, Math.PI * 2);
    if (i < wins) { g.fillStyle = col; g.fill(); g.strokeStyle = shade(col, 0.5); g.lineWidth = 1; g.stroke(); }
    else { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.4; g.stroke(); }
  }
}

function pop(k: number): number {
  const u = Math.min(1, k * 5);
  return 1 + Math.sin(u * Math.PI) * 0.35;
}

function countdown(g: CanvasRenderingContext2D, w: number, h: number, sc: HudScene): void {
  const left = C.COUNTDOWN - sc.phaseT;
  const n = Math.ceil(left);
  const frac = n - left;
  const size = Math.min(w, h) * 0.3 * pop(frac);
  const text = n > 0 ? String(n) : 'GO';
  big(g, text, w / 2, h * 0.46, size, '#ffffff', Math.min(1, left * 4 + 0.2));
  const st = sc.st!;
  drawLabel(g, `Round ${st.rd}`, w / 2, h * 0.46 - Math.min(w, h) * 0.22, 22, '#a7aeb6');
  if (sc.hint) hints(g, w, h, sc.touch);
}

function hints(g: CanvasRenderingContext2D, w: number, h: number, touch: boolean): void {
  const narrow = w < 520;
  const line = touch || narrow ? 'Drag to steer. Tap DASH to ram.' : 'Steer with W A S D or the arrows. Dash with Space. Use items with E.';
  drawLabel(g, line, w / 2, h - 112, Math.max(13, Math.min(18, w / 46)), '#ffffff');
  drawLabel(g, narrow ? 'Push the others off the edge.' : 'Push everyone else off the edge. The pond shrinks.', w / 2, h - 88, Math.max(12, Math.min(16, w / 52)), '#a7aeb6');
}

function big(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, alpha: number): void {
  g.save();
  g.globalAlpha = alpha;
  g.font = `900 ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = size * 0.12;
  g.strokeStyle = 'rgba(15,17,19,0.9)';
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.restore();
}

function playing(g: CanvasRenderingContext2D, w: number, h: number, sc: HudScene, frame: Frame | null): void {
  const t = frame?.simT ?? 0;
  if (t < 1.1) big(g, 'Go', w / 2, h * 0.45, Math.min(w, h) * 0.2 * pop(t), '#ecedef', 1 - t / 1.1);
  else if (t >= C.SHRINK_DELAY - 1.5 && t < C.SHRINK_DELAY) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 14);
    g.save();
    g.strokeStyle = `rgba(255,107,107,${0.25 + 0.4 * pulse})`;
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.restore();
    drawLabel(g, 'The pond is about to shrink', w / 2, bannerY(w), 20, '#d4756b');
  } else if (t >= C.SHRINK_DELAY - 0.2 && t < C.SHRINK_DELAY + 2.4) {
    drawLabel(g, 'The pond is shrinking', w / 2, bannerY(w), 20, '#d4756b', Math.min(1, (C.SHRINK_DELAY + 2.4 - t) / 1));
  }
}

function roundEnd(g: CanvasRenderingContext2D, w: number, h: number, sc: HudScene): void {
  const st = sc.st!;
  const winner = st.rw >= 0 ? sc.members.find((m) => m.slot === st.rw) : undefined;
  const k = Math.min(1, sc.phaseT * 3);
  const col = winner ? C.COLORS[winner.slot] : '#ecedef';
  const size = Math.min(Math.min(w, h) * 0.07, 38) * (0.85 + 0.15 * k);
  big(g, winner ? `${winner.name} wins the round` : 'Nobody wins that one', w / 2, bannerY(w), size, col, k);
  if (winner) drawLabel(g, 'Last boat on the pond', w / 2, bannerY(w) + size * 0.85, 16, '#ecedef', k);
  if (st.win >= 0) {
    const champ = sc.members.find((m) => m.slot === st.win);
    drawLabel(g, `${champ?.name ?? 'Someone'} won the match`, w / 2, bannerY(w) + size * 0.85 + 26, 20, '#ecedef', k);
  }
}

function self(g: CanvasRenderingContext2D, w: number, h: number, sc: HudScene, frame: Frame | null): void {
  const me = frame?.boats.find((b) => b.slot === sc.me);
  if (me && !me.alive && sc.phase === PH_PLAYING) drawLabel(g, 'You are out. Watch the rest of the round.', w / 2, h - 60, 16, '#ecedef');
  if (!me || !me.alive) return;
  const cd = 1 - me.dashCd / C.DASH_CD;
  const bw = Math.min(260, w - 140);
  const x = w / 2 - bw / 2;
  const y = h - 54;
  roundRect(g, x, y, bw, 16, 8);
  g.fillStyle = 'rgba(23,25,28,0.75)';
  g.fill();
  roundRect(g, x + 2, y + 2, Math.max(0, (bw - 4) * cd), 12, 6);
  g.fillStyle = cd >= 1 ? '#3fa45b' : '#58b4d8';
  g.fill();
  const key = sc.touch || w < 500 ? 'DASH' : 'SPACE';
  drawLabel(g, cd >= 1 ? `${key}  ready` : 'DASH charging', w / 2, y - 12, 13, cd >= 1 ? '#ecedef' : '#a7aeb6');
  if (me.item === C.PICK_PAD) item(g, x + bw + 38, y + 8, sc.touch ? 'USE' : 'E');
  effects(g, x - 12, y + 8, me);
}

function item(g: CanvasRenderingContext2D, x: number, y: number, key: string): void {
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(23,25,28,0.85)';
  g.strokeStyle = '#3fa45b';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, 0, 24, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  pickupIcon(g, C.PICK_PAD, 22);
  g.restore();
  drawLabel(g, `Bounce pad - ${key}`, x, y + 36, 12, '#ecedef');
}

function effects(g: CanvasRenderingContext2D, x: number, y: number, me: { heavy: number; magnet: number }): void {
  let dx = x;
  const chip = (kind: number, secs: number, color: string): void => {
    g.save();
    g.translate(dx - 22, y);
    g.fillStyle = 'rgba(23,25,28,0.85)';
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, 20, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    pickupIcon(g, kind, 20);
    g.restore();
    drawLabel(g, `${C.PICK_NAMES[kind] ?? ''} ${Math.ceil(secs)}s`, dx - 22, y + 32, 12, '#ffffff');
    dx -= 96;
  };
  if (me.heavy > 0) chip(C.PICK_HEAVY, me.heavy, '#9aa6b8');
  if (me.magnet > 0) chip(C.PICK_MAGNET, me.magnet, '#ff6b6b');
}
