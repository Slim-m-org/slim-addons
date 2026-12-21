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
