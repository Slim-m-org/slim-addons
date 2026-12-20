// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Cuts Freedoom Phase 1 down to its first episode and what that episode uses.
// Usage: node trim-wad.mjs <freedoom1.wad> <out.wad> [report.json]
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadTables, spritesFor } from './engine-tables.mjs';
import { readWad, writeWad } from './wad.mjs';

const ENGINE = fileURLToPath(new URL('../../engine/src', import.meta.url));
const MAPS = ['E1M1', 'E1M2', 'E1M3', 'E1M4', 'E1M5', 'E1M6', 'E1M7', 'E1M8', 'E1M9'];
const MAP_PARTS = ['THINGS', 'LINEDEFS', 'SIDEDEFS', 'VERTEXES', 'SEGS', 'SSECTORS', 'NODES', 'SECTORS', 'REJECT', 'BLOCKMAP'];
const WEAPON_THINGS = { 2001: 'shotgun', 2002: 'chaingun', 2003: 'missile', 2004: 'plasma', 2005: 'chainsaw', 2006: 'bfg' };
const ALWAYS = ['MT_PLAYER', 'MT_PUFF', 'MT_BLOOD', 'MT_TFOG', 'MT_IFOG', 'MT_CLIP', 'MT_SHOTGUN', 'MT_CHAINGUN', 'MT_TELEPORTMAN'];
// Screens and pictures for the other episodes, the first help page (the menu entry is removed), and the end text of Doom 2.
// HELP2 and CREDIT stay: the end of episode 1 draws one of them.
const DROP_NAMES = /^(DEMO\d|ENDOOM|HELP1|WIMAP[12]|WIA[12]\d+|TEXTURE2|DMXGUS|DEHACKED|D_(E[234]M\d|BUNNY)|DP[A-Z0-9]+|DPPSTART|DSPSTART|E[234]M\d|CWILV\d+|END[0-6]|BOSSBACK|VICTORY2|SKY[234]|PFUB[12]|C\d?END|ENDPIC)$/;

// The background of the text after the last level of episode 1.
const FINALE_FLATS = ['FLOOR4_8'];

const name8 = (b, at) => b.toString('latin1', at, at + 8).replace(/\0.*$/, '').toUpperCase();

function textureList(lump) {
  const count = lump.readInt32LE(0);
  const list = [];
  for (let i = 0; i < count; i++) {
    const at = lump.readInt32LE(4 + i * 4);
    const patches = lump.readInt16LE(at + 20);
    list.push({ name: name8(lump, at), bytes: lump.subarray(at, at + 22 + patches * 10), patches: Array.from({ length: patches }, (_, p) => lump.readInt16LE(at + 22 + p * 10 + 4)) });
  }
  return list;
}

function textureLump(list) {
  const head = 4 + list.length * 4;
  const out = Buffer.alloc(head + list.reduce((n, t) => n + t.bytes.length, 0));
  out.writeInt32LE(list.length, 0);
  let at = head;
  list.forEach((t, i) => {
    out.writeInt32LE(at, 4 + i * 4);
    t.bytes.copy(out, at);
    at += t.bytes.length;
  });
  return out;
}

