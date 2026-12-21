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

// Corners closer than a fortieth of a millimetre are one point; the three rounded coordinates share one exact number.
const PER_METRE = 40000;
const SPAN = 131072;

// The number of the point each corner stands on, the same for every face that meets there.
function pointIds(pos: ArrayLike<number>, count: number): Uint32Array {
  const ids = new Uint32Array(count);
  const seen = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]].map((v) => Math.round(v * PER_METRE) + SPAN / 2);
    const key = (x * SPAN + y) * SPAN + z;
    let id = seen.get(key);
    if (id === undefined) seen.set(key, (id = seen.size));
    ids[i] = id;
  }
  return ids;
}

// For each corner of each face, its distance in metres to the face's crease edges, laid out so the interpolated value is the distance from any point.
export function edgeDistances(geo: BufferGeometry): BufferAttribute {
  const had = edgeCache.get(geo);
  if (had) return had;
  const { array: pos, count } = geo.getAttribute('position') as BufferAttribute;
  const ids = pointIds(pos, count);
  const tris = count / 3;
  const normals = new Float64Array(count);
  const areas = new Float64Array(tris);
  // Faces along one edge are a chain: the last one seen by the edge, then each one's predecessor.
  const last = new Map<number, number>();
  const before = new Int32Array(count).fill(-1);
  const edgeOf = (t: number, i: number): number => {
    const p = ids[t * 3 + ((i + 1) % 3)];
    const q = ids[t * 3 + ((i + 2) % 3)];
    return p < q ? p * count + q : q * count + p;
  };
  for (let t = 0; t < tris; t++) {
    const o = t * 9;
    const [ux, uy, uz] = [pos[o + 3] - pos[o], pos[o + 4] - pos[o + 1], pos[o + 5] - pos[o + 2]];
    const [vx, vy, vz] = [pos[o + 6] - pos[o], pos[o + 7] - pos[o + 1], pos[o + 8] - pos[o + 2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    areas[t] = Math.hypot(n[0], n[1], n[2]) || 1;
    for (let i = 0; i < 3; i++) {
      normals[t * 3 + i] = n[i] / areas[t];
      const key = edgeOf(t, i);
      before[t * 3 + i] = last.get(key) ?? -1;
      last.set(key, t * 3 + i);
    }
  }
  const inPlane = (t: number, o: number): boolean => o !== t && normals[o * 3] * normals[t * 3] + normals[o * 3 + 1] * normals[t * 3 + 1] + normals[o * 3 + 2] * normals[t * 3 + 2] > FLAT;
  const out = new Float32Array(count * 3);
  for (let t = 0; t < tris; t++) {
    for (let i = 0; i < 3; i++) {
      const p = (t * 3 + ((i + 1) % 3)) * 3;
      const q = (t * 3 + ((i + 2) % 3)) * 3;
      const height = areas[t] / (Math.hypot(pos[p] - pos[q], pos[p + 1] - pos[q + 1], pos[p + 2] - pos[q + 2]) || 1e-6);
      let flat = false;
      for (let side = last.get(edgeOf(t, i))!; side >= 0 && !flat; side = before[side]) flat = inPlane(t, Math.floor(side / 3));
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

// How much of the finish is drawn: the per-face colours alone, the pattern and worn edges per pixel, or also the grain in paint, roughness and normal.
export const CAMO_FACES = 0;
export const CAMO_PIXELS = 1;
export const CAMO_GRAIN = 2;
export type CamoDetail = typeof CAMO_FACES | typeof CAMO_PIXELS | typeof CAMO_GRAIN;

// What the uniforms say for a camo; at no detail the per-face colours are left alone.
export function setCamoLook(u: CamoUniforms, id: number, detail: CamoDetail): void {
  const def = camoById(id);
  u.uCamoOn.value = def ? detail : CAMO_FACES;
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

// Noise cells per metre in the paint's grain, how steep that grain leans the normal, and how bare the most worn edge gets.
const GRAIN = '90.0';
const LEAN = '0.045';
const BARE = '0.6';

const GLSL = /* glsl */ `
uniform float uCamoOn;
uniform float uCamoKind;
uniform float uCamoCount;
uniform vec3 uCamoPalette[4];
uniform float uCamoRough[4];
uniform mat3 normalMatrix;
varying vec3 vCamoPos;
varying vec3 vCamoNrm;
varying vec3 vCamoEdge;
varying float vCamoKeep;
float camoHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
// Smooth noise and how it slopes: the slope in xyz, the value in w.
vec4 camoSlope(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  vec3 u = f * f * (3.0 - 2.0 * f);
  vec3 du = 6.0 * f * (1.0 - f);
  float a = camoHash(i);
  float b = camoHash(i + vec3(1, 0, 0));
  float c = camoHash(i + vec3(0, 1, 0));
  float d = camoHash(i + vec3(1, 1, 0));
  float e = camoHash(i + vec3(0, 0, 1));
  float g = camoHash(i + vec3(1, 0, 1));
  float h = camoHash(i + vec3(0, 1, 1));
  float j = camoHash(i + vec3(1, 1, 1));
  vec4 x = mix(vec4(a, c, e, h), vec4(b, d, g, j), u.x);
  vec2 y = mix(x.xz, x.yw, u.y);
  vec4 dx = vec4(b - a, d - c, g - e, j - h);
  vec2 dxy = mix(dx.xz, dx.yw, u.y);
  vec3 s = vec3(mix(dxy.x, dxy.y, u.z), mix(x.y - x.x, x.w - x.z, u.z), y.y - y.x);
  return vec4(s * du, mix(y.x, y.y, u.z));
}
float camoNoise(vec3 p) { return camoSlope(p).w; }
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
// The paint rubbed off towards an edge: a soft falloff of uneven width that never covers the whole length, rub from 0 to 1 saying where.
float camoWear(float d, float px, float rub) {
  float reach = 0.0008 + rub * 0.0026;
  return ${BARE} * smoothstep(0.3, 0.75, rub) * (1.0 - smoothstep(0.0, reach + px, d)) * min(1.0, reach / px);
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
vec4 camoG = vec4(0.0, 0.0, 0.0, 0.5);
float camoD = min(vCamoEdge.x, min(vCamoEdge.y, vCamoEdge.z));
float camoPx = fwidth(camoD) + 1e-5;
float camoNear = 1.0 - smoothstep(0.3, 1.0, length(fwidth(vCamoPos)) * ${GRAIN});
bool camoHere = uCamoOn > 0.5 && vCamoKeep > 0.0;
if (camoHere) {
  camoI = camoIndex(vCamoPos);
  float rub = 0.5 + 0.25 * (sin(vCamoPos.z * 170.0 + vCamoPos.x * 90.0) + sin(vCamoPos.z * 67.0 - vCamoPos.y * 130.0));
  if (uCamoOn > 1.5) {
    camoG = camoSlope(vCamoPos * ${GRAIN});
    rub = clamp(rub * 0.7 + camoG.w * 0.5 - 0.1, 0.0, 1.0);
  }
  camoW = camoWear(camoD, camoPx, rub);
  vec3 paint = camoColour(camoI) * vCamoKeep * (1.0 + (camoG.w - 0.5) * 0.14 * camoNear);
  diffuseColor.rgb = mix(paint, vec3(0.3, 0.31, 0.33), camoW);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (camoHere) roughnessFactor = mix(camoRough(camoI) + (camoG.w - 0.5) * 0.14 * camoNear, 0.42, camoW);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (camoHere) metalnessFactor = mix(0.04, 0.55, camoW);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (camoHere && uCamoOn > 1.5) normal = normalize(normal - normalMatrix * (camoG.xyz * ${LEAN} * camoNear));`);
  };
  mat.customProgramCacheKey = (): string => 'gun-camo';
  mat.needsUpdate = true;
}
