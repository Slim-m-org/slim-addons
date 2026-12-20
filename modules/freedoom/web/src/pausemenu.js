// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// The pause menu: sound, turning speed, saved games, a new game, leave.

import { MISMATCH } from './savestore.js';
import { slotLine as describeSlot } from './slotinfo.js';
import { $, fillSelect } from './startscreen.js';
import { SKILLS } from './text.js';

const percent = (v) => `${Math.round(v * 100)}%`;

export function createPauseMenu({ askReplace, getPrefs, setPrefs, levels, saves, session, isCustom, toast, onClose, leave, touch, sendMenuKey, mayReplaceProgress, onSaved }) {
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
    if (!entry || entry.incompatible || entry.unknown) return entry;
    return { run: () => session.restoreStart(entry) };
  }

  async function readManual() {
    const found = await saves.readManual();
    if (!found || found.incompatible || found.unknown) return found;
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
      if (!found || found.incompatible || found.unknown) {
        toast(found?.incompatible ? MISMATCH : found?.unknown ? 'The server did not answer, so that save could not be read. Try again.' : 'That save could not be read');
        load.disabled = Boolean(found?.incompatible);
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
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn';
      del.textContent = 'Delete';
      del.disabled = true;
      del.addEventListener('click', () => deleteNow(del));
      line.append(save, load, del);
      row.onDescribed = (d) => {
        del.disabled = !d || d.unknown === true;
      };
    } else {
      line.append(document.createElement('span'), load, document.createElement('span'));
    }
    row.describe().then((d) => {
      const shown = describeSlot(row.name, d);
      info.textContent = shown.text;
      load.disabled = !shown.canLoad;
      row.onDescribed?.(d);
    });
    return line;
  }

  async function deleteNow(button) {
    button.disabled = true;
    if (!(await askReplace('Delete your save? This cannot be undone.', 'Delete it', 'Keep it'))) {
      button.disabled = false;
      return;
    }
    const result = await saves.deleteManual();
    toast(result.ok ? 'Deleted' : result.reason);
    drawSlots();
    if (result.ok) onSaved();
  }

  function saveNow(button, replace = false) {
    button.disabled = true;
    const levelName = `E${session.engine.state('episode')}M${session.engine.state('map')}`;
    const started = session.saveManual(levelName, async (result) => {
      if (result.needsReplace && !replace) {
        const sure = await askReplace(result.reason, 'Replace it', 'Keep it');
        if (sure) saveNow(button, true);
        else button.disabled = false;
        return;
      }
      toast(result.ok ? 'Saved' : result.reason);
      button.disabled = false;
      drawSlots();
      if (result.ok) onSaved();
    }, replace);
    if (started !== true) {
      toast(started);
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
