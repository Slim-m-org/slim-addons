import { arenaName } from './arena.ts';
import * as C from './consts.ts';
import { drawLabel } from './draw.ts';
import { pickupIcon } from './draw_items.ts';
import { calledIt, matchPoint, outPrompt, reasonText } from './hud_notes.ts';
import { drawText, ellipsize, fitPx, flow } from './hud_text.ts';
import { roundRect, scoreStrip } from './hud_score.ts';
import type { Layout, Rect } from './layout.ts';
import { TEAM_BASE, isTeamWin } from './modes.ts';
import { MODES, MODIFIERS, MODE_HILL, MODE_TEAMS } from './rules.ts';
import { pal } from './theme.ts';
import type { Frame } from './view.ts';
import type { FeedLine } from './fx.ts';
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

export function rulesLine(st: StateMsg): string {
  const parts: string[] = [MODES[st.settings.mode]?.name ?? '', arenaName(st.ar)];
  if (st.md > 0) parts.push(MODIFIERS[st.md]?.name ?? '');
  return parts.filter(Boolean).join(' - ');
}

export function winnerName(members: Member[], who: number): string {
  if (isTeamWin(who)) return C.TEAM_NAMES[who - TEAM_BASE] ?? 'A team';
  return members.find((m) => m.slot === who)?.name ?? 'Someone';
}

interface Line { text: string; px: number; color: string; weight?: number; alpha?: number }

export function drawHud(g: CanvasRenderingContext2D, lay: Layout, sc: HudScene, frame: Frame | null, feed: FeedLine[] = []): void {
  const st = sc.st;
  if (!st) return;
  const { w, h } = lay;
  if (sc.phase !== PH_LOBBY) scoreStrip(g, lay, sc, frame, rulesLine(st));
  const a = lay.area;
  if (sc.phase === PH_COUNTDOWN) countdown(g, a, sc);
  else if (sc.phase === PH_PLAYING) goWord(g, a, frame);
  if (sc.phase === PH_LOBBY) return;
  if (sc.phase === PH_PLAYING) warning(g, w, h, frame, st);
  sideText(g, lay, sideLines(sc, frame, feed));
  if (sc.phase !== PH_MATCH_END) self(g, lay, sc, frame);
}

function pop(k: number): number {
  const u = Math.min(1, k * 5);
  return 1 + Math.sin(u * Math.PI) * 0.35;
}

