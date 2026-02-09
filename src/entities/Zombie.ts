import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import {
  ZOMBIE_WALK_SPEED,
  ZOMBIE_SPRINT_SPEED,
  ZOMBIE_SPRINT_DURATION,
  ZOMBIE_ALERT_DELAY,
  ZOMBIE_CHASE_RANGE,
  ZOMBIE_CALM_TIME,
  ZOMBIE_WAKE_THRESHOLD,
} from '../config.ts';
import { distance2D } from '../utils/math.ts';

export type ZombieState = 'DORMANT' | 'ALERT' | 'CHASING' | 'DYING';

export class Zombie {
  mesh: THREE.Group;
  state: ZombieState = 'DORMANT';
  x: number;
  z: number;
  wakeThreshold: number;
  hitCooldown = 0; // prevents repeated collision effects from same zombie

  private alertTimer = 0;
  private calmTimer = 0;
  private sprintTimer = 0;
  private targetX = 0;
  private targetZ = 0;
  private lastKnownPlayerX = 0;
  private lastKnownPlayerZ = 0;
  private headMesh: THREE.Mesh;
  private bodyMat: THREE.MeshLambertMaterial;
  private eyeMatLeft: THREE.MeshLambertMaterial;
  private eyeMatRight: THREE.MeshLambertMaterial;

