// The sight picture of each optic class, drawn as vector shapes so it is sharp at any size. The aim point is always (0, 0), the middle of the screen.
import type { Optic, WeaponSpec } from '../weapons/spec.ts';

export interface Mark { kind: 'dot' | 'ring' | 'line' | 'chevron'; x: number; y: number; r?: number; x2?: number; y2?: number; width: number; glow?: boolean }

// A reflex dot, a holographic ring with its dot, and two magnified reticles; units are screen pixels for the reflex sights and lens radii (1 = the lens edge) for the scopes.
export function reticleMarks(optic: Optic): Mark[] {
  switch (optic) {
    case 'dot': return [{ kind: 'dot', x: 0, y: 0, r: 2.2, width: 0, glow: true }];
    case 'holo': {
      const ticks = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]): Mark => ({ kind: 'line', x: dx * 24, y: dy * 24, x2: dx * 29, y2: dy * 29, width: 1.5, glow: true }));
      return [{ kind: 'ring', x: 0, y: 0, r: 21, width: 1.5, glow: true }, ...ticks, { kind: 'dot', x: 0, y: 0, r: 1.5, width: 0, glow: true }];
    }
    case 'scope': {
      const stadia = [-1, 1].map((s): Mark => ({ kind: 'line', x: s * 0.06, y: 0, x2: s * 1, y2: 0, width: 1.2 }));
      const drops = [0.12, 0.2, 0.28].map((y, k): Mark => ({ kind: 'line', x: -0.03 + k * 0.006, y, x2: 0.03 - k * 0.006, y2: y, width: 1 }));
      return [...stadia, { kind: 'line', x: 0, y: 0.06, x2: 0, y2: 1, width: 1.2 }, ...drops, { kind: 'chevron', x: 0, y: 0, r: 0.035, width: 1.6, glow: true }];
    }
    case 'sniper': {
      const posts = [[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([dx, dy]): Mark[] => [
        { kind: 'line', x: dx * 0.45, y: dy * 0.45, x2: dx, y2: dy, width: 4 },
        { kind: 'line', x: 0, y: 0, x2: dx * 0.45, y2: dy * 0.45, width: 1 },
      ]);
      const dots = [0.09, 0.18, 0.27, 0.36].flatMap((d): Mark[] => [[d, 0], [-d, 0], [0, d], [0, -d]].map(([x, y]) => ({ kind: 'dot', x, y, r: 0.006, width: 0 })));
      return [...posts, ...dots];
    }
    default: return [];
  }
}

const n = (v: number): string => (Math.round(v * 1000) / 1000).toString();

function markSvg(m: Mark, ink: string, scale: number, filter: string): string {
  const glow = m.glow ? ` filter="url(#${filter})"` : '';
  const stroke = `stroke="${ink}" stroke-width="${m.width}" vector-effect="non-scaling-stroke" stroke-linecap="butt"`;
  switch (m.kind) {
    case 'dot': return `<circle cx="${n(m.x * scale)}" cy="${n(m.y * scale)}" r="${n(m.r! * scale)}" fill="${ink}"${glow}/>`;
    case 'ring': return `<circle cx="${n(m.x * scale)}" cy="${n(m.y * scale)}" r="${n(m.r! * scale)}" fill="none" ${stroke}${glow}/>`;
    case 'line': return `<line x1="${n(m.x * scale)}" y1="${n(m.y * scale)}" x2="${n(m.x2! * scale)}" y2="${n(m.y2! * scale)}" ${stroke}${glow}/>`;
    case 'chevron': {
      const r = m.r! * scale;
      return `<polyline points="${n(-r)},${n(r * 1.1)} 0,0 ${n(r)},${n(r * 1.1)}" fill="none" ${stroke} stroke-linejoin="miter"${glow}/>`;
    }
  }
}

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

// A reflex or holographic sight: a small square of pixels centred on the screen, in the colour of the gun's emitter.
export function reflexSvg(optic: 'dot' | 'holo', color: number): string {
  const half = 32;
  const ink = hex(color);
  const body = reticleMarks(optic).map((m) => markSvg(m, ink, 1, 'reflex-glow')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${half * 2}" height="${half * 2}" viewBox="${-half} ${-half} ${half * 2} ${half * 2}"><defs><filter id="reflex-glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="1.1" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${body}</svg>`;
}

// A magnified sight: the lens with its tint, a vignette that darkens toward the rim, a faint coloured fringe at the edge, and the reticle. The black around the lens is drawn by the page.
export function lensSvg(optic: 'scope' | 'sniper'): string {
  const R = 100;
  const ink = optic === 'sniper' ? '#0b0d10' : '#121418';
  const glow = optic === 'scope' ? '#d8452a' : ink;
  const body = reticleMarks(optic).map((m) => markSvg(m, m.glow ? glow : ink, R, 'lens-glow')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-R} ${-R} ${R * 2} ${R * 2}" preserveAspectRatio="xMidYMid meet">`
    + '<defs>'
    + '<radialGradient id="lens-vignette" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse"><stop offset="0.62" stop-color="#000" stop-opacity="0"/><stop offset="0.9" stop-color="#000" stop-opacity="0.28"/><stop offset="0.985" stop-color="#000" stop-opacity="0.85"/><stop offset="1" stop-color="#000" stop-opacity="1"/></radialGradient>'
    + '<radialGradient id="lens-tint" cx="-30" cy="-40" r="140" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#cfe3ff" stop-opacity="0.07"/><stop offset="1" stop-color="#0a2a3a" stop-opacity="0.1"/></radialGradient>'
    + '<filter id="lens-glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="0.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
    + '</defs>'
    + `<circle r="${R}" fill="url(#lens-tint)"/>`
    + `<g>${body}</g>`
    + `<circle r="${R}" fill="url(#lens-vignette)"/>`
    + `<circle r="${R - 1.2}" fill="none" stroke="#ff5a3a" stroke-opacity="0.16" stroke-width="1.4" transform="translate(0.5 0.3)"/>`
    + `<circle r="${R - 1.2}" fill="none" stroke="#3a8cff" stroke-opacity="0.16" stroke-width="1.4" transform="translate(-0.5 -0.3)"/>`
    + '</svg>';
}

// The emitter colour of a reflex or holographic sight, so the mark on screen matches the one on the gun.
export function opticColor(spec: WeaponSpec): number {
  const p = spec.view.look.parts.find((q) => q.part === 'sight');
  return p && (p.kind === 'dot' || p.kind === 'ring') ? p.color : 0xff2a1a;
}

// How strongly a reflex mark shows with the gun's sight this many metres off the middle of the screen: only once the glass is there to carry it.
export const reflexAlpha = (sightOff: number): number => Math.min(1, Math.max(0, (0.012 - sightOff) / 0.007));
