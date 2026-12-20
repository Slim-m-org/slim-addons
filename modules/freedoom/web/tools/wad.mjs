// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Reads and writes the WAD container: a header, the lump bytes, then a 16 byte directory entry per lump.
import { readFileSync } from 'node:fs';

export function parseWad(bytes) {
  const b = Buffer.from(bytes);
  const type = b.toString('latin1', 0, 4);
  if (type !== 'IWAD' && type !== 'PWAD') throw new Error('not a WAD');
  const count = b.readInt32LE(4);
  const table = b.readInt32LE(8);
  const lumps = [];
  for (let i = 0; i < count; i++) {
    const at = table + i * 16;
    const pos = b.readInt32LE(at);
    const size = b.readInt32LE(at + 4);
    const name = b.toString('latin1', at + 8, at + 16).replace(/\0.*$/, '');
    lumps.push({ name, data: b.subarray(pos, pos + size) });
  }
  return { type, lumps };
}

export function readWad(path) {
  return parseWad(readFileSync(path));
}

export function writeWad(type, lumps) {
  let size = 12;
  for (const l of lumps) size += l.data.length;
  const out = Buffer.alloc(size + lumps.length * 16);
  out.write(type, 0, 'latin1');
  out.writeInt32LE(lumps.length, 4);
  out.writeInt32LE(size, 8);
  let pos = 12;
  lumps.forEach((l, i) => {
    l.data.copy(out, pos);
    const at = size + i * 16;
    out.writeInt32LE(l.data.length ? pos : 0, at);
    out.writeInt32LE(l.data.length, at + 4);
    out.write(l.name, at + 8, 'latin1');
    pos += l.data.length;
  });
  return out;
}
