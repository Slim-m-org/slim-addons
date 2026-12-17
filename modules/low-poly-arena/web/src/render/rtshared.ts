import { Vector2, Vector3, Vector4, type Texture } from 'three';

export const MAX_CAPS = 12;

// Whether materials are being built to take part in ray traced light; flipping it needs every material rebuilt.
export const rtState = { on: false };

// Values the tracing passes and the materials that trace for themselves all read.
export const rtu = {
  uBvh: { value: null as Texture | null },
  uTris: { value: null as Texture | null },
  uHeight: { value: null as Texture | null },
  uTerr: { value: new Vector4(0, 1, 2, 0) },
  uTerrTop: { value: 0 },
  uSunCol: { value: new Vector3() },
  uAmbUp: { value: new Vector3() },
  uAmbDown: { value: new Vector3() },
  uZenith: { value: new Vector3() },
  uTerrCol: { value: new Vector3(0.1, 0.17, 0.05) },
  uCaps: { value: Array.from({ length: MAX_CAPS * 2 }, () => new Vector4()) },
  uCapN: { value: 0 },
  // What the tracing passes made, and the sizes the materials need to look it up.
  uRtA: { value: null as Texture | null },
  uRtB: { value: null as Texture | null },
  uRtSize: { value: new Vector2(1, 1) },
  uDrawn: { value: new Vector2(1, 1) },
};
