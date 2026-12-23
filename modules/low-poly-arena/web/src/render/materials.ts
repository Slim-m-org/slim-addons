import { Color, MeshBasicMaterial, MultiplyBlending, MeshLambertMaterial, MeshStandardMaterial, type Material } from 'three';
import type { Finish } from './looks.ts';
import { dress } from './surface.ts';

export interface MapMaterialOptions {
  // Terrain maps have rougher ground, so the grain is gentler there.
  terrain: boolean;
  finish: Required<Finish>;
  // Triplanar detail in the shader; the lower quality levels leave it out.
  detail: boolean;
}

// The materials of a map's static meshes, one per role, so that every map is lit and finished the same way.
export class MapMaterials {
  readonly dull = new MeshLambertMaterial({ vertexColors: true });
  readonly metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.45 });
  readonly glow = new MeshBasicMaterial({ vertexColors: true, color: new Color(2.2, 2.2, 2.2) });
  // Multiplied into the floor, so overlapping bands only get darker and never fight.
  readonly contact = new MeshBasicMaterial({ vertexColors: true, blending: MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
  private detail = -1;

  constructor(private readonly opts: MapMaterialOptions) {
    this.setDetail(opts.detail);
  }

  get all(): Material[] {
    return [this.dull, this.metal, this.glow, this.contact];
  }

  // Programs are rebuilt only when the choice changes.
  setDetail(on: boolean): void {
    const level = on ? this.opts.finish.detail : 0;
    if (level === this.detail) return;
    const first = this.detail < 0;
    this.detail = level;
    const grain = this.opts.finish.grain;
    dress(this.dull, { grain: this.opts.terrain ? grain * 0.8 : grain, detail: level });
    dress(this.metal, { grain: grain * 0.7, detail: level });
    if (!first) for (const m of [this.dull, this.metal]) m.needsUpdate = true;
  }
}

// The foes' materials, one per role and shared by every foe in the room: `skin` for bodies and what is built on them (flat shaded, with a cool rim whose strength the map sets, so that they read against the dark), `glow` for embers and spires, `eye` that fog does not dim, and `hot` for the flash of a hit.
export class FoeMaterials {
  readonly skin = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  readonly glow = new MeshBasicMaterial({ vertexColors: true, color: new Color(2.4, 2.4, 2.4) });
  readonly eye = new MeshBasicMaterial({ vertexColors: true, color: new Color(2.2, 2.2, 2.2), fog: false });
  readonly hot = new MeshBasicMaterial({ vertexColors: true, color: new Color(2.6, 2.6, 2.6) });

  constructor(rim: number) {
    dress(this.skin, { grain: 0.15 });
    if (rim <= 0) return;
    const before = this.skin.onBeforeCompile.bind(this.skin);
    this.skin.onBeforeCompile = (shader, renderer): void => {
      before(shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(0.34, 0.4, 0.52) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2) * ${(0.55 * rim).toFixed(3)} + diffuseColor.rgb * ${(0.12 * rim).toFixed(3)} + vec3(0.02, 0.024, 0.034) * ${rim.toFixed(3)};`);
    };
    const dressed = this.skin.customProgramCacheKey.bind(this.skin);
    this.skin.customProgramCacheKey = (): string => `foe-skin-rim-${rim}|${dressed()}`;
  }

  get all(): Material[] {
    return [this.skin, this.glow, this.eye, this.hot];
  }
}