function big(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, alpha: number): void {
  g.save();
  g.globalAlpha = alpha;
  g.font = `900 ${size}px "IBM Plex Sans", system-ui, sans-serif`;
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

function countdown(g: CanvasRenderingContext2D, a: Rect, sc: HudScene): void {
  const left = C.COUNTDOWN - sc.phaseT;
  const n = Math.ceil(left);
  const frac = n - left;
  const size = Math.min(a.w, a.h) * 0.3 * pop(frac);
  big(g, n > 0 ? String(n) : 'GO', a.x + a.w / 2, a.y + a.h / 2, size, '#ffffff', Math.min(1, left * 4 + 0.2));
}

function goWord(g: CanvasRenderingContext2D, a: Rect, frame: Frame | null): void {
  const t = frame?.simT ?? 0;
  if (t < 1.1) big(g, 'Go', a.x + a.w / 2, a.y + a.h / 2, Math.min(a.w, a.h) * 0.2 * pop(t), '#ecedef', 1 - t / 1.1);
}

// The red frame warns before the water drains.
function warning(g: CanvasRenderingContext2D, w: number, h: number, frame: Frame | null, st: StateMsg): void {
  const t = frame?.simT ?? 0;
  if (st.settings.mode === MODE_HILL || t < C.SHRINK_DELAY - 1.5 || t >= C.SHRINK_DELAY) return;
  const pulse = 0.5 + 0.5 * Math.sin(t * 14);
  g.save();
  g.strokeStyle = `rgba(255,107,107,${0.25 + 0.4 * pulse})`;
  g.lineWidth = 10;
  g.strokeRect(5, 5, w - 10, h - 10);
  g.restore();
}

function hintLine(touch: boolean): string {
  return touch ? 'Drag to steer. DASH rams. HOP dodges.' : 'W A S D steers. Space dashes. Shift hops over a ram. E uses items.';
}

function countdownLines(sc: HudScene): Line[] {
  const st = sc.st!;
  const out: Line[] = [{ text: `Round ${st.rd}`, px: 18, color: pal().text, weight: 800 }];
  const team = sc.members.find((m) => m.slot === sc.me)?.team ?? -1;
  if (st.settings.mode === MODE_TEAMS && team >= 0) out.push({ text: `You are ${C.TEAM_SHORT[team]}`, px: 17, color: C.TEAM_COLORS[team], weight: 900 });
  const point = matchPoint(st);
  if (point) out.push({ text: `Match point: ${point}`, px: 16, color: '#ffd35c', weight: 900 });
  if (sc.hint) out.push({ text: hintLine(sc.touch), px: 13, color: pal().text });
  const twist = MODIFIERS[st.md];
  const blurb = MODES[st.settings.mode]?.blurb ?? '';
  if (twist && st.md > 0) out.push({ text: `${twist.name}: ${twist.blurb}`, px: 13, color: '#e0a23a' });
  if (st.settings.mode !== 0) out.push({ text: blurb, px: 13, color: pal().dim });
  return out;
}

function playingLines(sc: HudScene, frame: Frame | null): Line[] {
  const t = frame?.simT ?? 0;
  if (sc.st?.settings.mode === MODE_HILL) {
    const left = C.HILL_MOVE - (t % C.HILL_MOVE);
    return t > 1.1 && left < 2.5 ? [{ text: 'The raft is moving', px: 16, color: '#c9a21d', weight: 800 }] : [];
  }
  if (t >= C.SHRINK_DELAY - 1.5 && t < C.SHRINK_DELAY) return [{ text: 'The water is about to drain', px: 16, color: '#d4756b', weight: 800 }];
  if (t >= C.SHRINK_DELAY - 0.2 && t < C.SHRINK_DELAY + 2.4) return [{ text: 'The water is draining', px: 16, color: '#d4756b', weight: 800 }];
  return [];
}

function roundColor(rw: number, members: Member[]): string {
  if (isTeamWin(rw)) return C.TEAM_COLORS[rw - TEAM_BASE] ?? pal().text;
  const m = members.find((q) => q.slot === rw);
  return m ? C.COLORS[m.slot] : pal().text;
}

function roundEndLines(sc: HudScene): Line[] {
  const st = sc.st!;
  const winner = st.rw >= 0 ? winnerName(sc.members, st.rw) : '';
  const verb = isTeamWin(st.rw) ? 'win' : 'wins';
  const out: Line[] = [{ text: winner ? `${winner} ${verb} the round` : 'Nobody wins that one', px: 20, color: roundColor(st.rw, sc.members), weight: 900 }];
  const called = calledIt(st);
  if (called) out.push({ text: called, px: 14, color: '#ffd35c', weight: 800 });
  const why = reasonText(st.rr, isTeamWin(st.rw));
  if (winner && why) out.push({ text: why, px: 14, color: pal().text });
  if (st.win >= 0) out.push({ text: `${winnerName(sc.members, st.win)} ${isTeamWin(st.win) ? 'win' : 'won'} the match`, px: 16, color: pal().text, weight: 800 });
  return out;
}

function statusLines(sc: HudScene, frame: Frame | null): Line[] {
  const me = frame?.boats.find((b) => b.slot === sc.me);
  const out = !!me && !me.alive && sc.phase === PH_PLAYING;
  if (!sc.st || !(sc.spectating || out)) return [];
  if (sc.phase !== PH_PLAYING) return [{ text: 'You are watching. You join the next round.', px: 13, color: pal().text }];
  const afloat = frame?.boats.filter((b) => b.alive && b.slot !== sc.me).map((b) => b.slot) ?? [];
  return [{ text: outPrompt(sc.st, sc.me, afloat, sc.touch, sc.spectating), px: 13, color: pal().text }];
}

function headLines(sc: HudScene, frame: Frame | null): Line[] {
  if (sc.phase === PH_COUNTDOWN) return countdownLines(sc);
  if (sc.phase === PH_PLAYING) return playingLines(sc, frame);
  return roundEndLines(sc);
}

function sideLines(sc: HudScene, frame: Frame | null, feed: FeedLine[]): Line[] {
  const news = sc.phase === PH_COUNTDOWN ? [] : feed.map((f) => ({ text: f.text, px: 13, color: f.color, weight: 800, alpha: Math.min(1, f.life * 1.5) }));
  return [...headLines(sc, frame), ...statusLines(sc, frame), ...news];
}

// The right column on a wide screen, two rows under the score strip on a tall one.
function sideText(g: CanvasRenderingContext2D, l: Layout, lines: Line[]): void {
  if (l.wide) {
    let y = l.band.y;
    for (const ln of lines) y = flow(g, l.band, y, ln.text, { px: ln.px, color: ln.color, weight: ln.weight ?? 700, align: 'left', alpha: ln.alpha ?? 1 });
    return;
  }
  lines.slice(0, 2).forEach((ln, i) => {
    const px = Math.min(ln.px, i === 0 ? 17 : 13);
    const fit = fitPx(g, ln.text, l.band.w, px, ln.weight ?? 700);
    drawText(g, ellipsize(g, ln.text, l.band.w, fit, ln.weight ?? 700), l.band.x + l.band.w / 2, l.band.y + 11 + i * 21, { px: fit, color: ln.color, weight: ln.weight ?? 700, align: 'center', alpha: ln.alpha ?? 1 });
  });
}

function bar(g: CanvasRenderingContext2D, x: number, y: number, bw: number, k: number): void {
  roundRect(g, x, y, bw, 16, 8);
  g.fillStyle = pal().panel;
  g.fill();
  roundRect(g, x + 2, y + 2, Math.max(0, (bw - 4) * Math.min(1, k)), 12, 6);
  g.fillStyle = k >= 1 ? '#3fa45b' : '#58b4d8';
  g.fill();
}

function barLabel(g: CanvasRenderingContext2D, x: number, y: number, k: number, key: string, busy: string): void {
  drawText(g, k >= 1 ? `${key} ready` : busy, x, y, { px: 12, color: k >= 1 ? pal().text : pal().dim, align: 'left', outline: false });
}

function self(g: CanvasRenderingContext2D, l: Layout, sc: HudScene, frame: Frame | null): void {
  const me = frame?.boats.find((b) => b.slot === sc.me);
  if (!me || !me.alive) return;
  // On the pad the buttons themselves show how far they have recharged, and what the item is.
  if (sc.touch) {
    effects(g, l.chips, { ...me, item: 0 }, true);
    return;
  }
  const phone = l.w < 500;
  const dashK = 1 - me.dashCd / C.DASH_CD;
  const hopK = 1 - me.hopCd / (me.pogo > 0 ? C.POGO_CD : C.HOP_CD);
  const b = l.bars;
  const dashKey = phone ? 'DASH' : 'SPACE';
  const hopKey = phone ? 'HOP' : 'SHIFT';
  if (l.barsRow) {
    const hopW = Math.round(b.w * 0.36);
    const dashW = b.w - hopW - 8;
    barLabel(g, b.x, b.y + 7, dashK, dashKey, 'DASH charging');
    barLabel(g, b.x + dashW + 8, b.y + 7, hopK, hopKey, 'HOP');
    bar(g, b.x, b.y + 18, dashW, dashK);
    bar(g, b.x + dashW + 8, b.y + 18, hopW, hopK);
  } else {
    barLabel(g, b.x, b.y + 7, dashK, dashKey, 'DASH charging');
    bar(g, b.x, b.y + 15, b.w, dashK);
    barLabel(g, b.x, b.y + 39, hopK, hopKey, 'HOP');
    bar(g, b.x, b.y + 47, b.w, hopK);
  }
  effects(g, l.chips, me, phone);
}

const TIMED: Array<{ key: 'heavy' | 'turbo' | 'bubble' | 'pogo' | 'buoy'; kind: number; color: string }> = [
  { key: 'heavy', kind: C.PICK_HEAVY, color: '#9aa6b8' },
  { key: 'turbo', kind: C.PICK_TURBO, color: '#ffb02e' },
  { key: 'bubble', kind: C.PICK_BUBBLE, color: '#7fb8ff' },
  { key: 'pogo', kind: C.PICK_POGO, color: '#e8498a' },
  { key: 'buoy', kind: C.PICK_BUOY, color: '#e5483f' },
];

interface Chip { kind: number; color: string; label: string }

type Carry = Record<'heavy' | 'turbo' | 'bubble' | 'pogo' | 'buoy' | 'item', number>;

// What the boat holds or has running, as round chips above the cooldown bars.
export function chips(me: Carry, phone: boolean): Chip[] {
  const out: Chip[] = [];
  if (me.item !== 0) out.push({ kind: me.item, color: '#3fa45b', label: phone ? 'USE' : 'E' });
  for (const e of TIMED) if (me[e.key] > 0) out.push({ kind: e.kind, color: e.color, label: `${Math.ceil(me[e.key])}s` });
  return out;
}

function effects(g: CanvasRenderingContext2D, r: Rect, me: Carry, phone: boolean): void {
  const list = chips(me, phone);
  const step = Math.min(48, r.w / Math.max(1, list.length));
  list.forEach((c, i) => {
    const x = r.x + 18 + i * step;
    const y = r.y + 19;
    g.save();
    g.translate(x, y);
    g.fillStyle = pal().panel;
    g.strokeStyle = c.color;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, 17, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    pickupIcon(g, c.kind, 17);
    g.restore();
    drawLabel(g, c.label, x, y + 29, 11, '#ffffff');
  });
}
