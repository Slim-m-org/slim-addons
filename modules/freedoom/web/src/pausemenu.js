// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// The pause menu: sound, turning speed, saved games, a new game, leave.

import { MISMATCH } from './savestore.js';
import { $, fillSelect } from './startscreen.js';
import { SKILLS } from './text.js';

const percent = (v) => `${Math.round(v * 100)}%`;

function ago(at) {
  if (!at) return '';
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

export function createPauseMenu({ getPrefs, setPrefs, levels, saves, session, isCustom, toast, onClose, leave, touch, sendMenuKey, mayReplaceProgress, onSaved }) {
  const root = $('pause');
  const state = { openedAt: 0 };

  const bindSlider = (id, key, scale, format) => {
    const el = $(id);
    el.addEventListener('input', () => {
      const value = Number(el.value) / scale;
      setPrefs({ [key]: value });
      $(`${id}-o`).textContent = format(value);
    });
  };
  bindSlider('vol', 'volume', 100, percent);
  bindSlider('mus', 'music', 100, percent);
  bindSlider('sfx', 'sfx', 100, percent);
  bindSlider('sens', 'sens', 100, (v) => `${v.toFixed(1)}x`);
  $('mute').addEventListener('change', () => setPrefs({ muted: $('mute').checked }));
  $('resume').addEventListener('click', onClose);
  $('doommenu').addEventListener('click', () => {
    onClose();
    sendMenuKey();
  });
  $('restart').addEventListener('click', async () => {
    const skill = Number($('np-skill').value);
    const level = levels().find((l) => l.name === $('np-level').value);
    const episode = level.warp.length === 2 ? level.warp[0] : 1;
    const map = level.warp.at(-1);
    if (!(await mayReplaceProgress(episode, map))) return;
    setPrefs({ skill });
    onClose();
    session.newGame(skill, episode, map);
  });
  root.addEventListener('pointerdown', (e) => {
    if (e.target === root) onClose();
  });

  async function drawSlots() {
    const box = $('slots');
    box.replaceChildren();
    const note = $('save-note');
    if (isCustom()) {
      note.textContent = 'Saving works with the Freedoom data only.';
      return;
    }
    if (!saves.available) {
      note.textContent = 'This server does not keep saved games.';
      return;
    }
    note.textContent = 'Your progress is kept when each level starts. Your save is the one you make here.';
    const rows = [
      { name: 'Level start', describe: async () => describeStart(), read: () => readStart() },
      { name: 'Your save', save: true, describe: async () => saves.describeManual(), read: () => readManual() },
    ];
    for (const row of rows) box.append(slotLine(row));
  }

  async function describeStart() {
    const entry = await saves.readStart();
    return entry ? { label: entry.label, at: entry.at, incompatible: entry.incompatible } : null;
  }

  async function readStart() {
    const entry = await saves.readStart();
    if (!entry || entry.incompatible) return entry;
    return { run: () => session.restoreStart(entry) };
  }

  async function readManual() {
    const found = await saves.readManual();
    if (!found || found.incompatible) return found;
    return { run: () => session.load(found.bytes) };
  }

  function slotLine(row) {
    const line = document.createElement('div');
    line.className = 'slot';
    const info = document.createElement('span');
    info.textContent = `${row.name}: ...`;
    line.append(info);
    const load = document.createElement('button');
    load.type = 'button';
    load.className = 'btn';
    load.textContent = 'Load';
    load.disabled = true;
    load.addEventListener('click', async () => {
      load.disabled = true;
      const found = await row.read();
      if (!found || found.incompatible) {
        toast(found?.incompatible ? MISMATCH : 'That save could not be read');
        return;
      }
      onClose();
      found.run();
    });
    if (row.save) {
      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'btn';
      save.textContent = 'Save';
      save.addEventListener('click', () => saveNow(save));
      line.append(save, load);
    } else {
      line.append(document.createElement('span'), load);
    }
    row.describe().then((d) => {
      info.textContent = d ? `${row.name}: ${d.label}, ${ago(d.at)}${d.incompatible ? ', from another version' : ''}` : `${row.name}: empty`;
      load.disabled = !d || d.incompatible === true;
    });
    return line;
  }

  function saveNow(button) {
    button.disabled = true;
    const levelName = `E${session.engine.state('episode')}M${session.engine.state('map')}`;
    const started = session.saveManual(levelName, (result) => {
      toast(result.ok ? 'Saved' : result.reason);
      button.disabled = false;
      drawSlots();
      if (result.ok) onSaved();
    });
    if (!started) {
      toast('Nothing to save right now');
      button.disabled = false;
      return;
    }
    session.finishSaves();
  }

  return {
    get openedAt() {
      return state.openedAt;
    },
    open() {
      const p = getPrefs();
      $('vol').value = String(Math.round(p.volume * 100));
      $('mus').value = String(Math.round(p.music * 100));
      $('sfx').value = String(Math.round(p.sfx * 100));
      $('sens').value = String(Math.round(p.sens * 100));
      $('vol-o').textContent = percent(p.volume);
      $('mus-o').textContent = percent(p.music);
      $('sfx-o').textContent = percent(p.sfx);
      $('sens-o').textContent = `${p.sens.toFixed(1)}x`;
      $('mute').checked = p.muted;
      fillSelect($('np-skill'), SKILLS.map((label, i) => ({ value: i + 1, label: `${i + 1}: ${label}` })), p.skill);
      fillSelect($('np-level'), levels().map((l) => ({ value: l.name, label: l.title ? `${l.name} ${l.title}` : l.name })), session.engine ? `E${session.engine.state('episode')}M${session.engine.state('map')}` : '');
      $('doommenu').hidden = touch();
      state.openedAt = performance.now();
      root.hidden = false;
      $('resume').focus();
      drawSlots();
    },
    close() {
      root.hidden = true;
    },
  };
}
