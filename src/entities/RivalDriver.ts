import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import { RIVAL_SPEED, CELL_SIZE, GRID_SIZE, ROAD_WIDTH, WORLD_SIZE } from '../config.ts';

export class RivalDriver {
  mesh: THREE.Group;
  x: number;
  z: number;
  private targetX: number;
  private targetZ: number;
  private speed = RIVAL_SPEED;
  private rotation = 0;
  private active = false;
  private cooldown = 15; // seconds until first appearance
  private headlights: THREE.SpotLight[] = [];

  constructor(private scene: THREE.Scene) {
    this.mesh = new THREE.Group();

    // Car body (darker, meaner)
    const bodyGeo = new THREE.BoxGeometry(2.4, 1.2, 5);
    const bodyMat = createPS1Material(0x1a0a0a);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.6;
    this.mesh.add(body);

    // Cabin
    const cabinGeo = new THREE.BoxGeometry(2, 0.8, 2.5);
    const cabinMat = createPS1Material(0x110505);
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, 1.4, -0.2);
    this.mesh.add(cabin);

    // Red headlights
    const hlGeo = new THREE.BoxGeometry(0.3, 0.2, 0.1);
    const hlMat = createPS1Material(0xff2200, 2.0);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(hlGeo, hlMat);
      hl.position.set(side * 0.9, 0.7, 2.5);
      this.mesh.add(hl);

      const light = new THREE.SpotLight(0xff4400, 2, 30, Math.PI / 5, 0.5, 2);
      light.position.set(side * 0.9, 0.7, 2.5);
      light.target.position.set(side * 0.9, 0, 22.5);
      this.mesh.add(light);
      this.mesh.add(light.target);
      this.headlights.push(light);
    }

    this.mesh.visible = false;
    scene.add(this.mesh);

    // Start off-screen
    this.x = -100;
    this.z = -100;
    this.targetX = this.x;
    this.targetZ = this.z;
  }

  update(dt: number): void {
    if (!this.active) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this.spawn();
      }
      return;
    }

    // Move toward target
    const dx = this.targetX - this.x;
    const dz = this.targetZ - this.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist < 5) {
      // Pick new target - random road intersection
      this.pickNewTarget();
    }

    if (dist > 0.5) {
      const moveSpeed = this.speed * dt;
      this.x += (dx / dist) * moveSpeed;
      this.z += (dz / dist) * moveSpeed;
      this.rotation = Math.atan2(dx, dz);
    }

    this.mesh.position.set(this.x, 0, this.z);
    this.mesh.rotation.y = this.rotation;

    // Check if out of bounds, despawn and restart cooldown
    if (this.x < -20 || this.x > WORLD_SIZE + 20 || this.z < -20 || this.z > WORLD_SIZE + 20) {
      this.despawn();
    }
  }

  private spawn(): void {
    // Spawn at a random edge
    const edge = Math.floor(Math.random() * 4);
    const roadIdx = Math.floor(Math.random() * (GRID_SIZE + 1));
    const roadPos = roadIdx * CELL_SIZE;

    switch (edge) {
      case 0: this.x = 0; this.z = roadPos; break;
      case 1: this.x = WORLD_SIZE; this.z = roadPos; break;
      case 2: this.x = roadPos; this.z = 0; break;
      case 3: this.x = roadPos; this.z = WORLD_SIZE; break;
    }

    this.pickNewTarget();
    this.active = true;
    this.mesh.visible = true;
  }

  private despawn(): void {
    this.active = false;
    this.mesh.visible = false;
    this.cooldown = 20 + Math.random() * 15;
  }

  private pickNewTarget(): void {
    const col = Math.floor(Math.random() * (GRID_SIZE + 1));
    const row = Math.floor(Math.random() * (GRID_SIZE + 1));
    this.targetX = col * CELL_SIZE;
    this.targetZ = row * CELL_SIZE;
  }

  isActive(): boolean {
    return this.active;
  }

  /** Returns noise level (0-1) this rival is producing */
  getNoiseLevel(): number {
    return this.active ? 0.9 : 0;
  }
}
