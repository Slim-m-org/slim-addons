// SPDX-License-Identifier: MIT
import { darken, lighten } from './color.ts';

export type ResourceKind = 'seed' | 'berry' | 'grub' | 'fish' | 'nectar';
export const RESOURCE_KINDS: readonly ResourceKind[] = ['seed', 'berry', 'grub', 'fish', 'nectar'];

type Painter = (c: CanvasRenderingContext2D) => void;

function ellipse(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fill();
}

const seed: Painter = (c) => {
  const base = '#d9a24a';
  for (const [x, y, r] of [[-0.18, 0.12, -0.5], [0.2, 0.18, 0.45], [0.0, -0.18, 0]] as const) {
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.fillStyle = base;
    c.beginPath();
    c.moveTo(0, -0.34);
    c.quadraticCurveTo(0.2, -0.05, 0, 0.3);
    c.quadraticCurveTo(-0.2, -0.05, 0, -0.34);
    c.fill();
    c.strokeStyle = darken(base, 0.35);
    c.lineWidth = 0.03;
    for (const k of [-0.07, 0.07]) {
      c.beginPath();
      c.moveTo(k * 0.5, -0.26);
      c.quadraticCurveTo(k * 1.6, 0, k * 0.4, 0.22);
      c.stroke();
    }
    c.restore();
  }
};

const berry: Painter = (c) => {
  c.strokeStyle = '#5a7a3a';
  c.lineWidth = 0.04;
  c.beginPath();
  c.moveTo(0, -0.1);
  c.lineTo(0, -0.38);
  c.stroke();
  ellipse(c, 0.14, -0.34, 0.16, 0.08, -0.4, '#6f9a48');
  for (const [x, y, r] of [[-0.2, 0.1, 0.22], [0.2, 0.12, 0.22], [0, -0.1, 0.22]] as const) {
    ellipse(c, x, y, r, r, 0, '#c8343e');
    ellipse(c, x + r * 0.3, y - r * 0.35, r * 0.28, r * 0.2, -0.6, lighten('#c8343e', 0.5));
    ellipse(c, x, y - r * 0.85, r * 0.2, r * 0.1, 0, darken('#c8343e', 0.45));
  }
};

const grub: Painter = (c) => {
  const seg = '#b5d46a';
  for (let i = 0; i < 5; i++) {
    const x = -0.3 + i * 0.15;
    const y = 0.1 - Math.sin(i * 0.8) * 0.12;
    ellipse(c, x, y, 0.15, 0.15, 0, i % 2 ? darken(seg, 0.08) : seg);
    c.fillStyle = darken(seg, 0.4);
    c.fillRect(x - 0.015, y + 0.12, 0.03, 0.07);
  }
  ellipse(c, 0.38, 0.0, 0.17, 0.16, 0, '#d6a84a');
  ellipse(c, 0.42, -0.03, 0.035, 0.035, 0, '#2a2218');
  c.strokeStyle = '#7a5a2a';
  c.lineWidth = 0.025;
  c.beginPath();
  c.moveTo(0.46, -0.13);
  c.quadraticCurveTo(0.5, -0.24, 0.56, -0.24);
  c.stroke();
};

const fish: Painter = (c) => {
  c.fillStyle = '#6f98b0';
  c.beginPath();
  c.moveTo(-0.42, 0);
  c.quadraticCurveTo(-0.1, -0.34, 0.3, -0.02);
  c.lineTo(0.5, -0.26);
  c.lineTo(0.46, 0.0);
  c.lineTo(0.5, 0.26);
  c.lineTo(0.3, 0.02);
  c.quadraticCurveTo(-0.1, 0.34, -0.42, 0);
  c.fill();
  c.fillStyle = '#e8eef2';
  c.beginPath();
  c.moveTo(-0.36, 0.04);
  c.quadraticCurveTo(-0.1, 0.3, 0.26, 0.04);
  c.quadraticCurveTo(-0.1, 0.12, -0.36, 0.04);
  c.fill();
  ellipse(c, -0.27, -0.05, 0.04, 0.04, 0, '#1d2a33');
  c.strokeStyle = darken('#6f98b0', 0.3);
  c.lineWidth = 0.025;
  c.beginPath();
  c.moveTo(-0.14, -0.2);
  c.quadraticCurveTo(-0.08, 0, -0.14, 0.2);
  c.stroke();
};

const nectar: Painter = (c) => {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ellipse(c, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.15, 0.1, a, '#e6869a');
  }
  ellipse(c, 0, 0, 0.1, 0.1, 0, '#f2c23a');
  ellipse(c, -0.03, -0.03, 0.035, 0.035, 0, lighten('#f2c23a', 0.6));
};

const PAINTERS: Record<ResourceKind, Painter> = { seed, berry, grub, fish, nectar };

/** Draws a resource icon centred on x, y inside a size by size box. */
export function drawResource(ctx: CanvasRenderingContext2D, kind: ResourceKind, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  PAINTERS[kind](ctx);
  ctx.restore();
}
