import { WEAPONS } from '../combat.ts';
import { BUFFS } from './buffs.ts';
import { CARDS } from './cards.ts';
import { KIND_BOSS, KIND_NAMES, KIND_WAILER, ST_DYING } from './foes.ts';
import { CSS } from './hudcss.ts';
import { marksOf, MARK_POOL } from './hudmarks.ts';
import { UPGRADES } from './layout.ts';
import type { Prompt, SvMirror } from './mirror.ts';
import { PHASE_OVER, PHASE_PREP, type SvFrame, type SvPlayer } from './pack.ts';
import { forgeLevel } from './shop.ts';
import { SPECIAL_BLACKOUT, SPECIAL_NAMES, SPECIAL_RULES, SPECIAL_RUSH, SPECIAL_WHITEOUT, WIN_WAVE } from './waves.ts';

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
  // The weapon in this player's hands, so the forge level can be shown.
  held: number;
  summaryLeftSec: number;
  // True while the player uses a controller, whose arrows pick a reward.
  pad: boolean;
}

const KEY_PICKS = ['1', '2', '3'];
const PAD_PICKS = ['Up', 'Left', 'Right'];

const COLORS = ['#ff8a4a', '#58d3ff', '#ffd36a', '#7dff9a'];
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

// Names come from other people, and these lines are set as HTML.
const plain = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// What the team is trying to do right now, in one line that stays on screen.
export function goalOf(z: SvFrame, me: SvPlayer | undefined): { text: string; hot: boolean } {
  if (me && me.offer.length > 0) return { text: 'Pick a reward', hot: true };
  if (z.exit === 1) return { text: z.pad > 0 ? 'Hold the pad: everyone stays on it' : 'Everyone to the sled pad past the garage gate, or stay on', hot: true };
  const wailer = z.foes.some((f) => f.kind === KIND_WAILER && f.state !== ST_DYING);
  if (z.phase !== PHASE_PREP && wailer) return { text: 'Kill the Wailer first: its cry drives the pack', hot: true };
  if (z.phase !== PHASE_PREP && z.foes.some((f) => f.kind === KIND_BOSS && f.state !== ST_DYING)) return { text: `Bring down ${KIND_NAMES[KIND_BOSS]}: dodge the red floor, shoot the glowing chest`, hot: true };
  if (z.phase === PHASE_PREP) return { text: z.wave === 0 ? 'Spend your points, then hold the windows: foes pull the boards off and climb in' : 'Repair boards, spend points, open a door. Revive anyone down', hot: false };
  if (z.wave >= WIN_WAVE) return { text: `Endless night: wave ${z.wave}. The sled waits at the garage`, hot: false };
  return { text: `Survive to wave ${WIN_WAVE}, then reach the sled`, hot: false };
}

