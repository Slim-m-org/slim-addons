import * as C from './consts.ts';
import { shade } from './draw.ts';
import { drawText, ellipsize, flow } from './hud_text.ts';
import type { Rect } from './layout.ts';
import type { Layout } from './layout.ts';
import { MODE_HILL, MODE_TEAMS } from './rules.ts';
import { pal } from './theme.ts';
import type { Frame } from './view.ts';
import { PH_MATCH_END, PH_PLAYING } from './wire.ts';
import type { HudScene } from './hud.ts';


export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function pips(g: CanvasRenderingContext2D, x: number, y: number, wins: number, target: number, col: string, room: number): void {
  const step = Math.min(14, room / target);
  const r = Math.min(4.6, step * 0.36);
  for (let i = 0; i < target; i++) {
    g.beginPath();
    g.arc(x + r + i * step, y, r, 0, Math.PI * 2);
    if (i < wins) { g.fillStyle = col; g.fill(); g.strokeStyle = shade(col, 0.5); g.lineWidth = 1; g.stroke(); }
    else { g.strokeStyle = pal().dim; g.lineWidth = 1.4; g.stroke(); }
  }
}

function hillBar(g: CanvasRenderingContext2D, x: number, y: number, w: number, k: number, col: string): void {
  g.fillStyle = 'rgba(128,128,128,0.3)';
  roundRect(g, x, y, w, 4, 2);
  g.fill();
  if (k <= 0) return;
  g.fillStyle = col;
  roundRect(g, x, y, Math.max(4, w * Math.min(1, k)), 4, 2);
  g.fill();
}

interface Cell { r: Rect; m: HudScene['members'][number]; out: boolean }

function chipFrame(g: CanvasRenderingContext2D, c: Cell, sc: HudScene, mode: number): void {
  const { r, m } = c;
  g.save();
  g.globalAlpha = (c.out && sc.phase === PH_PLAYING && mode !== MODE_HILL) || m.gone ? 0.5 : 1;
  roundRect(g, r.x, r.y, r.w, r.h, 10);
  g.fillStyle = pal().panel;
  g.fill();
  g.lineWidth = m.slot === sc.me ? 2.5 : 1.2;
  g.strokeStyle = m.slot === sc.me ? pal().text : pal().panelLine;
  g.stroke();
  g.restore();
}

function teamTab(g: CanvasRenderingContext2D, r: Rect, team: number): void {
  g.fillStyle = C.TEAM_COLORS[team] ?? '#fff';
  roundRect(g, r.x + 10, r.y - 3, r.w - 20, 4, 2);
  g.fill();
}

function cellBody(g: CanvasRenderingContext2D, c: Cell, sc: HudScene, frame: Frame | null, row: boolean): void {
  const { r, m } = c;
  const mode = sc.st?.settings.mode ?? 0;
  const target = sc.st?.settings.target ?? 5;
  const col = C.COLORS[m.slot] ?? '#fff';
  g.save();
  g.globalAlpha = (c.out && sc.phase === PH_PLAYING && mode !== MODE_HILL) || m.gone ? 0.5 : 1;
  const px = r.w < 80 ? 10 : r.h < 30 ? 11 : 12;
  g.fillStyle = col;
  g.beginPath();
  g.arc(r.x + (row ? 11 : 10), r.y + (row ? r.h / 2 : 13), row ? 5 : 4, 0, Math.PI * 2);
  g.fill();
  const room = row ? r.w * 0.5 : r.w - 22;
  drawText(g, ellipsize(g, m.name, room - 6, px, 800), r.x + (row ? 21 : 18), r.y + (row ? r.h / 2 : 13), { px, color: pal().text, weight: 800, outline: false });
  const pipX = row ? r.x + 21 + room : r.x + 12;
  const pipY = row ? r.y + r.h / 2 : r.y + r.h - (mode === MODE_HILL ? 14 : 11);
  if (m.gone) drawText(g, 'away', pipX, pipY, { px: 10, color: '#d4756b', weight: 800, outline: false, align: 'left' });
  else pips(g, pipX, pipY, m.wins, target, col, row ? r.x + r.w - pipX - 8 : r.w - 24);
  if (mode === MODE_HILL) hillBar(g, r.x + 8, r.y + r.h - (row ? 5 : 7), r.w - 16, (frame?.hillScore[m.slot] ?? 0) / (frame?.hillGoal ?? C.HILL_GOAL), col);
  g.restore();
}

export function rulesText(round: number, target: number, rules: string): string {
  return `Round ${round} - first to ${target} - ${rules}`;
}

export function scoreCells(l: Layout, sc: HudScene, frame: Frame | null): Cell[] {
  const list = sc.members.filter((m) => !m.late || sc.phase === PH_MATCH_END).sort((a, b) => a.team - b.team || a.slot - b.slot);
  const out = (slot: number): boolean => { const b = frame?.boats.find((q) => q.slot === slot); return b ? !b.alive : false; };
  if (l.wide) return list.map((m, i) => ({ r: { x: l.score.x, y: l.score.y + i * l.rowH, w: l.score.w, h: l.rowH - 3 }, m, out: out(m.slot) }));
  const chipW = Math.min(74, (l.score.w - 6) / Math.max(1, list.length) - 6);
  const total = list.length * (chipW + 6) - 6;
  const x0 = l.score.x + (l.score.w - total) / 2;
  return list.map((m, i) => ({ r: { x: x0 + i * (chipW + 6), y: l.score.y, w: chipW, h: l.score.h }, m, out: out(m.slot) }));
}

export function scoreStrip(g: CanvasRenderingContext2D, l: Layout, sc: HudScene, frame: Frame | null, rules: string): void {
  const mode = sc.st?.settings.mode ?? 0;
  const cells = scoreCells(l, sc, frame);
  for (const c of cells) {
    chipFrame(g, c, sc, mode);
    if (mode === MODE_TEAMS && c.m.team >= 0) teamTab(g, c.r, c.m.team);
    cellBody(g, c, sc, frame, l.wide);
  }
  const rd = sc.st?.rd ?? 0;
  if (rd <= 0 || !sc.st) return;
  const text = rulesText(rd, sc.st.settings.target, rules);
  if (l.wide) flow(g, l.info, l.info.y, text, { px: 11, color: pal().dim, weight: 700, outline: false });
  else drawText(g, ellipsize(g, text, l.info.w, 10, 700), l.info.x, l.info.y + 12, { px: 10, color: pal().dim, outline: false });
}
