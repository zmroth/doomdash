import {
  ENGINE_POWER,
  BRAKE_POWER,
  STEER_SPEED,
  MAX_SPEED,
  DRAG_COEFFICIENT,
} from '../config.ts';
import { clamp, lerp } from '../utils/math.ts';

export class CarPhysics {
  x = 0;
  y = 0; // Height for jump detection
  z = 0;
  rotation = 0; // radians, 0 = facing +Z
  speed = 0;
  velocity = { x: 0, z: 0 };
  brakeIntensity = 0;

  // Drift state
  private driftAngle = 0; // angle between car facing and velocity direction
  private lateralSpeed = 0; // sideways velocity component
  driftAmount = 0; // 0-1, exposed for visual effects (tire smoke, etc.)
  wheelSpin = 0; // cumulative wheel rotation for animation

  // Handbrake state
  handbrakeActive = false;

  // Damage state (0 = pristine, 1 = totaled)
  damage = 0;

  update(
    accelInput: number,
    steerInput: number,
    brakeInput: number,
    handbrake: boolean,
    dt: number
  ): void {
    this.handbrakeActive = handbrake;

    // Acceleration - reduced when damaged
    const damageThrottle = 1 - this.damage * 0.3; // at max damage, 30% less power
    if (accelInput !== 0) {
      this.speed += accelInput * ENGINE_POWER * damageThrottle * dt;
    }

    // Braking
    this.brakeIntensity = brakeInput;
    if (brakeInput > 0 && !handbrake) {
      const brakeForceMag = brakeInput * BRAKE_POWER * dt;
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - brakeForceMag);
      } else {
        this.speed = Math.min(0, this.speed + brakeForceMag);
      }
    }

    // Handbrake - locks rear wheels, allows rotation while sliding
    if (handbrake && Math.abs(this.speed) > 3) {
      // Handbrake slows you down but not as aggressively as regular brake
      this.speed *= Math.pow(0.95, dt * 60);
    }

    // Drag
    this.speed *= Math.pow(DRAG_COEFFICIENT, dt * 60);

    // Clamp speed - lower max when damaged
    const effectiveMax = MAX_SPEED * (1 - this.damage * 0.2);
    this.speed = clamp(this.speed, -effectiveMax * 0.3, effectiveMax);

    const absSpeed = Math.abs(this.speed);
    const speedRatio = absSpeed / MAX_SPEED;

    // Steering - handbrake makes steering MUCH more responsive for sharp turns
    const steerMult = handbrake ? 2.5 : 1.0;
    // Steering wobble at high damage - car pulls randomly
    const wobble = this.damage > 0.5
      ? Math.sin(performance.now() * 0.003 * (1 + this.damage * 3)) * this.damage * 0.3 * speedRatio
      : 0;
    const effectiveSteer = steerInput * STEER_SPEED * steerMult * speedRatio * dt + wobble * dt;
    this.rotation += effectiveSteer;

    // Drift mechanics
    const turnRate = dt > 0 ? Math.abs(effectiveSteer) / dt : 0;
    const driftBuild = turnRate * speedRatio * 0.4;

    // Handbrake dramatically reduces grip - slides like ice
    const gripRecovery = handbrake ? 0.65 : (brakeInput > 0 ? 0.85 : 0.92);
    this.driftAngle = lerp(this.driftAngle, 0, 1 - Math.pow(gripRecovery, dt * 60));

    // Add new drift from steering (gradual falloff below speed 8 instead of hard cutoff)
    const driftSpeedFactor = clamp(absSpeed / 8, 0, 1);
    if (driftSpeedFactor > 0) {
      // Handbrake amplifies drift buildup by 3x
      const driftMult = handbrake ? 3.0 : 1.0;
      this.driftAngle += driftBuild * Math.sign(steerInput) * dt * 3 * driftMult * driftSpeedFactor;
      // Handbrake allows bigger drift angles
      const maxDrift = handbrake ? 0.8 : 0.5;
      this.driftAngle = clamp(this.driftAngle, -maxDrift, maxDrift);
    }

    // Lateral speed from drift
    this.lateralSpeed = this.driftAngle * absSpeed * 0.3;

    // Drift amount for visual effects (0-1)
    this.driftAmount = clamp(Math.abs(this.driftAngle) / 0.3, 0, 1);

    // Reduce forward speed slightly when drifting
    if (this.driftAmount > 0.1) {
      this.speed *= 1 - this.driftAmount * 0.01;
    }

    // Update velocity: forward + lateral components
    const forwardX = Math.sin(this.rotation) * this.speed;
    const forwardZ = Math.cos(this.rotation) * this.speed;
    const lateralX = Math.cos(this.rotation) * this.lateralSpeed;
    const lateralZ = -Math.sin(this.rotation) * this.lateralSpeed;

    this.velocity.x = forwardX + lateralX;
    this.velocity.z = forwardZ + lateralZ;

    // Update position
    this.x += this.velocity.x * dt;
    this.z += this.velocity.z * dt;

    // Wheel spin for animation
    this.wheelSpin += absSpeed * dt * 2;
  }

  /** Apply collision response - push out and reduce speed. Adds damage. */
  collide(pushX: number, pushZ: number, speedFactor: number = 0.3): void {
    // Push out with small margin to prevent getting wedged between colliders
    this.x += pushX + Math.sign(pushX) * 0.05;
    this.z += pushZ + Math.sign(pushZ) * 0.05;

    // Damage proportional to impact speed
    const impactSpeed = Math.abs(this.speed);
    const damageAmount = (impactSpeed / MAX_SPEED) * 0.08; // ~8% damage at full speed
    this.damage = clamp(this.damage + damageAmount, 0, 1);

    this.speed *= Math.max(speedFactor, 0.5);
    // Collision kills drift
    this.driftAngle *= 0.3;
  }

  isDestroyed(): boolean {
    return this.damage >= 1.0;
  }

  getAbsSpeed(): number {
    return Math.abs(this.speed);
  }
}
