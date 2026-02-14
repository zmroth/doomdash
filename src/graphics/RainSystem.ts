import * as THREE from 'three';
import { createPS1Material } from './PS1Shader.ts';

export class RainSystem {
  private rainGeo: THREE.BufferGeometry;
  private rainMesh: THREE.Points;
  private rainCount = 2000;
  private rainSpeed = 40;
  private positions: Float32Array;
  private velocities: Float32Array;

  constructor(private scene: THREE.Scene) {
    this.rainGeo = new THREE.BufferGeometry();
    this.positions = new Float32Array(this.rainCount * 3);
    this.velocities = new Float32Array(this.rainCount);

    // Initialize rain drops randomly
    for (let i = 0; i < this.rainCount; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * 200; // x
      this.positions[i * 3 + 1] = Math.random() * 60; // y
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * 200; // z
      this.velocities[i] = this.rainSpeed + Math.random() * 10;
    }

    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    const rainMat = new THREE.PointsMaterial({
      color: 0xaaaaaa,
      size: 0.4,
      transparent: true,
      opacity: 0.6,
    });

    this.rainMesh = new THREE.Points(this.rainGeo, rainMat);
    this.scene.add(this.rainMesh);
  }

  update(dt: number, playerX: number, playerZ: number): void {
    const positions = this.rainGeo.attributes.position.array as Float32Array;

    for (let i = 0; i < this.rainCount; i++) {
      // Fall down
      positions[i * 3 + 1] -= this.velocities[i] * dt;

      // Reset if below ground
      if (positions[i * 3 + 1] < 0) {
        positions[i * 3] = playerX + (Math.random() - 0.5) * 100;
        positions[i * 3 + 1] = 40 + Math.random() * 20;
        positions[i * 3 + 2] = playerZ + (Math.random() - 0.5) * 100;
      }
    }

    this.rainGeo.attributes.position.needsUpdate = true;
  }

  // Add wet street effect by modifying road materials
  makeRoadWet(roads: THREE.Mesh[]): void {
    roads.forEach(road => {
      const mat = road.material as THREE.MeshLambertMaterial;
      if (mat) {
        mat.emissive = new THREE.Color(0x111122);
        mat.emissiveIntensity = 0.1;
        mat.reflectivity = 0.8;
      }
    });
  }

  dispose(): void {
    this.scene.remove(this.rainMesh);
    this.rainGeo.dispose();
    (this.rainMesh.material as THREE.Material).dispose();
  }
}
