import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import type { SeededRandom } from '../utils/random.ts';

export interface ParkedCarData {
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
  mesh: THREE.Group;
}

// Variety of car colors for the parked cars
const CAR_COLORS = [
  0x882222, // dark red
  0x228822, // dark green
  0x222288, // dark blue
  0x666666, // gray
  0x884422, // brown
  0x228888, // teal
  0x444444, // charcoal
  0x886644, // tan
  0x553355, // purple
  0x888844, // olive
];

export function createParkedCar(
  x: number,
  z: number,
  rotation: number,
  rng: SeededRandom,
  scene: THREE.Scene
): ParkedCarData {
  const group = new THREE.Group();

  const color = CAR_COLORS[rng.int(0, CAR_COLORS.length - 1)];
  const carType = rng.int(0, 3); // 4 car types

  let width: number;
  let depth: number;

  switch (carType) {
    case 0: {
      // Sedan
      width = 1.8;
      depth = 4.0;
      const bodyGeo = new THREE.BoxGeometry(width, 0.9, depth);
      const bodyMat = createPS1Material(color, 0.05);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.6;
      group.add(body);

      const cabinGeo = new THREE.BoxGeometry(width * 0.85, 0.65, depth * 0.45);
      const cabinMat = createPS1Material(0x111122, 0.02);
      const cabin = new THREE.Mesh(cabinGeo, cabinMat);
      cabin.position.set(0, 1.2, -depth * 0.05);
      group.add(cabin);
      break;
    }
    case 1: {
      // SUV / Van - taller, boxier
      width = 2.0;
      depth = 4.5;
      const bodyGeo = new THREE.BoxGeometry(width, 1.3, depth);
      const bodyMat = createPS1Material(color, 0.05);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.8;
      group.add(body);

      const cabinGeo = new THREE.BoxGeometry(width * 0.9, 0.8, depth * 0.7);
      const cabinMat = createPS1Material(0x111122, 0.02);
      const cabin = new THREE.Mesh(cabinGeo, cabinMat);
      cabin.position.set(0, 1.8, -depth * 0.05);
      group.add(cabin);
      break;
    }
    case 2: {
      // Compact / hatchback - smaller
      width = 1.6;
      depth = 3.2;
      const bodyGeo = new THREE.BoxGeometry(width, 0.8, depth);
      const bodyMat = createPS1Material(color, 0.05);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.55;
      group.add(body);

      const cabinGeo = new THREE.BoxGeometry(width * 0.85, 0.6, depth * 0.5);
      const cabinMat = createPS1Material(0x111122, 0.02);
      const cabin = new THREE.Mesh(cabinGeo, cabinMat);
      cabin.position.set(0, 1.1, -depth * 0.08);
      group.add(cabin);
      break;
    }
    default: {
      // Pickup truck
      width = 2.0;
      depth = 5.0;
      const bodyGeo = new THREE.BoxGeometry(width, 1.0, depth * 0.55);
      const bodyMat = createPS1Material(color, 0.05);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.set(0, 0.7, depth * 0.15);
      group.add(body);

      // Truck bed
      const bedGeo = new THREE.BoxGeometry(width * 0.95, 0.6, depth * 0.4);
      const bedMat = createPS1Material(color, 0.03);
      const bed = new THREE.Mesh(bedGeo, bedMat);
      bed.position.set(0, 0.5, -depth * 0.28);
      group.add(bed);

      const cabinGeo = new THREE.BoxGeometry(width * 0.88, 0.75, depth * 0.3);
      const cabinMat = createPS1Material(0x111122, 0.02);
      const cabin = new THREE.Mesh(cabinGeo, cabinMat);
      cabin.position.set(0, 1.5, depth * 0.2);
      group.add(cabin);
      break;
    }
  }

  // Wheels for all types
  const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 5);
  const wheelMat = createPS1Material(0x111111);
  const wheelOffsets = [
    [-width / 2 - 0.05, 0.3, depth * 0.3],
    [width / 2 + 0.05, 0.3, depth * 0.3],
    [-width / 2 - 0.05, 0.3, -depth * 0.3],
    [width / 2 + 0.05, 0.3, -depth * 0.3],
  ];
  for (const [wx, wy, wz] of wheelOffsets) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, wy, wz);
    group.add(wheel);
  }

  // Dim tail lights (not running but slightly reflective)
  const tlGeo = new THREE.BoxGeometry(0.2, 0.15, 0.06);
  const tlMat = createPS1Material(0x440000, 0.1);
  for (const side of [-1, 1]) {
    const tl = new THREE.Mesh(tlGeo, tlMat);
    tl.position.set(side * width * 0.35, 0.6, -depth / 2);
    group.add(tl);
  }

  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  scene.add(group);

  return { x, z, width, depth, rotation, mesh: group };
}