// The survival screen furniture: wave, goal, points, what the use key would do, the team, labels in the world, and the end of the run.
export class SurvivalHud {
  private readonly root: HTMLDivElement;
  private readonly wave: HTMLDivElement;
  private readonly goal: HTMLDivElement;
  private readonly count: HTMLDivElement;
  private readonly pts: HTMLDivElement;
  private readonly team: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly down: HTMLDivElement;
  private readonly over: HTMLDivElement;
  private readonly mood: HTMLDivElement;
  private readonly buffs: HTMLDivElement;
  private readonly boss: HTMLDivElement;
  private readonly note: HTMLDivElement;
  private readonly cards: HTMLDivElement;
  private readonly marks: HTMLDivElement[] = [];
  private last = new Map<string, string>();

  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root = el('sv');
    this.root.hidden = true;
    this.mood = el('mood', this.root);
    this.wave = el('wave', this.root);
    this.goal = el('goal', this.root);
    this.count = el('count', this.root);
    this.team = el('team', this.root);
    this.buffs = el('buffs', this.root);
    this.boss = el('boss', this.root);
    this.note = el('banner', this.root);
    this.pts = el('pts', this.root);
    this.cards = el('cards', this.root);
    this.prompt = el('prompt', this.root);
    this.down = el('down', this.root);
    for (let i = 0; i < MARK_POOL; i++) this.marks.push(el('tag', this.root));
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
    const over = z.phase === PHASE_OVER;
    this.showWave(z);
    this.mood.className = `mood${z.phase === PHASE_PREP ? '' : z.special === SPECIAL_WHITEOUT ? ' white' : z.special === SPECIAL_BLACKOUT ? ' black' : z.special === SPECIAL_RUSH ? ' rush' : ''}`;
    this.showGoal(z, me);
    this.showCount(z);
    this.text('buffs', this.buffs, z.buffs.map((b) => `<span style="border-color:${hex(BUFFS[b.type].color)}">${BUFFS[b.type].name} ${b.sec}</span>`).join(''));
    this.showBoss(z.foes);
    this.showPoints(me, f.held);
    this.showTeam(f, z);
    this.showCards(me, f.pad);
    this.showPrompt(f.prompt, (me?.offer.length ?? 0) > 0);
    this.showDown(over ? 0 : me?.st ?? 0, me?.rem ?? 0, me?.lives ?? 0);
    this.showMarks(f, z, me, over);
    this.showOver(f, z, over);
  }

  // Called when something worth announcing happens: a boss, a special wave, a gift.
  banner(title: string, sub: string, color: number): void {
    this.note.innerHTML = `<b style="color:${hex(color)}">${plain(title)}</b><i>${plain(sub)}</i>`;
    this.note.classList.remove('show');
    void this.note.offsetWidth;
    this.note.classList.add('show');
  }

  private showWave(z: SvFrame): void {
    const prep = z.phase === PHASE_PREP;
    const tag = z.special > 0 && !prep ? ` - ${SPECIAL_NAMES[z.special]}` : '';
    const head = z.wave === 0 ? 'GET READY' : `WAVE ${z.wave}<span> / ${WIN_WAVE}${tag}</span>`;
    const sub = prep ? (z.wave === 0 ? 'the night begins' : 'wave cleared') : `${z.left} left${z.special > 0 ? `. ${SPECIAL_RULES[z.special]}` : ''}`;
    this.text('wave', this.wave, `<b>${head}</b><i>${plain(sub)}</i>`);
  }

  private showGoal(z: SvFrame, me: SvPlayer | undefined): void {
    const g = goalOf(z, me);
    this.goal.className = `goal${g.hot ? ' hot' : ''}`;
    this.text('goal', this.goal, plain(g.text));
  }

  private showCount(z: SvFrame): void {
    const on = z.phase === PHASE_PREP && z.breakMs > 0;
    this.count.style.display = on ? '' : 'none';
    if (!on) return;
    const total = z.wave === 0 ? 30000 : 18000;
    this.text('count', this.count, `${z.wave === 0 ? 'First wave' : 'Next wave'} in <b>${Math.ceil(z.breakMs / 1000)}</b><div class="bar"><div style="width:${Math.min(100, Math.round((z.breakMs / total) * 100))}%"></div></div>`);
  }

  private showBoss(foes: Array<{ kind: number; state: number; hp: number }>): void {
    const boss = foes.find((f) => f.kind === KIND_BOSS && f.state !== ST_DYING);
    this.boss.style.display = boss ? '' : 'none';
    if (boss) this.text('boss', this.boss, `${KIND_NAMES[KIND_BOSS].toUpperCase()}<div><div style="width:${Math.round((boss.hp / 15) * 100)}%"></div><i style="left:33%"></i><i style="left:66%"></i></div>`);
  }

  private showPoints(me: SvPlayer | undefined, held: number): void {
    const owned = me?.upg ?? 0;
    const chips = UPGRADES.slice(0, 4).map((u, i) => `<span title="${u.name}" style="background:${(owned & (1 << i)) !== 0 ? COLORS[i] : 'transparent'}"></span>`).join('');
    const lives = me && me.lives > 0 ? `<u>Last Stand x${me.lives}</u>` : '';
    const level = me ? forgeLevel(me.wl, held) : 0;
    const gun = level > 0 ? `<small>${WEAPONS[held]?.name ?? ''} +${level}</small>` : '';
    const cards = me ? CARDS.filter((c) => (me.cards & (1 << c.id)) !== 0).map((c) => c.name).join(', ') : '';
    this.text('pts', this.pts, `<small>POINTS</small><b>${me?.points ?? 0}</b><div class="chips">${chips}${lives}</div>${gun}${cards ? `<small>${plain(cards)}</small>` : ''}`);
  }

  private showTeam(f: HudFeed, z: SvFrame): void {
    const rows = z.players.map((p) => {
      const state = p.st === 1 ? `DOWN ${p.rem} s` : p.st === 2 ? 'out till next wave' : `${p.points}`;
      return `<div class="${p.st === 1 ? 'down' : p.st === 2 ? 'out' : ''}${p.slot === f.slot ? ' me' : ''}"><span>${plain(f.name(p.slot))}</span><span>${state}</span></div>`;
    });
    this.text('team', this.team, z.players.length > 1 ? rows.join('') : '');
  }

  private showCards(me: SvPlayer | undefined, pad: boolean): void {
    const offer = me?.offer ?? [];
    this.cards.style.display = offer.length ? '' : 'none';
    if (!offer.length) return;
    this.text('cards', this.cards, offer.map((id, i) => `<div><kbd>${(pad ? PAD_PICKS : KEY_PICKS)[i]}</kbd><b>${CARDS[id].name}</b><span class="gain">${CARDS[id].gain}</span><br><span class="cost">but ${CARDS[id].cost}</span></div>`).join(''));
  }

  private showPrompt(p: Prompt | null, raised: boolean): void {
    this.prompt.style.display = p ? '' : 'none';
    if (!p) return;
    this.prompt.className = `prompt${p.ok ? '' : ' no'}${raised ? ' raised' : ''}`;
    const bar = p.progress > 0 ? `<div class="bar"><div style="width:${Math.round(p.progress * 100)}%"></div></div>` : '';
    const price = p.price === null ? '' : `<b>${p.price}</b>`;
    this.text('prompt', this.prompt, `<kbd>${p.key.replace('Hold ', '')}</kbd>${p.key.startsWith('Hold') ? 'hold ' : ''}${plain(p.action)}${price}${p.why ? `<small>${p.ok ? '' : 'need '}${plain(p.why)}</small>` : ''}${bar}`);
  }

  private showDown(st: number, rem: number, lives: number): void {
    this.down.style.display = st === 0 ? 'none' : '';
    if (st === 0) return;
    this.text('down', this.down, st === 1 ? `You are down<small>A teammate can revive you - ${rem} s left${lives > 0 ? '' : ''}</small>` : 'You are out<small>You are back when the next wave starts</small>');
  }

  private showMarks(f: HudFeed, z: SvFrame, me: SvPlayer | undefined, over: boolean): void {
    const here = f.where(f.slot);
    const list = over || !me || !here ? [] : marksOf({ frame: z, me, slot: f.slot, held: f.held, at: here, name: f.name, where: f.where, project: f.project });
    this.marks.forEach((node, i) => {
      const m = list[i];
      const s = m ? f.project(m.x, m.y, m.z) : null;
      node.style.display = s?.visible ? '' : 'none';
      if (!m || !s?.visible) return;
      node.style.left = `${s.x}px`;
      node.style.top = `${s.y}px`;
      node.className = `tag ${m.cls}`;
      this.text(`mk${i}`, node, m.html);
    });
  }

  private showOver(f: HudFeed, z: SvFrame, over: boolean): void {
    this.over.style.display = over ? '' : 'none';
    if (!over) return;
    const rows = [...z.players].sort((a, b) => b.kills - a.kills);
    const best = rows[0]?.slot;
    const body = rows.map((p) => `<tr${p.slot === best ? ' class="best"' : ''}><td>${plain(f.name(p.slot))}</td><td>${p.kills}</td><td>${Math.round(p.dmg)}</td><td>${p.revives}</td><td>${p.repairs}</td><td>${p.downs}</td><td>${p.points}</td></tr>`).join('');
    const title = z.won ? 'YOU MADE IT OUT' : 'THE NIGHT TOOK THE STATION';
    const line = z.won ? `The sled took everyone off on wave ${Math.max(1, z.wave)}` : `You held out to wave ${Math.max(1, z.wave)} of ${WIN_WAVE}`;
    this.text('over', this.over, `<h1 class="${z.won ? 'win' : ''}">${title}</h1><p>${line}</p><p>${z.kills} foes brought down, ${z.earned} points earned</p><table><tr><th>PLAYER</th><th>KILLS</th><th>DAMAGE</th><th>REVIVES</th><th>REPAIRS</th><th>DOWNED</th><th>POINTS</th></tr>${body}</table><p class="next">New run in ${f.summaryLeftSec} s</p>`);
  }
}