  constructor(x: number, z: number, scene: THREE.Scene) {
    this.x = x;
    this.z = z;
    this.wakeThreshold = ZOMBIE_WAKE_THRESHOLD + Math.random() * 0.15;

    this.mesh = new THREE.Group();

    // Body - pale green, clearly visible
    const bodyGeo = new THREE.BoxGeometry(0.8, 1.4, 0.5);
    this.bodyMat = createPS1Material(0x5a7a5a, 0.15);
    const body = new THREE.Mesh(bodyGeo, this.bodyMat);
    body.position.y = 1.5;
    this.mesh.add(body);

    // Head - lighter green/gray, visible
    const headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const headMat = createPS1Material(0x8aaa8a, 0.2);
    this.headMesh = new THREE.Mesh(headGeo, headMat);
    this.headMesh.position.y = 2.5;
    this.mesh.add(this.headMesh);

    // GLOWING EYES - very bright red, the key visual indicator
    const eyeGeo = new THREE.BoxGeometry(0.12, 0.12, 0.14);
    this.eyeMatLeft = createPS1Material(0xff2222, 1.5);
    this.eyeMatRight = createPS1Material(0xff2222, 1.5);
    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMatLeft);
    leftEye.position.set(-0.12, 2.55, 0.26);
    this.mesh.add(leftEye);
    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMatRight);
    rightEye.position.set(0.12, 2.55, 0.26);
    this.mesh.add(rightEye);

    // Arms (T-pose for dormant)
    const armGeo = new THREE.BoxGeometry(0.2, 0.9, 0.2);
    const armMat = createPS1Material(0x5a7a5a, 0.1);
    const leftArm = new THREE.Mesh(armGeo, armMat);
    leftArm.position.set(-0.6, 1.6, 0);
    leftArm.rotation.z = Math.PI / 2;
    this.mesh.add(leftArm);
    const rightArm = new THREE.Mesh(armGeo, armMat);
    rightArm.position.set(0.6, 1.6, 0);
    rightArm.rotation.z = -Math.PI / 2;
    this.mesh.add(rightArm);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.25, 0.9, 0.25);
    const legMat = createPS1Material(0x3a3a3a, 0.05);
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.18, 0.45, 0);
    this.mesh.add(leftLeg);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.18, 0.45, 0);
    this.mesh.add(rightLeg);

    // Flowers at feet (dormant decoration)
    const flowerColors = [0xff4444, 0xffff44, 0xff88ff];
    for (let i = 0; i < 3; i++) {
      const flowerGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
      const flowerMat = createPS1Material(flowerColors[i], 0.8);
      const flower = new THREE.Mesh(flowerGeo, flowerMat);
      flower.position.set(
        (Math.random() - 0.5) * 1.2,
        0.08,
        (Math.random() - 0.5) * 1.2
      );
      this.mesh.add(flower);
    }

    this.mesh.position.set(x, 0, z);
    scene.add(this.mesh);
  }

  wake(noiseSourceX?: number, noiseSourceZ?: number): void {
    if (this.state === 'DORMANT') {
      this.state = 'ALERT';
      this.alertTimer = ZOMBIE_ALERT_DELAY;
      this.calmTimer = 0;
      this.sprintTimer = ZOMBIE_SPRINT_DURATION;
      // Remember where the noise came from so we chase that direction
      if (noiseSourceX !== undefined && noiseSourceZ !== undefined) {
        this.lastKnownPlayerX = noiseSourceX;
        this.lastKnownPlayerZ = noiseSourceZ;
      }
      // Eyes flash bright when alert
      this.eyeMatLeft.emissiveIntensity = 3.0;
      this.eyeMatRight.emissiveIntensity = 3.0;
    } else if (this.state === 'CHASING') {
      // Re-hearing noise resets sprint burst and calm timer
      this.sprintTimer = Math.max(this.sprintTimer, ZOMBIE_SPRINT_DURATION * 0.5);
      this.calmTimer = 0;
    }
  }

  update(playerX: number, playerZ: number, dt: number): void {
    if (this.hitCooldown > 0) this.hitCooldown -= dt;

    switch (this.state) {
      case 'DORMANT':
        break;

      case 'ALERT':
        this.lookToward(playerX, playerZ);
        this.lastKnownPlayerX = playerX;
        this.lastKnownPlayerZ = playerZ;
        this.alertTimer -= dt;
        if (this.alertTimer <= 0) {
          this.state = 'CHASING';
          this.targetX = playerX;
          this.targetZ = playerZ;
          // Body turns reddish when chasing
          this.bodyMat.color.setRGB(0.6, 0.2, 0.2);
          this.bodyMat.emissiveIntensity = 0.25;
          // Eyes go full bright
          this.eyeMatLeft.emissiveIntensity = 5.0;
          this.eyeMatRight.emissiveIntensity = 5.0;
        }
        break;

      case 'CHASING': {
        this.targetX = playerX;
        this.targetZ = playerZ;

        const dx = this.targetX - this.x;
        const dz = this.targetZ - this.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist > 0.5) {
          // Sprint burst when first waking - much faster initial chase
          this.sprintTimer = Math.max(0, this.sprintTimer - dt);
          const currentSpeed = this.sprintTimer > 0 ? ZOMBIE_SPRINT_SPEED : ZOMBIE_WALK_SPEED;
          const moveSpeed = currentSpeed * dt;
          this.x += (dx / dist) * moveSpeed;
          this.z += (dz / dist) * moveSpeed;
          this.mesh.position.set(this.x, 0, this.z);
          this.mesh.rotation.y = Math.atan2(dx, dz);
        }

        // Bob animation - faster when sprinting
        const bobSpeed = this.sprintTimer > 0 ? 0.015 : 0.008;
        this.mesh.position.y = Math.sin(performance.now() * bobSpeed) * 0.15;

        // Calm down if player escapes far enough
        const playerDist = distance2D(this.x, this.z, playerX, playerZ);
        if (playerDist > ZOMBIE_CHASE_RANGE) {
          this.calmTimer += dt;
          if (this.calmTimer >= ZOMBIE_CALM_TIME) {
            this.goCalm();
          }
        } else {
          this.calmTimer = 0;
        }
        break;
      }
    }
  }

  private lookToward(targetX: number, targetZ: number): void {
    const dx = targetX - this.x;
    const dz = targetZ - this.z;
    const angle = Math.atan2(dx, dz);
    this.headMesh.rotation.y = angle - this.mesh.rotation.y;
  }

  private goCalm(): void {
    this.state = 'DORMANT';
    this.calmTimer = 0;
    this.alertTimer = 0;
    this.bodyMat.color.setRGB(0.35, 0.48, 0.35);
    this.bodyMat.emissiveIntensity = 0.15;
    this.eyeMatLeft.emissiveIntensity = 1.5;
    this.eyeMatRight.emissiveIntensity = 1.5;
    this.mesh.position.y = 0;
  }

  isChasing(): boolean {
    return this.state === 'CHASING';
  }

  isActive(): boolean {
    return this.state === 'ALERT' || this.state === 'CHASING';
  }
}
