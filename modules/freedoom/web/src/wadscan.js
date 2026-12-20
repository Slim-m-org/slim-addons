// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Reads the directory of a WAD the person picked, to tell which game it is and which levels it has.

const MAX_WAD = 64 * 1024 * 1024;

const GAMES = [
  { file: 'doom2.wad', label: 'Doom II style', has: 'MAP01' },
  { file: 'doom.wad', label: 'Doom style', has: 'E1M1' },
];

function lumpNames(bytes) {
  if (bytes.length < 12 || bytes.length > MAX_WAD) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const count = view.getInt32(4, true);
  const table = view.getInt32(8, true);
  if ((type !== 'IWAD' && type !== 'PWAD') || count < 1 || table < 12 || table + count * 16 > bytes.length) return null;
  const names = [];
  for (let i = 0; i < count; i++) {
    let name = '';
    for (let k = 0; k < 8; k++) {
      const c = bytes[table + i * 16 + 8 + k];
      if (!c) break;
      name += String.fromCharCode(c);
    }
    names.push(name.toUpperCase());
  }
  return { type, names };
}

/** What the engine is told the file is called: it picks its rules from the name. */
function fileNameFor(names) {
  const set = new Set(names);
  if (set.has('MAP01')) {
    // Freedoom carries the Final Doom level names too, so it is told apart by its own marker lump.
    if (set.has('FREEDOOM')) return 'doom2.wad';
    if (set.has('REDTNT2')) return 'tnt.wad';
    if (set.has('CAMO1')) return 'plutonia.wad';
    return 'doom2.wad';
  }
  if (set.has('E4M1')) return 'doomu.wad';
  if (set.has('E3M1')) return 'doom.wad';
  return 'doom1.wad';
}

function levelsOf(names) {
  const levels = [];
  for (const name of names) {
    const e = /^E(\d)M(\d)$/.exec(name);
    if (e) levels.push({ name, warp: [Number(e[1]), Number(e[2])], label: name });
    const m = /^MAP(\d\d)$/.exec(name);
    if (m) levels.push({ name, warp: [Number(m[1])], label: name });
  }
  return levels;
}

export function scanWad(bytes) {
  const dir = lumpNames(bytes);
  if (!dir) return { ok: false, reason: 'That does not look like a WAD file.' };
  if (dir.type !== 'IWAD') return { ok: false, reason: 'That is a patch WAD. Pick the main game file, an IWAD.' };
  const levels = levelsOf(dir.names);
  if (!levels.length || !dir.names.includes('PLAYPAL')) return { ok: false, reason: 'That WAD has no Doom levels in it.' };
  const file = fileNameFor(dir.names);
  const game = GAMES.find((g) => dir.names.includes(g.has));
  return { ok: true, file, levels, kind: game?.label ?? 'Doom' };
}

export function engineArgs({ file, skill, warp }) {
  return ['doom', '-iwad', `/${file}`, '-skill', String(skill), '-warp', ...warp.map(String), '-mb', '24', '-config', '/default.cfg', '-extraconfig', '/extra.cfg'];
}

const MAX_WAD_BYTES = 64 * 1024 * 1024;

/** The bytes of a file the person picked, or the sentence that says why it was not taken. */
export async function readPickedWad(file) {
  if (file.size > MAX_WAD_BYTES) return { ok: false, reason: `That file is ${Math.round(file.size / 1048576)} MB. A game file over ${MAX_WAD_BYTES / 1048576} MB is not taken here.` };
  try {
    return { ok: true, bytes: new Uint8Array(await file.arrayBuffer()) };
  } catch {
    return { ok: false, reason: 'That file could not be read. It may be too big for this device.' };
  }
}
