import { Color, ShaderChunk, Vector3, type Material, type WebGLProgramParametersWithUniforms } from 'three';
import { noiseTexture } from './noise.ts';
import { sunDir, type Look } from './looks.ts';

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
  // Moving ripples instead of a flat surface.
  water?: boolean;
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

const LIT = ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= cloudShade( vWorldP );',
);
const NO_SECOND_AMBIENT = ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');

if (LIT === ShaderChunk.lights_fragment_begin || NO_SECOND_AMBIENT === ShaderChunk.lights_fragment_maps) throw new Error('three.js changed its light shaders');

// Gives a stock material the game's air: haze that glows towards the sun, cloud shadows, grain, wind.
export function dress<T extends Material>(mat: T, opts: Dress = {}): T {
  const { grain = 0, sway = 0, through = 0, water = false } = opts;
  mat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, air);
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
    let f = FRAGMENT_PARS + shader.fragmentShader;
    f = f.replace('#include <lights_fragment_begin>', LIT + (through > 0 ? /* glsl */`
      {
        float behind = max( - dot( geometryNormal, directLight.direction ), 0.0 ) + 0.8 * pow( max( - dot( geometryViewDir, directLight.direction ), 0.0 ), 3.0 );
        reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseColor ) * behind * ${through.toFixed(3)} * vec3( 0.95, 0.9, 0.5 );
      }` : ''));
    f = f.replace('#include <lights_fragment_maps>', NO_SECOND_AMBIENT);
    f = f.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = throughAir( gl_FragColor.rgb, vWorldP );');
    if (grain > 0) {
      f = f.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        {
          vec2 g = vWorldP.xz + vWorldP.y * vec2( 0.73, 0.41 );
          float fine = texture2D( uNoise, g * 0.11 ).g;
          float broad = texture2D( uNoise, g * 0.013 ).r;
          diffuseColor.rgb *= 1.0 + ${grain.toFixed(3)} * ( ( fine - 0.5 ) * 1.3 + ( broad - 0.5 ) * 1.6 );
        }`);
    }
    if (water) {
      f = f.replace('#include <normal_fragment_maps>', /* glsl */`
        {
          vec2 w = vWorldP.xz;
          vec2 a = texture2D( uNoise, w * 0.09 + vec2( uTime * 0.035, uTime * 0.01 ) ).rg;
          vec2 b = texture2D( uNoise, w * 0.17 - vec2( uTime * 0.02, - uTime * 0.03 ) ).gr;
          vec3 wn = normalize( vec3( ( a.r + b.g - 1.0 ) * 0.55, 1.0, ( a.g + b.r - 1.0 ) * 0.55 ) );
          normal = normalize( ( viewMatrix * vec4( wn, 0.0 ) ).xyz );
        }`);
    }
    shader.fragmentShader = f;
  };
  const key = `${grain}|${sway}|${through}|${water}`;
  mat.customProgramCacheKey = () => key;
  return mat;
}
