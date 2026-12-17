import { HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, type WebGLRenderer } from 'three';

// Draws the picture larger than the screen and averages it down on the graphics card, in linear light.
// The canvas itself stays screen sized, so showing the frame costs no more than at normal quality.
export class Supersampler {
  private target: WebGLRenderTarget | null = null;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material = new ShaderMaterial({
    uniforms: { picture: { value: null } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D picture; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(picture, at).rgb, 1.0); #include <colorspace_fragment>\n }'.replace('#include', '\n#include'),
    depthTest: false,
    depthWrite: false,
  });

  constructor() {
    const quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  // Zero turns it off and gives the memory back.
  resize(w: number, h: number): void {
    if (this.target?.width === w && this.target.height === h) return;
    this.target?.dispose();
    this.target = w > 0 && h > 0 ? new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: 2, minFilter: LinearFilter, magFilter: LinearFilter }) : null;
    this.material.uniforms.picture.value = this.target?.texture ?? null;
  }

  get size(): string | null {
    return this.target ? `${this.target.width}x${this.target.height}` : null;
  }

  begin(renderer: WebGLRenderer): void {
    if (this.target) renderer.setRenderTarget(this.target);
  }

  finish(renderer: WebGLRenderer): void {
    if (!this.target) return;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
}
