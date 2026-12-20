// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Turns a savegame into a few small text pieces the relay's store can hold, and back.
// One store value is at most 2048 bytes of JSON, so a piece carries 1500 bytes, which is 2000 characters of base64.

import { deflate, inflate } from './inflate.js';

export const PIECE_BYTES = 1500;

/** The layout of what the engine's save code writes; the engine's own `slim_save_version` must say the same. */
export const ENGINE_SAVE_VERSION = 2;

/** Which game data a save belongs to: the build stamps the hash of the data the page carries. */
export const DATA_ID = typeof __DATA_ID__ === 'undefined' ? 'unbuilt' : __DATA_ID__;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return out;
}

export function fromBase64(text) {
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let at = 0;
  for (let i = 0; i < text.length; i += 4) {
    const n = (B64.indexOf(text[i]) << 18) | (B64.indexOf(text[i + 1]) << 12) | ((B64.indexOf(text[i + 2]) & 63) << 6) | (B64.indexOf(text[i + 3]) & 63);
    for (const shift of [16, 8, 0]) if (at < out.length) out[at++] = (n >> shift) & 255;
  }
  return out;
}

/** A cheap check that the pieces put back together are the ones written. */
export function checksum(bytes) {
  let a = 1;
  let b = 0;
  for (const v of bytes) {
    a = (a + v) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/** The records of the region stored column by column, which packs far better since the same field sits next to itself. */
export function shuffle(bytes, span) {
  if (!span || span.count < 2) return bytes;
  const out = bytes.slice();
  const { start, count, stride } = span;
  for (let r = 0; r < count; r++) for (let k = 0; k < stride; k++) out[start + k * count + r] = bytes[start + r * stride + k];
  return out;
}

export function unshuffle(bytes, span) {
  if (!span || span.count < 2) return bytes;
  const out = bytes.slice();
  const { start, count, stride } = span;
  for (let r = 0; r < count; r++) for (let k = 0; k < stride; k++) out[start + r * stride + k] = bytes[start + k * count + r];
  return out;
}

const spanFits = (span, length) => Boolean(span) && span.start >= 0 && span.count > 1 && span.stride > 0 && span.start + span.count * span.stride <= length;

/** `{ meta, pieces }` for a savegame, or `{ tooBig }` (its deflated size) when it takes more than `maxPieces`. */
export async function packSave(bytes, label, maxPieces, span = null) {
  const useSpan = spanFits(span, bytes.length) ? span : null;
  const squeezed = await deflate(shuffle(bytes, useSpan));
  const body = squeezed ?? bytes;
  const pieces = [];
  for (let i = 0; i < body.length; i += PIECE_BYTES) pieces.push(toBase64(body.subarray(i, i + PIECE_BYTES)));
  if (pieces.length > maxPieces) return { tooBig: body.length };
  return { meta: { v: 2, label, span: useSpan, n: pieces.length, z: squeezed ? 1 : 0, size: bytes.length, sum: checksum(bytes) }, pieces };
}

/** The savegame bytes, or null when anything is missing or does not match what was written. */
export async function unpackSave(meta, pieces) {
  if (meta?.v !== 2 || pieces.length !== meta.n || pieces.some((p) => typeof p !== 'string')) return null;
  const parts = pieces.map(fromBase64);
  const body = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    body.set(p, at);
    at += p.length;
  }
  let bytes;
  try {
    bytes = meta.z ? await inflate(body, meta.size) : body;
    if (meta.span) bytes = spanFits(meta.span, bytes.length) ? unshuffle(bytes, meta.span) : null;
  } catch {
    return null;
  }
  if (!bytes) return null;
  return bytes.length === meta.size && checksum(bytes) === meta.sum ? bytes : null;
}

export const START_KEY = 'a';
export const META_KEY = 'm';
/** Each write names its pieces with a token of its own, so two writers never share a key. */
export const pieceKey = (token, i) => `m.${token}.${i}`;
export const isPieceKey = (key) => key.startsWith('m.');
export const tokenOf = (key) => key.split('.')[1];
