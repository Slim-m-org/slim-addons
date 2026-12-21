import type { BufferGeometry } from 'three';
import { GeoBuilder } from './../geo.ts';

// Everything built, sorted by how it takes light: dull, metal, or giving off light itself.
export interface MapMeshes { dull: BufferGeometry; metal: BufferGeometry; glow: BufferGeometry }

// The three builders a map draws into, one per kind of surface.
export interface Parts { dull: GeoBuilder; metal: GeoBuilder; glow: GeoBuilder }

export type Rnd = () => number;

export const newParts = (): Parts => ({ dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() });

export const meshesOf = (p: Parts): MapMeshes => ({ dull: p.dull.build(), metal: p.metal.build(), glow: p.glow.build() });
