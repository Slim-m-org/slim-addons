// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Raw deflate, with the browser's own decompressor when it has one and a small decoder when it has not.

const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** A canonical Huffman table: how many codes of each length, and the symbols in code order. */
function table(lengths) {
  const count = new Uint16Array(16);
  for (const n of lengths) count[n]++;
  count[0] = 0;
  const offsets = new Uint16Array(16);
  for (let i = 1; i < 15; i++) offsets[i + 1] = offsets[i] + count[i];
  const symbols = new Uint16Array(lengths.length);
  lengths.forEach((n, sym) => {
    if (n) symbols[offsets[n]++] = sym;
  });
  return { count, symbols };
}

let fixedTables = null;

function fixed() {
  if (!fixedTables) {
    const lit = new Uint8Array(288).fill(8, 0, 144).fill(9, 144, 256).fill(7, 256, 280).fill(8, 280, 288);
    fixedTables = [table(lit), table(new Uint8Array(30).fill(5))];
  }
  return fixedTables;
}

export function inflateJs(src, expected = src.length * 4) {
  let out = new Uint8Array(expected);
  let pos = 0;
  let at = 0;
  let bits = 0;
  let have = 0;

  const need = (n) => {
    while (have < n) {
      bits |= (src[at++] ?? 0) << have;
      have += 8;
    }
    const v = bits & ((1 << n) - 1);
    bits >>>= n;
    have -= n;
    return v;
  };
  const decode = (t) => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len < 16; len++) {
      code |= need(1);
      const n = t.count[len];
      if (code - n < first) return t.symbols[index + (code - first)];
      index += n;
      first = (first + n) << 1;
      code <<= 1;
    }
    throw new Error('bad deflate data');
  };
  const room = (n) => {
    if (pos + n <= out.length) return;
    const bigger = new Uint8Array(Math.max(out.length * 2, pos + n));
    bigger.set(out);
    out = bigger;
  };

  for (let last = 0; !last; ) {
    last = need(1);
    const type = need(2);
    if (type === 0) {
      bits = 0;
      have = 0;
      const len = src[at] | (src[at + 1] << 8);
      at += 4;
      room(len);
      out.set(src.subarray(at, at + len), pos);
      pos += len;
      at += len;
      continue;
    }
    if (type === 3) throw new Error('bad deflate data');
    let lit;
    let dist;
    if (type === 1) [lit, dist] = fixed();
    else {
      const nlit = need(5) + 257;
      const ndist = need(5) + 1;
      const ncode = need(4) + 4;
      const lengths = new Uint8Array(19);
      for (let i = 0; i < ncode; i++) lengths[CODE_ORDER[i]] = need(3);
      const header = table(lengths);
      const all = new Uint8Array(nlit + ndist);
      for (let i = 0; i < all.length; ) {
        const sym = decode(header);
        if (sym < 16) all[i++] = sym;
        else {
          const prev = sym === 16 ? all[i - 1] : 0;
          const rep = sym === 16 ? 3 + need(2) : sym === 17 ? 3 + need(3) : 11 + need(7);
          all.fill(prev, i, i + rep);
          i += rep;
        }
      }
      lit = table(all.subarray(0, nlit));
      dist = table(all.subarray(nlit));
    }
    for (;;) {
      const sym = decode(lit);
      if (sym < 256) {
        room(1);
        out[pos++] = sym;
      } else if (sym === 256) break;
      else {
        const s = sym - 257;
        const len = LENGTH_BASE[s] + need(LENGTH_EXTRA[s]);
        const d = decode(dist);
        const back = DIST_BASE[d] + need(DIST_EXTRA[d]);
        room(len);
        for (let i = 0; i < len; i++, pos++) out[pos] = out[pos - back];
      }
    }
  }
  return out.subarray(0, pos);
}

async function readAll(stream) {
  const parts = [];
  let total = 0;
  const reader = stream.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parts.push(value);
    total += value.length;
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function through(transform, bytes) {
  const source = new Blob([bytes]).stream().pipeThrough(transform);
  return readAll(source);
}

export async function inflate(bytes, expected) {
  if (typeof DecompressionStream === 'function') {
    try {
      return await through(new DecompressionStream('deflate-raw'), bytes);
    } catch {
      // fall through to the decoder in this file
    }
  }
  return inflateJs(bytes, expected);
}

/** The deflated bytes, or null when this browser cannot compress; callers then keep the data as it is. */
export async function deflate(bytes) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    return await through(new CompressionStream('deflate-raw'), bytes);
  } catch {
    return null;
  }
}
