import { Color, ShaderChunk, Vector3, type Material, type WebGLProgramParametersWithUniforms } from 'three';
import { noiseTexture } from './noise.ts';
import { sunDir, type Look } from './looks.ts';
import { RAY_GLSL } from './rtglsl.ts';
import { rtState, rtu } from './rtshared.ts';

// Values every lit surface and the sky read. One object, so setting it once moves the whole scene.
export const air = {
  uSunDir: { value: new Vector3(0, 1, 0) },
  uHorizon: { value: new Color() },
  uGlow: { value: new Color() },
  uHaze: { value: new Vector3() },
  uCover: { value: 0.5 },
  uTime: { value: 0 },
  uNoise: { value: null as unknown },
};

export function setAir(look: Look): void {
  air.uSunDir.value.set(...sunDir(look));
  air.uHorizon.value.setRGB(...look.horizon);
  air.uGlow.value.setRGB(...look.glow);
  air.uHaze.value.set(look.haze, look.hazeFall, look.hillsLevel);
  air.uCover.value = look.cover;
  air.uNoise.value = noiseTexture();
}

export interface Dress {
  // Fine variation across large flat faces; 0 for things that move.
  grain?: number;
  // Metres of sway at one metre above the plant's foot.
  sway?: number;
  // Sunlight that passes through, for leaves and grass.
  through?: number;
  // Triplanar variation across flat faces, a second and third octave of the noise; 0 for none.
  detail?: number;
  // Strength of a mirror ray traced on shiny surfaces when ray traced light is on; 0 for none.
  mirror?: number;
}

const VERTEX_PARS = /* glsl */`
varying vec3 vWorldP;
uniform float uTime;
`;

const FRAGMENT_PARS = /* glsl */`
varying vec3 vWorldP;
uniform vec3 uSunDir;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uHaze;
uniform float uCover;
uniform float uTime;
uniform sampler2D uNoise;
float cloudShade( vec3 p ) {
  vec2 at = ( p.xz + uSunDir.xz / max( uSunDir.y, 0.2 ) * ( 120.0 - p.y ) ) * 0.0021 + vec2( uTime * 0.0016, uTime * 0.0007 );
  float d = texture2D( uNoise, at ).r;
  return 1.0 - 0.62 * smoothstep( 1.02 - uCover, 1.2 - uCover, d );
}
vec3 throughAir( vec3 color, vec3 p ) {
  vec3 ray = p - cameraPosition;
  float far = length( ray );
  float k = uHaze.y;
  float rise = ray.y * k;
  float thin = exp( - max( cameraPosition.y - uHaze.z, 0.0 ) * k ) * ( abs( rise ) > 0.001 ? ( 1.0 - exp( - rise ) ) / rise : 1.0 );
  float amount = 1.0 - exp( - far * uHaze.x * thin );
  float mu = max( dot( ray / max( far, 0.001 ), uSunDir ), 0.0 );
  vec3 haze = mix( uHorizon, uGlow, 0.1 + 0.55 * pow( mu, 8.0 ) );
  return mix( color, haze * 0.82, clamp( amount, 0.0, 0.96 ) );
}
`;

// What the ray traced pass made, read at this fragment from the four nearest samples that lie on the same surface.
const RT_PARS = /* glsl */`
uniform sampler2D uRtA;
uniform sampler2D uRtB;
uniform vec2 uRtSize;
uniform vec2 uDrawn;
void rtLook( float z, out float vis, out float ao, out vec3 bounce ) {
  vec2 pp = gl_FragCoord.xy / uDrawn * uRtSize - 0.5;
  ivec2 b = ivec2( floor( pp ) );
  vec2 f = pp - floor( pp );
  vec4 a = vec4( 0.0 );
  vec2 v = vec2( 0.0 );
  float w = 0.0;
  float nearest = 1e9;
  ivec2 near = ivec2( 0 );
  for ( int i = 0; i < 4; i ++ ) {
    ivec2 o = ivec2( i & 1, i >> 1 );
    ivec2 c = clamp( b + o, ivec2( 0 ), ivec2( uRtSize ) - 1 );
    vec4 B = texelFetch( uRtB, c, 0 );
    float gap = abs( B.z - z );
    if ( gap < nearest ) { nearest = gap; near = c; }
    float wt = ( o.x == 1 ? f.x : 1.0 - f.x ) * ( o.y == 1 ? f.y : 1.0 - f.y ) * max( 0.0, 1.0 - gap / ( 0.05 * z + 0.08 ) );
    a += texelFetch( uRtA, c, 0 ) * wt;
    v += vec2( B.x, 0.0 ) * wt;
    w += wt;
  }
  if ( w < 0.02 ) {
    a = texelFetch( uRtA, near, 0 );
    v = vec2( texelFetch( uRtB, near, 0 ).x, 0.0 );
    w = 1.0;
  }
  bounce = a.rgb / w;
  ao = a.a / w;
  vis = v.x / w;
}
`;

const MIRROR_PARS = /* glsl */`
${RAY_GLSL}
`;

const LIT = ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= cloudShade( vWorldP ) * RT_VIS;',
);
const NO_SECOND_AMBIENT = ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');

if (LIT === ShaderChunk.lights_fragment_begin || NO_SECOND_AMBIENT === ShaderChunk.lights_fragment_maps) throw new Error('three.js changed its light shaders');

