import * as THREE from 'three';

/**
 * Create a material that works with Three.js lighting.
 * Uses Lambert (cheap) instead of Standard (expensive).
 * PS1 aesthetic comes from post-processing + flat shading.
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
