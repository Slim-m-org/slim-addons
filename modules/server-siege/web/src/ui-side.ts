import * as C from './consts.ts';
import { ENEMIES, TOWERS, canUpgrade, priceOf, spentOn } from './content.ts';
import { ICON, enemyIcon, towerIcon } from './icons.ts';
import { needsFirstTower } from './hint.ts';
import { LEVELS, laneOf } from './levels.ts';
import { SHORT, esc, groundOnly, statRows, upgradeDiff } from './ui-text.ts';
import { TGT_NAMES } from './sim-types.ts';
import { watchText } from './seating.ts';
import { waveInfo } from './waves.ts';
import type { Frame } from './view.ts';
import type { Member, StateMsg } from './wire.ts';

export interface SideModel {
  st: StateMsg;
  frame: Frame | null;
  slot: number;
  shop: number;
  cell: [number, number] | null;
  selected: number;
}

export const dot = (slot: number): string => `<span class="dot" style="background:${C.COLORS[slot] ?? '#fff'}"></span>`;
const rows = (list: Array<[string, string]>): string => `<dl class="kv">${list.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
const LANES = { A: 'Top road', B: 'Bottom road', split: 'Both roads' };

export function waveHtml(m: SideModel): string {
  const st = m.st;
  const w = (m.frame?.wave ?? 0) + 1;
  const last = !st.settings.endless && w > C.WAVES;
  if (last) return '<div class="wave-head"><b>Final wave is out</b></div>';
  const info = waveInfo(LEVELS[st.settings.level], w, st.crew, st.settings.diff);
  const mark = (i: number): string => (ENEMIES[i].air ? '<em>Air</em>' : ENEMIES[i].armor >= 2 ? '<em>Armor</em>' : ENEMIES[i].speed >= 1.7 ? '<em>Fast</em>' : '');
  const chips = info.counts.map((n, i) => (n > 0 ? `<button class="chip${ENEMIES[i].boss ? ' boss' : ''}" data-act="enemy" data-v="${i}" aria-label="${esc(ENEMIES[i].name)}, ${n}. Tap for details."><img alt="" src="${enemyIcon(i)}">${n}${mark(i)}</button>` : '')).join('');
  const tags = [info.boss ? '<span class="tag warn">Boss</span>' : '', info.air ? '<span class="tag">Fliers</span>' : '', LEVELS[st.settings.level].routes.length > 1 ? `<span class="tag">${LANES[laneOf(LEVELS[st.settings.level], w)]}</span>` : ''].join('');
  return `<div class="wave-head"><span><b>Next: wave ${w}${st.settings.endless ? '' : ` of ${C.WAVES}`}</b> ${tags}</span><span data-left></span></div><div class="chips">${chips}</div>${(m.frame?.wave ?? 0) === 0 ? '<p class="blurb">Tap an enemy to see what beats it. Press Start to begin early, and use the speed button to run the game faster.</p>' : ''}`;
}

function shopHtml(m: SideModel): string {
  const own = (k: number): number => (m.frame?.towers ?? []).filter((r) => r[1] === m.slot && r[2] === k).length;
  const tiles = TOWERS.map((t) => `<button class="tile${m.shop === t.id ? ' on' : ''}${groundOnly(t.id) ? ' ground' : ''}" data-act="shop" data-v="${t.id}" data-cost="${priceOf(t.id, own(t.id))}" aria-pressed="${m.shop === t.id}"><img alt="" src="${towerIcon(t.id)}"><b>${esc(t.name.replace('The ', ''))}</b><span class="ui-num">$${priceOf(t.id, own(t.id))}</span></button>`).join('');
  const first = needsFirstTower(m.frame, m.slot);
  let info = `<p class="blurb">${first ? 'Build your first tower on the glowing square. The gamer works anywhere, so start there.' : 'Pick a tower, then tap a free square. A tower hits what is inside its range circle.'}</p>`;
  if (m.shop >= 0) {
    const d = TOWERS[m.shop];
    const place = m.cell
      ? `<button class="ui-btn ui-btn--primary ui-btn--block" data-act="place" data-cost="${priceOf(d.id, own(d.id))}">Place here for $${priceOf(d.id, own(d.id))}</button>`
      : '<p class="blurb">Tap a free square on the map.</p>';
    const noDefender = d.attack === 'support' && !m.frame?.towers.some((t) => t[1] === m.slot && t[2] !== 3);
    const warn = noDefender ? '<div class="ui-notice ui-notice--bad">The streamer does not fight. Build a defender first.</div>' : '';
    const air = groundOnly(d.id) ? '<span class="tag warn">Ground only, cannot hit fliers</span>' : '';
    info = `<div class="card"><div class="card-head"><img alt="" src="${towerIcon(d.id)}"><div><b>${esc(d.name)}</b><span class="sub">${esc(d.role)} - ${esc(SHORT[d.id])}</span>${air}</div></div>${warn}${first ? '<p class="blurb">The glowing square is a good first spot.</p>' : ''}<p class="blurb">${esc(d.blurb)}</p>${rows(statRows(d.id, 0, 0))}${place}<button class="ui-btn ui-btn--ghost ui-btn--sm" data-act="cancel">Cancel</button></div>`;
  }
  return `<div class="shopwrap"><div class="shop">${tiles}</div>${info}</div>`;
}

function upHtml(m: SideModel, t: number[], mine: boolean): string {
  const d = TOWERS[t[2]];
  const cell = (path: 0 | 1): string => {
    const lvl = path === 0 ? t[5] : t[6];
    const pips = `<span class="pips">${[0, 1, 2].map((i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span>`;
    const head = `<span class="path"><span>${esc(d.paths[path])}</span>${pips}</span>`;
    if (lvl >= 3) return `<button class="up" disabled>${head}<b>Maxed</b><small>${esc(d.up[path][2].name)}</small></button>`;
    const tier = d.up[path][lvl];
    if (!canUpgrade(t[5], t[6], path)) return `<button class="up" disabled>${head}<b>${esc(tier.name)}</b><small>Closed: a tower can take five upgrades in all.</small></button>`;
    return `<button class="up" data-act="up" data-v="${path}" data-cost="${tier.cost}"${mine ? '' : ' disabled'}>${head}<b>${esc(tier.name)}</b><small>${esc(tier.text)}</small>${upgradeDiff(t[2], t[5], t[6], path).map((x) => `<small class="num">${esc(x)}</small>`).join('')}<span class="cost">$${tier.cost}</span></button>`;
  };
  return `<div class="ups">${cell(0)}${cell(1)}</div>`;
}

export function towerHtml(m: SideModel): string | null {
  const t = m.frame?.towers.find((x) => x[0] === m.selected);
  if (!t) return null;
  const d = TOWERS[t[2]];
  const mine = t[1] === m.slot;
  const owner = m.st.members.find((x) => x.slot === t[1]);
  const tgt = d.aimed ? `<div class="field"><span class="ui-label">Aims at</span><div class="ui-seg">${TGT_NAMES.map((n, i) => `<button data-act="tgt" data-v="${i}" aria-pressed="${t[7] === i}"${mine ? '' : ' disabled'}>${n}</button>`).join('')}</div></div>` : '';
  const value = Math.floor((spentOn(t[2], t[5], t[6]) + t[8]) * C.SELL_RATE);
  const next = t[5] + t[6];
  return `<div class="card"><div class="card-head"><img alt="" src="${towerIcon(d.id)}"><div><b>${esc(d.name)}</b><span class="sub">${dot(t[1])} ${mine ? 'Yours' : esc(owner?.name ?? 'A teammate')} - ${esc(d.role)}${next ? ` - ${next} upgrade${next > 1 ? 's' : ''}` : ''}</span>${groundOnly(t[2]) ? '<span class="tag warn">Ground only</span>' : ''}</div><div class="card-btns">${mine ? `<button class="ui-btn ui-btn--sm ui-btn--danger" data-act="sell">${ICON.sell} Sell $${value}</button>` : ''}<button class="ui-btn ui-btn--sm" data-act="deselect">Close</button></div></div>${rows(statRows(t[2], t[5], t[6]))}</div>${upHtml(m, t, mine)}${tgt}`;
}

export function playersHtml(m: SideModel): string {
  const list = m.st.members.filter((x) => x.slot >= 0).sort((a, b) => a.slot - b.slot);
  const me = m.slot >= 0;
  const row = (x: Member): string => {
    const give = me && x.slot !== m.slot && !x.away
      ? `<button class="ui-btn ui-btn--sm" data-act="give" data-to="${x.slot}" data-amt="25" title="Send $25 to ${esc(x.name)}">${ICON.send} 25</button><button class="ui-btn ui-btn--sm" data-act="give" data-to="${x.slot}" data-amt="100" title="Send $100 to ${esc(x.name)}">100</button>`
      : me && x.away && !x.bot && !x.cov ? `<button class="ui-btn ui-btn--sm" data-act="cover" data-v="${x.slot}" title="A bot plays for ${esc(x.name)} until they are back">Let a bot play</button>` : '';
    const tag = x.cov ? '<span class="tag">bot plays</span>' : x.bot ? '<span class="tag">bot</span>' : x.away ? '<span class="tag warn">away</span>' : '';
    return `<div class="prow${x.slot === m.slot ? ' mine' : ''}">${dot(x.slot)}<span class="nm">${esc(x.name)}${x.slot === m.slot ? ' (you)' : ''}</span>${tag}<span class="tag hidden" data-vote="${x.slot}" title="Speed vote"></span><span class="ui-num" data-money="${x.slot}"></span>${give}</div>`;
  };
  const watching = m.slot < 0 ? `<div class="ui-notice">${watchText(m.st, m.frame?.wave ?? 0)}</div>` : '';
  return `${watching}<div class="players${list.length < 2 ? ' solo' : ''}"><h3>Crew (send money to a teammate)</h3>${list.map(row).join('')}</div>`;
}

export function mainHtml(m: SideModel): string {
  if (m.slot < 0) return '';
  return towerHtml(m) ?? shopHtml(m);
}

export const sideSig = (m: SideModel): string => {
  const t = m.frame?.towers.find((x) => x[0] === m.selected);
  const key = t ? t.join(',') : `shop${m.shop}:${m.cell ? 1 : 0}`;
  const mem = m.st.members.map((x) => `${x.slot}${x.name}${x.bot ? 'b' : ''}${x.away ? 'a' : ''}${x.cov ? 'c' : ''}`).join('|');
  return `${m.slot}/${key}/${mem}/${m.frame?.wave ?? 0}/${m.frame?.towers.length ?? 0}/${m.st.settings.level}/${m.st.crew}`;
};

export const waveSig = (m: SideModel): string => `${(m.frame?.wave ?? 0) + 1}/${m.st.crew}/${m.st.settings.level}/${m.st.settings.diff}/${m.st.settings.endless}`;
