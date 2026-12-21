// The camo as a finish, drawn per pixel on the held gun: the pattern in the gun's own metres so it never stretches, a roughness of its own, a fine grain in the normal, and the paint worn back to steel along every hard edge.
import { BufferAttribute, Color, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { camoById, type PatternKind } from '../camo.ts';

const KINDS: PatternKind[] = ['flat', 'blotch', 'stripe', 'check', 'cells', 'bands', 'dots'];
// An edge shared with no face in the same plane is a crease; a diagonal across a flat face is not, and is pushed this far away.
const FLAT = 0.999;
const FAR = 10;

export interface CamoUniforms {
  uCamoOn: { value: number };
  uCamoKind: { value: number };
  uCamoCount: { value: number };
  uCamoPalette: { value: Color[] };
  uCamoRough: { value: number[] };
}

const edgeCache = new WeakMap<BufferGeometry, BufferAttribute>();

const keyOf = (a: number[], b: number[]): string => {
  const k = (p: number[]): string => p.map((v) => Math.round(v * 1e5)).join(',');
  const ka = k(a);
  const kb = k(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
};

// For each corner of each face, its distance in metres to the face's crease edges, laid out so the interpolated value is the distance from any point.
export function edgeDistances(geo: BufferGeometry): BufferAttribute {
  const had = edgeCache.get(geo);
  if (had) return had;
  const pos = geo.getAttribute('position');
  const tris = pos.count / 3;
  const corner = (t: number, k: number): number[] => [pos.getX(t * 3 + k), pos.getY(t * 3 + k), pos.getZ(t * 3 + k)];
  const normals: number[][] = [];
  const edges = new Map<string, number[]>();
  for (let t = 0; t < tris; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => corner(t, k));
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    normals.push([n[0] / len, n[1] / len, n[2] / len, len]);
    for (let i = 0; i < 3; i++) {
      const key = keyOf(corner(t, (i + 1) % 3), corner(t, (i + 2) % 3));
      edges.set(key, [...(edges.get(key) ?? []), t]);
    }
  }
  const out = new Float32Array(pos.count * 3);
  for (let t = 0; t < tris; t++) {
    const n = normals[t];
    for (let i = 0; i < 3; i++) {
      const p = corner(t, (i + 1) % 3);
      const q = corner(t, (i + 2) % 3);
      const base = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) || 1e-6;
      const height = n[3] / base;
      const flat = (edges.get(keyOf(p, q)) ?? []).some((o) => o !== t && normals[o][0] * n[0] + normals[o][1] * n[1] + normals[o][2] * n[2] > FLAT);
      for (let k = 0; k < 3; k++) out[(t * 3 + k) * 3 + i] = (k === i ? height : 0) + (flat ? FAR : 0);
    }
  }
  const attr = new BufferAttribute(out, 3);
  edgeCache.set(geo, attr);
  return attr;
}

export function camoUniforms(): CamoUniforms {
  return { uCamoOn: { value: 0 }, uCamoKind: { value: 0 }, uCamoCount: { value: 1 }, uCamoPalette: { value: [0, 1, 2, 3].map(() => new Color()) }, uCamoRough: { value: [0.6, 0.6, 0.6, 0.6] } };
}

// What the uniforms say for a camo; `detail` off leaves the per-face colours alone, which is what a low quality setting draws.
export function setCamoLook(u: CamoUniforms, id: number, detail: boolean): void {
  const def = camoById(id);
  u.uCamoOn.value = def && detail ? 1 : 0;
  if (!def) return;
  u.uCamoKind.value = KINDS.indexOf(def.kind);
  u.uCamoCount.value = def.colors.length;
  for (let i = 0; i < 4; i++) {
    const c = new Color(def.colors[Math.min(i, def.colors.length - 1)]);
    u.uCamoPalette.value[i].copy(c);
    const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    u.uCamoRough.value[i] = Math.min(0.85, Math.max(0.38, 0.72 - lum * 0.5 + (i % 2) * 0.08));
  }
}

