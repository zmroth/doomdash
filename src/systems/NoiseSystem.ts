import {
  MAX_NOISE_RADIUS,
  SPEED_NOISE_FACTOR,
  BRAKE_NOISE_FACTOR,
  COLLISION_NOISE,
  HORN_NOISE,
  MAX_SPEED,
} from '../config.ts';
import { clamp } from '../utils/math.ts';

export interface NoiseResult {
  level: number;
  radius: number;
}

export class NoiseSystem {
  private collisionNoiseCooldown = 0;

  calculateNoise(
    speed: number,
    brakeIntensity: number,
    collision: boolean,
    honking: boolean
  ): NoiseResult {
    let level = (speed / MAX_SPEED) * SPEED_NOISE_FACTOR;
    level += brakeIntensity * BRAKE_NOISE_FACTOR;

    if (this.collisionNoiseCooldown > 0) {
      level += COLLISION_NOISE * this.collisionNoiseCooldown;
    }

    if (honking) {
      level += HORN_NOISE;
    }

    level = clamp(level, 0, 1);
    const radius = level * MAX_NOISE_RADIUS;

    return { level, radius };
  }

  triggerCollisionNoise(): void {
    this.collisionNoiseCooldown = 1;
  }

  update(dt: number): void {
    if (this.collisionNoiseCooldown > 0) {
      this.collisionNoiseCooldown -= dt * 2;
    }
  }
}
