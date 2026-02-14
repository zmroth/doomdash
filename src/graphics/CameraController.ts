import * as THREE from 'three';
import { CAMERA_DISTANCE, CAMERA_HEIGHT, CAMERA_LOOK_AHEAD, CAMERA_SMOOTHING } from '../config.ts';
import { lerp } from '../utils/math.ts';

export class CameraController {
  private currentPos = new THREE.Vector3();
  private currentLookAt = new THREE.Vector3();
  private shakeIntensity = 0;
  private shakeDecay = 0;
  private currentFov = 60;
  private currentDist = CAMERA_DISTANCE;

  // Slow-mo and effect state
  private slowMoActive = false;
  private slowMoTimer = 0;
  private slowMoDuration = 0;
  private targetTimeScale = 1.0;
  private currentTimeScale = 1.0;

  // Screen shake types
  private shakeType: 'default' | 'impact' | 'rumble' = 'default';
  private shakeFrequency = 1.0;

  constructor(private camera: THREE.PerspectiveCamera) {
    this.currentPos.set(0, CAMERA_HEIGHT, CAMERA_DISTANCE);
    this.currentLookAt.set(0, 0, 0);
  }

  update(
    targetPos: THREE.Vector3,
    targetRotation: number,
    speed: number,
    dt: number
  ): void {
    const speedRatio = Math.min(speed / 45, 1); // 0-1

    // Dynamic FOV: 60 at rest → 72 at max speed (creates speed feeling)
    const targetFov = 60 + speedRatio * 12;
    this.currentFov = lerp(this.currentFov, targetFov, 0.05);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    // Dynamic distance: pull back slightly at high speed
    const targetDist = CAMERA_DISTANCE + speedRatio * 3;
    this.currentDist = lerp(this.currentDist, targetDist, 0.04);

    // Desired camera position: behind and above the car
    const behindX = targetPos.x - Math.sin(targetRotation) * this.currentDist;
    const behindZ = targetPos.z - Math.cos(targetRotation) * this.currentDist;
    const desiredPos = new THREE.Vector3(behindX, targetPos.y + CAMERA_HEIGHT, behindZ);

    // Look ahead of car based on speed
    const lookAheadAmount = speedRatio * CAMERA_LOOK_AHEAD;
    const lookAtX = targetPos.x + Math.sin(targetRotation) * lookAheadAmount;
    const lookAtZ = targetPos.z + Math.cos(targetRotation) * lookAheadAmount;
    const desiredLookAt = new THREE.Vector3(lookAtX, targetPos.y + 1.5, lookAtZ);

    // Smooth follow
    const t = 1 - Math.pow(CAMERA_SMOOTHING, dt * 60);
    this.currentPos.x = lerp(this.currentPos.x, desiredPos.x, t);
    this.currentPos.y = lerp(this.currentPos.y, desiredPos.y, t);
    this.currentPos.z = lerp(this.currentPos.z, desiredPos.z, t);

    this.currentLookAt.x = lerp(this.currentLookAt.x, desiredLookAt.x, t);
    this.currentLookAt.y = lerp(this.currentLookAt.y, desiredLookAt.y, t);
    this.currentLookAt.z = lerp(this.currentLookAt.z, desiredLookAt.z, t);

    // Update slow-mo
    this.updateSlowMo(dt);

    // Apply enhanced shake based on type
    let shakeOffset = this.calculateShake(dt);

    this.camera.position.copy(this.currentPos).add(shakeOffset);
    this.camera.lookAt(this.currentLookAt);
  }

  private updateSlowMo(dt: number): void {
    if (this.slowMoActive) {
      this.slowMoTimer -= dt;
      if (this.slowMoTimer <= 0) {
        this.slowMoActive = false;
        this.targetTimeScale = 1.0;
      }
    }

    // Smooth transition to target time scale
    this.currentTimeScale = lerp(this.currentTimeScale, this.targetTimeScale, 0.1);
  }

  private calculateShake(dt: number): THREE.Vector3 {
    const shakeOffset = new THREE.Vector3();

    if (this.shakeIntensity > 0.01) {
      let shakeX = 0;
      let shakeY = 0;
      let shakeZ = 0;

      switch (this.shakeType) {
        case 'impact':
          // Sharp, chaotic shake for collisions
          shakeX = (Math.random() - 0.5) * this.shakeIntensity;
          shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.3;
          shakeZ = (Math.random() - 0.5) * this.shakeIntensity * 0.5;
          break;

        case 'rumble':
          // Low frequency rumble for engine/danger
          const rumbleTime = performance.now() * 0.02 * this.shakeFrequency;
          shakeX = Math.sin(rumbleTime) * this.shakeIntensity * 0.5;
          shakeY = Math.cos(rumbleTime * 1.3) * this.shakeIntensity * 0.3;
          shakeZ = Math.sin(rumbleTime * 0.7) * this.shakeIntensity * 0.3;
          break;

        default:
          // Standard shake
          shakeX = (Math.random() - 0.5) * this.shakeIntensity;
          shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.5;
          shakeZ = (Math.random() - 0.5) * this.shakeIntensity;
      }

      shakeOffset.set(shakeX, shakeY, shakeZ);
      this.shakeIntensity *= Math.pow(this.shakeDecay, dt * 60);
    } else {
      this.shakeIntensity = 0;
      this.shakeType = 'default';
    }

    return shakeOffset;
  }

  shake(intensity: number, decay: number = 0.9, type: 'default' | 'impact' | 'rumble' = 'default'): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDecay = decay;
    this.shakeType = type;

    // Set frequency based on type
    switch (type) {
      case 'rumble':
        this.shakeFrequency = 1.0;
        break;
      case 'impact':
        this.shakeFrequency = 3.0;
        break;
      default:
        this.shakeFrequency = 1.5;
    }
  }

  // Trigger slow-motion effect (for close calls, big tricks, etc.)
  triggerSlowMo(duration: number, timeScale: number = 0.3): void {
    this.slowMoActive = true;
    this.slowMoTimer = duration;
    this.slowMoDuration = duration;
    this.targetTimeScale = timeScale;
  }

  // Get current time scale for game loop
  getTimeScale(): number {
    return this.currentTimeScale;
  }

  // Check if slow-mo is active
  isSlowMoActive(): boolean {
    return this.slowMoActive;
  }

  // Get slow-mo progress (0-1)
  getSlowMoProgress(): number {
    if (!this.slowMoActive) return 0;
    return this.slowMoTimer / this.slowMoDuration;
  }
}
