import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import type { SeededRandom } from '../utils/random.ts';

export interface ObstacleData {
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
  mesh: THREE.Mesh;
}

export function createObstacle(
  x: number,
  z: number,
  rng: SeededRandom,
  scene: THREE.Scene
): ObstacleData {
  const type = rng.int(0, 6);
  let mesh: THREE.Mesh;
  let width: number;
  let depth: number;

  switch (type) {
    case 0: {
      // Burnt-out car - visible dark brown/rust
      width = 2;
      depth = 4;
      const bodyGeo = new THREE.BoxGeometry(width, 1.2, depth);
      const bodyMat = createPS1Material(0x4a2a1a, 0.08);
      mesh = new THREE.Mesh(bodyGeo, bodyMat);
      mesh.position.set(x, 0.6, z);

      // Roof
      const roofGeo = new THREE.BoxGeometry(1.6, 0.8, 2);
      const roofMat = createPS1Material(0x3a2211, 0.05);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(0, 0.8, -0.3);
      mesh.add(roof);
      break;
    }
    case 1: {
      // Concrete barricade - light gray, clearly visible
      width = 3;
      depth = 1;
      const barGeo = new THREE.BoxGeometry(width, 1, depth);
      const barMat = createPS1Material(0x777777, 0.05);
      mesh = new THREE.Mesh(barGeo, barMat);
      mesh.position.set(x, 0.5, z);
      mesh.rotation.y = rng.range(0, Math.PI);
      break;
    }
    case 2: {
      // Debris pile
      width = 2;
      depth = 2;
      const debrisGeo = new THREE.ConeGeometry(1.5, 1, 5);
      const debrisMat = createPS1Material(0x554433, 0.05);
      mesh = new THREE.Mesh(debrisGeo, debrisMat);
      mesh.position.set(x, 0.5, z);
      break;
    }
    case 3: {
      // Overturned van - bigger obstacle
      width = 2.5;
      depth = 5;
      const vanGeo = new THREE.BoxGeometry(depth, width, 2);
      const vanMat = createPS1Material(0x3a4455, 0.06);
      mesh = new THREE.Mesh(vanGeo, vanMat);
      mesh.position.set(x, width / 2, z);
      mesh.rotation.z = Math.PI / 2 + rng.range(-0.2, 0.2); // tipped on side
      mesh.rotation.y = rng.range(0, Math.PI);
      break;
    }
    case 4: {
      // Dumpster - green metal box
      width = 2;
      depth = 3;
      const dumpGeo = new THREE.BoxGeometry(width, 1.5, depth);
      const dumpMat = createPS1Material(0x2a5533, 0.08);
      mesh = new THREE.Mesh(dumpGeo, dumpMat);
      mesh.position.set(x, 0.75, z);
      mesh.rotation.y = rng.range(0, Math.PI * 2);

      // Lid (slightly open)
      const lidGeo = new THREE.BoxGeometry(width * 0.9, 0.1, depth * 0.5);
      const lidMat = createPS1Material(0x224422, 0.04);
      const lid = new THREE.Mesh(lidGeo, lidMat);
      lid.position.set(0, 0.8, -depth * 0.15);
      lid.rotation.x = -0.3;
      mesh.add(lid);
      break;
    }
    case 5: {
      // Fallen street sign
      width = 0.5;
      depth = 3;
      // Pole
      const poleGeo = new THREE.CylinderGeometry(0.1, 0.1, 3, 4);
      const poleMat = createPS1Material(0x888888, 0.05);
      mesh = new THREE.Mesh(poleGeo, poleMat);
      mesh.position.set(x, 0.3, z);
      mesh.rotation.x = Math.PI / 2 - 0.2;
      mesh.rotation.y = rng.range(0, Math.PI * 2);

      // Sign (octagon-ish)
      const signGeo = new THREE.BoxGeometry(0.8, 0.8, 0.05);
      const signMat = createPS1Material(0xcc2222, 0.3);
      const sign = new THREE.Mesh(signGeo, signMat);
      sign.position.set(0, 1.4, 0);
      mesh.add(sign);
      break;
    }
    default: {
      // Shipping container - large colorful box
      width = 2.5;
      depth = 6;
      const colors = [0x8b2222, 0x22558b, 0x886633, 0x336633];
      const containerGeo = new THREE.BoxGeometry(width, 2.5, depth);
      const containerMat = createPS1Material(colors[rng.int(0, colors.length - 1)], 0.06);
      mesh = new THREE.Mesh(containerGeo, containerMat);
      mesh.position.set(x, 1.25, z);
      mesh.rotation.y = rng.range(0, Math.PI);

      // Corrugation detail lines
      const lineGeo = new THREE.BoxGeometry(0.05, 2.3, depth * 0.95);
      const lineMat = createPS1Material(0x111111, 0.01);
      for (let i = -2; i <= 2; i++) {
        const line = new THREE.Mesh(lineGeo, lineMat);
        line.position.set(i * 0.5, 0, 0);
        mesh.add(line);
      }
      break;
    }
  }

  scene.add(mesh);
  return { x, z, width, depth, rotation: mesh.rotation.y, mesh };
}
