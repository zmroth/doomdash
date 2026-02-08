import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';

export interface StreetlightData {
  light: THREE.PointLight | null;
  mesh: THREE.Group;
  flickerPhase: number;
  flickerSpeed: number;
  baseIntensity: number;
}

let lightCount = 0;
const MAX_REAL_LIGHTS = 12;

export function createStreetlight(
  x: number,
  z: number,
  scene: THREE.Scene,
  flickerPhase: number
): StreetlightData {
  const group = new THREE.Group();

  // Pole
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.15, 6, 4);
  const poleMat = createPS1Material(0x666666, 0.05);
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.set(0, 3, 0);
  group.add(pole);

  // Lamp head - bright emissive (always glows)
  const lampGeo = new THREE.BoxGeometry(0.6, 0.3, 0.6);
  const lampMat = createPS1Material(0xffdd88, 2.0);
  const lamp = new THREE.Mesh(lampGeo, lampMat);
  lamp.position.set(0, 6.2, 0);
  group.add(lamp);

  // Ground glow pool - a flat disk that simulates light on the ground
  // This gives the visual impression of light even without a real PointLight
  const glowGeo = new THREE.CircleGeometry(5, 8);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffdd88,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.03, 0);
  group.add(glow);

  // Only add real PointLight to some streetlights (GPU budget)
  let light: THREE.PointLight | null = null;
  if (lightCount < MAX_REAL_LIGHTS) {
    light = new THREE.PointLight(0xffdd88, 5, 35, 1.5);
    light.position.set(0, 6, 0);
    group.add(light);
    lightCount++;
  }

  group.position.set(x, 0, z);
  scene.add(group);

  return {
    light,
    mesh: group,
    flickerPhase,
    flickerSpeed: 2 + Math.random() * 3,
    baseIntensity: 5,
  };
}

export function resetStreetlightCount(): void {
  lightCount = 0;
}

export function updateStreetlights(lights: StreetlightData[], time: number): void {
  for (const sl of lights) {
    if (!sl.light) continue;

    const flicker = Math.sin(time * sl.flickerSpeed + sl.flickerPhase);
    const noise = Math.sin(time * 17.3 + sl.flickerPhase * 5) * 0.3;
    let intensity = sl.baseIntensity;

    if (flicker + noise > 1.2) {
      intensity *= 0.3;
    } else if (flicker + noise < -1.0) {
      intensity *= 1.3;
    }

    sl.light.intensity = intensity;
  }
}
