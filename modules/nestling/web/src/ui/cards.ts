import { BIRDS } from '../data/index.ts';
import { costTotal } from '../rules/bonus.ts';
import { describeAbility, describeEnd } from '../rules/describe.ts';
import { FOODS, HAB_NAME, SIZE_NAME, type BirdDef, type Cost, type Hab } from '../rules/types.ts';
import { foodIcon, habOf, paintScene, sceneCanvas, withFoodIcons } from './art.ts';
import { points } from '../util.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { TRIGGER_ICON } from './icons.ts';

export function costChips(cost: Cost, big = false): HTMLElement {
  const wrap = h('span', { class: 'cost' });
  FOODS.forEach((f, i) => {
    for (let k = 0; k < (cost[f] ?? 0); k++) wrap.append(foodIcon(i, big ? 20 : 15));
  });
  for (let k = 0; k < (cost.a ?? 0); k++) wrap.append(h('span', { class: 'fi any', text: '?', title: 'Any food' }));
  if (costTotal(cost) === 0) wrap.append(h('span', { class: 'ui-dim', text: 'free' }));
  return wrap;
}

export function eggDots(eggs: number, cap: number): HTMLElement {
  const wrap = h('span', { class: 'eggs', attrs: { 'aria-label': `${eggs} of ${cap} eggs` } });
  for (let k = 0; k < cap; k++) wrap.append(h('i', { class: k < eggs ? 'on' : '' }));
  return wrap;
}

export interface TileOpts { eggs: number; row: number }

export function effectText(d: BirdDef): string {
  if (d.ab) return describeAbility(d.ab);
  return d.end ? describeEnd(d.end) : 'Just points.';
}

// What a bird does, in one short line: what sets it off, then what it gives.
export function effectEl(idx: number): HTMLElement {
  const d = BIRDS[idx];
  const text = effectText(d);
  const icon = d.ab ? TRIGGER_ICON[d.ab.on]?.() : null;
  return h('span', { class: 'fxl' }, icon ?? null, h('span', {}, ...withFoodIcons(text)));
}

export function artOf(idx: number, hab: Hab, w: number, h2: number): HTMLElement {
  const d = BIRDS[idx];
  const canvas = sceneCanvas(idx, hab, w, h2);
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  return h('span', { class: 'art' }, canvas, h('span', { class: 'pts', text: String(d.pts) }), d.ab ? h('span', { class: 'reactdot', title: 'Reacts to what happens' }) : null);
}

// A bird as it sits on a board: its scene across the card, name, effect and nest.
export function tile(idx: number, o: TileOpts): HTMLButtonElement {
  const d = BIRDS[idx];
  const hab = habOf(idx, o.row);
  return h('button', { class: 'tile', attrs: { 'data-bird': d.id, 'aria-label': `${d.name}, ${points(d.pts)}` } },
    artOf(idx, hab, 200, 96),
    h('span', { class: 'nm', text: d.name }),
    effectEl(idx),
    d.cap > 0 ? eggDots(o.eggs, d.cap) : h('span', { class: 'eggs none', text: 'no nest' }));
}

export function handCard(idx: number): HTMLButtonElement {
  const d = BIRDS[idx];
  return h('button', { class: 'hcard', attrs: { 'data-bird': d.id, 'aria-label': d.name } },
    artOf(idx, d.habs[0], 200, 96),
    h('span', { class: 'hmeta' }, h('span', { class: 'nm', text: d.name }), h('span', { class: 'habs' }, ...d.habs.map((x) => h('i', { class: `hb ${x}`, title: HAB_NAME[x] })))),
    costChips(d.cost),
    effectEl(idx));
}

export function fullCard(idx: number, hab: Hab): HTMLElement {
  const d = BIRDS[idx];
  const canvas = h('canvas', { class: 'art' });
  const el = h('div', { class: 'fcard' },
    canvas,
    h('div', { class: 'ft' }, h('b', { class: 'big', text: d.name }), h('span', { class: 'bigpts', text: `${d.pts}` })),
    h('div', { class: 'ui-dim latin', text: `${d.latin} - ${d.fam}` }),
    h('div', { class: 'facts' },
      h('span', { class: 'ui-pill ui-pill--muted', text: SIZE_NAME[d.size] }),
      ...d.habs.map((x) => h('span', { class: `ui-pill hbp ${x}`, text: HAB_NAME[x] })),
      h('span', { class: 'ui-pill ui-pill--muted', text: d.cap ? `Nest for ${d.cap}` : 'No nest' })),
    h('div', { class: 'row2' }, h('span', { class: 'ui-label', text: 'Costs' }), costChips(d.cost, true)),
    d.ab ? h('p', { class: 'fx', text: describeAbility(d.ab) }) : null,
    d.end ? h('p', { class: 'fx', text: describeEnd(d.end) }) : null,
    h('p', { class: 'blurb', text: d.blurb }));
  paintScene(canvas, idx, hab, 280, 190);
  canvas.style.width = '100%';
  canvas.style.height = 'auto';
  canvas.dataset.idx = String(idx);
  canvas.dataset.hab = hab;
  return el;
}