export function trim(wadPath) {
  const wad = readWad(wadPath);
  const tables = loadTables(ENGINE);
  const lumps = wad.lumps;
  const byName = new Map();
  lumps.forEach((l, i) => { if (!byName.has(l.name)) byName.set(l.name, i); });
  const at = (n) => lumps[byName.get(n)].data;

  const things = new Set([1, 2, 3, 4, 11, 14]);
  const sidedefNames = new Set();
  const flatNames = new Set(['F_SKY1']);
  const mapData = new Map();
  for (const map of MAPS) {
    const start = byName.get(map);
    for (let i = 1; i <= MAP_PARTS.length; i++) mapData.set(lumps[start + i].name + '@' + map, lumps[start + i]);
    const t = lumps[start + 1].data;
    for (let o = 0; o + 10 <= t.length; o += 10) things.add(t.readUInt16LE(o + 6));
    const sides = lumps[start + 3].data;
    for (let o = 0; o + 30 <= sides.length; o += 30) for (const k of [4, 12, 20]) sidedefNames.add(name8(sides, o + k));
    const sectors = lumps[start + 8].data;
    for (let o = 0; o + 26 <= sectors.length; o += 26) for (const k of [4, 12]) flatNames.add(name8(sectors, o + k));
  }
  sidedefNames.delete('-');

  const weapons = ['fist', 'pistol', 'shotgun', 'chaingun', ...[...things].map((n) => WEAPON_THINGS[n]).filter(Boolean)];
  const { sprites, mobjTypes } = spritesFor(tables, [...things], ALWAYS, weapons);

  const textures = [...textureList(at('TEXTURE1')), ...(lumps.some((l) => l.name === 'TEXTURE2') ? textureList(at('TEXTURE2')) : [])];
  const keepTexture = new Set([textures[0].name, ...sidedefNames, ...tables.switches]);
  for (const a of tables.animations.filter((x) => x.texture)) {
    const from = textures.findIndex((t) => t.name === a.start);
    const to = textures.findIndex((t) => t.name === a.end);
    if (from < 0 || to < 0) continue;
    const used = textures.slice(from, to + 1).some((t) => keepTexture.has(t.name));
    if (used) textures.slice(from, to + 1).forEach((t) => keepTexture.add(t.name));
  }
  const keptTextures = textures.filter((t) => keepTexture.has(t.name));
  const pnames = at('PNAMES');
  const patchNames = Array.from({ length: pnames.readInt32LE(0) }, (_, i) => name8(pnames, 4 + i * 8));
  const keepPatch = new Set(keptTextures.flatMap((t) => t.patches.map((p) => patchNames[p])));

  const flatsInOrder = [];
  let section = '';
  for (const l of lumps) {
    if (l.name === 'F_START') section = 'flat';
    else if (l.name === 'F_END') section = '';
    else if (section === 'flat' && l.data.length === 4096) flatsInOrder.push(l.name);
  }
  const keepFlat = new Set([...flatNames, ...FINALE_FLATS]);
  for (const a of tables.animations.filter((x) => !x.texture)) {
    const from = flatsInOrder.indexOf(a.start);
    const to = flatsInOrder.indexOf(a.end);
    if (from >= 0 && to >= 0 && flatsInOrder.slice(from, to + 1).some((f) => keepFlat.has(f))) flatsInOrder.slice(from, to + 1).forEach((f) => keepFlat.add(f));
  }

  const sfxDrop = new Set();
  const usedByKept = new Set();
  const usedByDropped = new Set();
  for (const m of tables.mobjs) for (const s of m.sounds) (mobjTypes.has(m.name) ? usedByKept : usedByDropped).add(s);
  const hardcoded = new Set();
  for (const f of readdirSync(ENGINE).filter((x) => x.endsWith('.c') && x !== 'info.c' && x !== 'sounds.c')) {
    for (const m of readFileSync(`${ENGINE}/${f}`, 'latin1').matchAll(/\bsfx_(\w+)/g)) hardcoded.add(m[1]);
  }
  for (const s of usedByDropped) if (!usedByKept.has(s) && !hardcoded.has(s)) sfxDrop.add(s);
  const sfxByName = new Map(tables.sfx.map((s) => [s.name, s]));
  const sfxKeepLump = new Set();
  for (const s of tables.sfx) {
    if (s.name === 'none' || sfxDrop.has(s.name)) continue;
    sfxKeepLump.add('DS' + (s.link ?? s.name).toUpperCase());
  }
  void sfxByName;

  const out = [];
  const kept = { map: 0, sprite: 0, patch: 0, flat: 0, sfx: 0, music: 0, other: 0 };
  section = '';
  for (let i = 0; i < lumps.length; i++) {
    const l = lumps[i];
    const n = l.name;
    if (/^(S|F|P|P1|P2|P3|F1|F2|F3)_START$/.test(n)) { section = n[0]; out.push(l); continue; }
    if (/^(S|F|P|P1|P2|P3|F1|F2|F3)_END$/.test(n)) { section = ''; out.push(l); continue; }
    if (/^E\dM\d$/.test(n)) {
      if (!MAPS.includes(n)) { i += MAP_PARTS.length; continue; }
      out.push(l);
      for (let k = 1; k <= MAP_PARTS.length; k++) {
        const part = lumps[i + k];
        out.push(part.name === 'REJECT' ? { name: 'REJECT', data: Buffer.alloc(part.data.length) } : part);
      }
      i += MAP_PARTS.length;
      kept.map++;
      continue;
    }
    if (section === 'S') { if (sprites.has(n.slice(0, 4))) { out.push(l); kept.sprite++; } continue; }
    if (section === 'F') { if (l.data.length !== 4096 || keepFlat.has(n)) { out.push(l); if (l.data.length) kept.flat++; } continue; }
    if (section === 'P') { if (l.data.length === 0 || keepPatch.has(n)) { out.push(l); kept.patch++; } continue; }
    if (n === 'TEXTURE1') { out.push({ name: n, data: textureLump(keptTextures) }); kept.other++; continue; }
    if (DROP_NAMES.test(n)) continue;
    if (/^DS/.test(n)) { if (sfxKeepLump.has(n)) { out.push(l); kept.sfx++; } continue; }
    if (/^D_/.test(n)) kept.music++;
    else kept.other++;
    out.push(l);
  }

  const report = { kept, textures: keptTextures.length, droppedSfx: [...sfxDrop].sort(), sprites: [...sprites].sort(), things: [...things].sort((a, b) => a - b) };
  return { wad: writeWad('IWAD', out), report, source: sha256(readFileSync(wadPath)) };
}

const sha256 = (b) => createHash('sha256').update(b).digest('hex');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [input, output, reportPath] = process.argv.slice(2);
  const { wad, report, source } = trim(input);
  writeFileSync(output, wad);
  console.log(JSON.stringify({ ...report, source, trimmed: sha256(wad), bytes: wad.length }, null, 1).slice(0, 1500));
  if (reportPath) writeFileSync(reportPath, JSON.stringify({ ...report, source, trimmed: sha256(wad) }, null, 1) + '\n');
}
