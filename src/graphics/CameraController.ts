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

    // Apply shake
    let shakeOffset = new THREE.Vector3();
    if (this.shakeIntensity > 0.01) {
      shakeOffset.set(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity * 0.5,
        (Math.random() - 0.5) * this.shakeIntensity
      );
      this.shakeIntensity *= Math.pow(this.shakeDecay, dt * 60);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.copy(this.currentPos).add(shakeOffset);
    this.camera.lookAt(this.currentLookAt);
  }

  shake(intensity: number, decay: number = 0.9): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDecay = decay;
  }
}
