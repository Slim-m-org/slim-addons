// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Puts the 320 by 200 picture on a canvas at 4:3 with crisp pixels at any size.
// Doom's pixels are tall (the picture is made for a 4:3 screen), so the box is 4:3, not 8:5.
// The picture is first enlarged by whole numbers with no smoothing, then fitted with a little smoothing: no shimmer.

export const SRC_W = 320;
export const SRC_H = 200;
const ASPECT = 4 / 3;
const MAX_PRESCALE = 6;

/** The largest 4:3 box inside `w` by `h`, in whole pixels. */
export function fitBox(w, h, aspect = ASPECT) {
  const width = Math.max(1, Math.min(w, Math.floor(h * aspect)));
  return { width, height: Math.max(1, Math.round(width / aspect)) };
}

/** Whole-number factors that bring the 320 by 200 picture to at least the size of the box, within a limit. */
export function prescale(boxW, boxH) {
  return { x: Math.min(MAX_PRESCALE, Math.max(1, Math.ceil(boxW / SRC_W))), y: Math.min(MAX_PRESCALE, Math.max(1, Math.ceil(boxH / SRC_H))) };
}

export function createVideo(canvas, doc = document) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const source = doc.createElement('canvas');
  source.width = SRC_W;
  source.height = SRC_H;
  const sctx = source.getContext('2d', { alpha: false });
  const big = doc.createElement('canvas');
  const bctx = big.getContext('2d', { alpha: false });
  let image = null;
  let imageBuffer = null;
  let fresh = false;

  const api = {
    /** `memory` is the engine's heap and `ptr` where its screen is; the pixels are RGBA already. */
    update(memory, ptr) {
      if (!image || imageBuffer !== memory.buffer) {
        imageBuffer = memory.buffer;
        image = new ImageData(new Uint8ClampedArray(memory.buffer, ptr, SRC_W * SRC_H * 4), SRC_W, SRC_H);
      }
      sctx.putImageData(image, 0, 0);
      fresh = true;
    },
    /** Draws the latest picture; cheap to call every frame, and it only works when there is something new or the box changed. */
    present(force = false) {
      if (!fresh && !force) return;
      fresh = false;
      const { x, y } = prescale(canvas.width, canvas.height);
      if (big.width !== SRC_W * x || big.height !== SRC_H * y) {
        big.width = SRC_W * x;
        big.height = SRC_H * y;
      }
      bctx.imageSmoothingEnabled = false;
      bctx.drawImage(source, 0, 0, big.width, big.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(big, 0, 0, canvas.width, canvas.height);
    },
    /** Sizes the canvas to the box, in device pixels, and styles it in CSS pixels. */
    resize(cssW, cssH, dpr = 1) {
      const box = fitBox(cssW, cssH);
      canvas.style.width = `${box.width}px`;
      canvas.style.height = `${box.height}px`;
      canvas.width = Math.max(1, Math.round(box.width * dpr));
      canvas.height = Math.max(1, Math.round(box.height * dpr));
      api.present(true);
      return box;
    },
  };
  return api;
}