// Gives a stock material the game's air: haze that glows towards the sun, cloud shadows, grain, wind.
export function dress<T extends Material>(mat: T, opts: Dress = {}): T {
  const { grain = 0, sway = 0, through = 0, mirror = 0, detail = 0 } = opts;
  mat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, air);
    const traced = rtState.on;
    if (traced) Object.assign(shader.uniforms, rtu);
    const bend = sway > 0 ? /* glsl */`
      {
        #ifdef USE_INSTANCING
          vec3 foot = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
        #else
          vec3 foot = vec3( 0.0 );
        #endif
        float up = max( position.y, 0.0 );
        float gust = sin( uTime * 0.7 + foot.x * 0.05 + foot.z * 0.04 ) * 0.5 + 0.7;
        float beat = sin( uTime * 1.7 + foot.x * 0.7 + foot.z * 0.9 ) + 0.45 * sin( uTime * 3.9 + foot.z * 2.1 + position.x * 9.0 );
        transformed.x += beat * gust * up * up * ${sway.toFixed(4)} ;
        transformed.z += beat * gust * up * up * ${(sway * 0.6).toFixed(4)} ;
      }` : '';
    shader.vertexShader = VERTEX_PARS + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${bend}`)
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
        #ifdef USE_INSTANCING
          vWorldP = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
        #else
          vWorldP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        #endif`);
    const gather = traced ? 'float rtVis = 1.0; float rtAo = 1.0; vec3 rtBounce = vec3( 0.0 ); rtLook( vViewPosition.z, rtVis, rtAo, rtBounce );\n' : '';
    let f = (traced ? RT_PARS : '') + (traced && mirror > 0 ? MIRROR_PARS : '') + `#define RT_VIS ${traced ? 'rtVis' : '1.0'}\n` + FRAGMENT_PARS + shader.fragmentShader;
    f = f.replace('#include <lights_fragment_begin>', gather + LIT + (through > 0 ? /* glsl */`
      {
        float behind = max( - dot( geometryNormal, directLight.direction ), 0.0 ) + 0.8 * pow( max( - dot( geometryViewDir, directLight.direction ), 0.0 ), 3.0 );
        reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseColor ) * behind * ${through.toFixed(3)} * vec3( 0.95, 0.9, 0.5 );
      }` : ''));
    f = f.replace('#include <lights_fragment_maps>', NO_SECOND_AMBIENT);
    if (traced) {
      f = f.replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * rtAo + material.diffuseColor * rtBounce;
        ${mirror > 0 ? `{
          vec3 wn = inverseTransformDirection( normal, viewMatrix );
          vec3 wr = reflect( normalize( vWorldP - cameraPosition ), wn );
          float seen;
          vec3 mir = rtMirror( vWorldP + wn * 0.03, wr, 60.0, seen );
          float fres = 0.05 + 0.95 * pow( 1.0 - clamp( dot( wn, - normalize( vWorldP - cameraPosition ) ), 0.0, 1.0 ), 5.0 );
          reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, mir * material.specularColor, clamp( seen * ( 0.35 + fres ) * ${mirror.toFixed(3)}, 0.0, 1.0 ) );
        }` : ''}`);
    }
    f = f.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = throughAir( gl_FragColor.rgb, vWorldP );' + (traced && (globalThis as { __rtdebug?: number }).__rtdebug ? `\ngl_FragColor.rgb = ${['', 'vec3( rtVis )', 'vec3( rtAo )', 'rtBounce * 2.0'][(globalThis as { __rtdebug?: number }).__rtdebug!]};` : ''));
    if (grain > 0) {
      f = f.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        {
          vec2 g = vWorldP.xz + vWorldP.y * vec2( 0.73, 0.41 );
          float fine = texture2D( uNoise, g * 0.11 ).g;
          float broad = texture2D( uNoise, g * 0.013 ).r;
          diffuseColor.rgb *= 1.0 + ${grain.toFixed(3)} * ( ( fine - 0.5 ) * 1.3 + ( broad - 0.5 ) * 1.6 );
        }`);
    }
    if (detail > 0) {
      f = f.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        {
          vec3 facet = normalize( cross( dFdx( vWorldP ), dFdy( vWorldP ) ) );
          vec3 w = pow( abs( facet ), vec3( 6.0 ) );
          w /= w.x + w.y + w.z;
          vec3 p = vWorldP * 0.7;
          float a = texture2D( uNoise, p.zy ).g * w.x + texture2D( uNoise, p.xz ).g * w.y + texture2D( uNoise, p.xy ).g * w.z;
          vec3 q = vWorldP * 1.5;
          float c = texture2D( uNoise, q.zy ).g * w.x + texture2D( uNoise, q.xz ).g * w.y + texture2D( uNoise, q.xy ).g * w.z;
          diffuseColor.rgb *= 1.0 + ${detail.toFixed(3)} * ( ( a - 0.5 ) * 1.4 + ( c - 0.5 ) * 0.6 );
        }`);
    }
    shader.fragmentShader = f;
  };
  const key = `${grain}|${sway}|${through}|${mirror}|${detail}`;
  mat.customProgramCacheKey = () => `${key}|${rtState.on}`;
  return mat;
}