const GLSL = /* glsl */ `
uniform float uCamoOn;
uniform float uCamoKind;
uniform float uCamoCount;
uniform vec3 uCamoPalette[4];
uniform float uCamoRough[4];
varying vec3 vCamoPos;
varying vec3 vCamoNrm;
varying vec3 vCamoEdge;
varying float vCamoKeep;
float camoHash(vec3 p) { return fract(sin(p.x * 127.1 + p.y * 311.7 + p.z * 74.7) * 43758.5453); }
float camoNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(camoHash(i), camoHash(i + vec3(1, 0, 0)), f.x), mix(camoHash(i + vec3(0, 1, 0)), camoHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(camoHash(i + vec3(0, 0, 1)), camoHash(i + vec3(1, 0, 1)), f.x), mix(camoHash(i + vec3(0, 1, 1)), camoHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float camoWrap(float v, float n) { return mod(floor(v), n); }
float camoIndex(vec3 p) {
  float n = uCamoCount;
  int k = int(uCamoKind + 0.5);
  if (k == 1) { float v = camoNoise(p * 16.0); return v < 0.42 ? 0.0 : min(n - 1.0, v < 0.62 ? 1.0 : 2.0); }
  if (k == 2) return camoWrap(p.z * 26.0 + p.x * 8.0 + p.y * 14.0 + (camoNoise(p * 9.0) - 0.5) * 3.0, n);
  if (k == 3) return camoWrap(floor(p.x * 45.0) + floor(p.y * 45.0) + floor(p.z * 45.0), n);
  if (k == 4) return min(n - 1.0, floor(camoHash(floor(p * 34.0 + camoNoise(p * 20.0) * 0.8)) * n));
  if (k == 5) return camoWrap(p.z * 10.0 + p.y * 3.0, n);
  if (k == 6) {
    vec3 a = abs(vCamoNrm);
    vec2 uv = a.x >= a.y && a.x >= a.z ? p.zy : a.y >= a.z ? p.zx : p.xy;
    return length(fract(uv * 30.0) - 0.5) < 0.28 ? 1.0 : 0.0;
  }
  return 0.0;
}
vec3 camoColour(float i) { return i < 0.5 ? uCamoPalette[0] : i < 1.5 ? uCamoPalette[1] : i < 2.5 ? uCamoPalette[2] : uCamoPalette[3]; }
float camoRough(float i) { return i < 0.5 ? uCamoRough[0] : i < 1.5 ? uCamoRough[1] : i < 2.5 ? uCamoRough[2] : uCamoRough[3]; }
float camoWear() {
  float d = min(vCamoEdge.x, min(vCamoEdge.y, vCamoEdge.z));
  float reach = 0.0006 + camoNoise(vCamoPos * 70.0) * 0.0016;
  float w = fwidth(d) + 1e-5;
  return 0.8 * (1.0 - smoothstep(reach - w, reach + w, d)) * step(0.35, camoNoise(vCamoPos * 24.0 + 7.0));
}
`;

// Adds the per-pixel camo to a gun material; the per-face colours stay as they are wherever the camo is off.
export function patchCamo(mat: MeshStandardMaterial, u: CamoUniforms): void {
  mat.onBeforeCompile = (shader): void => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 camoEdge;\nattribute float camoKeep;\nvarying vec3 vCamoPos;\nvarying vec3 vCamoNrm;\nvarying vec3 vCamoEdge;\nvarying float vCamoKeep;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCamoPos = position;\nvCamoNrm = objectNormal;\nvCamoEdge = camoEdge;\nvCamoKeep = camoKeep;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float camoI = 0.0;
float camoW = 0.0;
bool camoHere = uCamoOn > 0.5 && vCamoKeep > 0.0;
if (camoHere) {
  camoI = camoIndex(vCamoPos);
  camoW = camoWear();
  float grain = 0.95 + camoNoise(vCamoPos * 60.0) * 0.1;
  diffuseColor.rgb = mix(camoColour(camoI) * vCamoKeep * grain, vec3(0.3, 0.31, 0.33), camoW);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (camoHere) roughnessFactor = mix(camoRough(camoI) + (camoNoise(vCamoPos * 50.0) - 0.5) * 0.1, 0.32, camoW);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (camoHere) metalnessFactor = mix(0.04, 0.75, camoW);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (camoHere) {
  float h = camoNoise(vCamoPos * 45.0) * 0.004 + camoW * 0.0015;
  vec3 dpx = dFdx(-vViewPosition);
  vec3 dpy = dFdy(-vViewPosition);
  vec3 r1 = cross(dpy, normal);
  vec3 r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  normal = normalize(abs(det) * normal - grad);
}`);
  };
  mat.customProgramCacheKey = (): string => 'gun-camo';
  mat.needsUpdate = true;
}

// The attributes the per-pixel camo reads, for one gun part; `keep` is the part's brightness under the camo, 0 where it keeps its own colour.
export function camoAttributes(geo: BufferGeometry, plain: BufferGeometry, keep: Float32Array): void {
  geo.setAttribute('camoEdge', edgeDistances(plain));
  geo.setAttribute('camoKeep', new BufferAttribute(keep, 1));
}
