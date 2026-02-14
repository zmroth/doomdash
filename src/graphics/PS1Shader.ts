import * as THREE from 'three';

/**
 * PS1-style vertex snapping for that jittery low-poly look.
 * Snaps vertices to a grid based on precision value.
 */
export function applyVertexSnapping(
  geometry: THREE.BufferGeometry,
  precision: number = 0.05
): void {
  const positions = geometry.attributes.position.array as Float32Array;
  
  for (let i = 0; i < positions.length; i++) {
    // Snap to grid based on precision
    positions[i] = Math.round(positions[i] / precision) * precision;
  }
  
  geometry.attributes.position.needsUpdate = true;
}

/**
 * Create a PS1-style material with affine texture approximation.
 * Uses nearest-neighbor filtering and flat shading for that retro look.
 */
export function createPS1Material(
  color: number,
  emissive: number = 0
): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    color,
    emissive: emissive > 0 ? color : 0x000000,
    emissiveIntensity: emissive,
    flatShading: true,
  });
}

/**
 * Screen shake effect parameters
 */
export interface ScreenShakeParams {
  intensity: number;
  duration: number;
  decay: number;
}

/**
 * PS1 fog configuration
 */
export interface PS1FogConfig {
  enabled: boolean;
  color: number;
  near: number;
  far: number;
  density: number;
}

// Default PS1 fog settings
export const DEFAULT_PS1_FOG: PS1FogConfig = {
  enabled: true,
  color: 0x0a0a1e,
  near: 60,
  far: 180,
  density: 0.015,
};

// PS1 dithering pattern (4x4 Bayer matrix)
export const DITHER_MATRIX = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
