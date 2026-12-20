// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// The start screen: skill, level, your own WAD, controls.

import { CONTROLS, SKILLS } from './text.js';

/** The element with this id; the page's own markup has them all, so it is never null. */
export const $ = (id) => /** @type {any} */ (document.getElementById(id));

function fillButtons(root, items, pressed, onPick, label) {
  root.replaceChildren();
  items.forEach((item, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    label(b, item, i);
    b.setAttribute('aria-pressed', String(pressed(item, i)));
    b.addEventListener('click', () => onPick(item, i));
    root.append(b);
  });
}

export function renderSkills(root, name, current, onPick) {
  fillButtons(root, SKILLS, (_, i) => i + 1 === current, (_, i) => onPick(i + 1), (b, _, i) => {
    b.textContent = String(i + 1);
    b.setAttribute('aria-label', `Skill ${i + 1}, ${SKILLS[i]}`);
  });
  name.textContent = `${current}: ${SKILLS[current - 1]}`;
}

export function renderLevels(root, levels, currentName, onPick) {
  fillButtons(root, levels, (l) => l.name === currentName, (l) => onPick(l), (b, l) => {
    const code = document.createElement('b');
    code.textContent = l.name;
    const title = document.createElement('small');
    title.textContent = l.title ?? '';
    b.append(code, title);
  });
}

export function renderControls(root) {
  root.replaceChildren();
  for (const [k, v] of CONTROLS) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    root.append(dt, dd);
  }
}

export function fillSelect(select, options, current) {
  select.replaceChildren();
  for (const { value, label } of options) {
    const o = document.createElement('option');
    o.value = String(value);
    o.textContent = label;
    o.selected = String(value) === String(current);
    select.append(o);
  }
}

export function say(el, text, bad = false) {
  el.textContent = text;
  el.classList.toggle('bad', bad);
}
