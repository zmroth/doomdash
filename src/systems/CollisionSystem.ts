import { CAR_WIDTH, CAR_LENGTH, CELL_SIZE, ROAD_WIDTH } from '../config.ts';
import type { CarPhysics } from '../entities/CarPhysics.ts';
import type { ZombieManager } from '../entities/ZombieManager.ts';
import type { CityData } from '../world/CityGenerator.ts';

// Collision box fills the cell between roads with a margin so the car
// doesn't phantom-collide when driving near the road edge
const CELL_COLLISION_MARGIN = 4.0;
const CELL_COLLISION_HALF = (CELL_SIZE - ROAD_WIDTH) / 2 - CELL_COLLISION_MARGIN;

export class CollisionSystem {
  constructor(private city: CityData) {}

  /** Rotation-aware OBB vs AABB collision using Separating Axis Theorem.
   *  Tests 4 axes: world X, world Z, car-local right, car-local forward. */
  private pushOut(car: CarPhysics, cx: number, cz: number, halfW: number, halfD: number, speedRetain: number): boolean {
    const carHalfW = CAR_WIDTH / 2;
    const carHalfL = CAR_LENGTH / 2;
    // Car's right direction: (cos(r), -sin(r)); forward: (sin(r), cos(r))
    const cos = Math.cos(car.rotation);
    const sin = Math.sin(car.rotation);

    // Vector from obstacle center to car center
    const dx = car.x - cx;
    const dz = car.z - cz;

    // Axis 1: World X — car's projected half-extent on world X axis
    const carExtX = Math.abs(cos) * carHalfW + Math.abs(sin) * carHalfL;
    const sepX = Math.abs(dx) - carExtX - halfW;
    if (sepX > 0) return false;

    // Axis 2: World Z
    const carExtZ = Math.abs(sin) * carHalfW + Math.abs(cos) * carHalfL;
    const sepZ = Math.abs(dz) - carExtZ - halfD;
    if (sepZ > 0) return false;

    // Axis 3: Car's right direction (cos, -sin)
    const dCarX = dx * cos - dz * sin;
    const obstExtCarX = Math.abs(cos) * halfW + Math.abs(sin) * halfD;
    const sepCarX = Math.abs(dCarX) - carHalfW - obstExtCarX;
    if (sepCarX > 0) return false;

    // Axis 4: Car's forward direction (sin, cos)
    const dCarZ = dx * sin + dz * cos;
    const obstExtCarZ = Math.abs(sin) * halfW + Math.abs(cos) * halfD;
    const sepCarZ = Math.abs(dCarZ) - carHalfL - obstExtCarZ;
    if (sepCarZ > 0) return false;

    // All axes overlap — find minimum overlap for push-out direction
    const oWX = -sepX;
    const oWZ = -sepZ;
    const oCX = -sepCarX;
    const oCZ = -sepCarZ;
    const min = Math.min(oWX, oWZ, oCX, oCZ);

    let pushX = 0, pushZ = 0;
    if (min === oWX) {
      pushX = Math.sign(dx) * oWX;
    } else if (min === oWZ) {
      pushZ = Math.sign(dz) * oWZ;
    } else if (min === oCX) {
      // Push along car's right axis, transformed to world
      const s = Math.sign(dCarX);
      pushX = cos * s * oCX;
      pushZ = -sin * s * oCX;
    } else {
      // Push along car's forward axis, transformed to world
      const s = Math.sign(dCarZ);
      pushX = sin * s * oCZ;
      pushZ = cos * s * oCZ;
    }

    car.collide(pushX, pushZ, speedRetain);
    return true;
  }

  checkCarCollisions(car: CarPhysics, zombieManager: ZombieManager): boolean {
    let collided = false;

    const carHalfW = CAR_WIDTH / 2;
    const carHalfL = CAR_LENGTH / 2;

    // Car vs buildings - use FULL CELL collision box so car can't enter gap
    for (const b of this.city.buildings) {
      if (this.pushOut(car, b.x, b.z, CELL_COLLISION_HALF, CELL_COLLISION_HALF, 0.35)) {
        collided = true;
      }
    }

    // Car vs obstacles - compute rotated AABB for accurate collision
    for (const o of this.city.obstacles) {
      const baseHW = o.width * 0.35;
      const baseHD = o.depth * 0.35;
      const cosO = Math.abs(Math.cos(o.rotation));
      const sinO = Math.abs(Math.sin(o.rotation));
      const oHalfW = cosO * baseHW + sinO * baseHD;
      const oHalfD = sinO * baseHW + cosO * baseHD;
      if (this.pushOut(car, o.x, o.z, oHalfW, oHalfD, 0.7)) {
        collided = true;
      }
    }

    // Car vs restaurants - use FULL CELL collision box
    for (const r of this.city.restaurants) {
      if (this.pushOut(car, r.x, r.z, CELL_COLLISION_HALF, CELL_COLLISION_HALF, 0.35)) {
        collided = true;
      }
    }

    // Car vs delivery point buildings - use FULL CELL collision box
    for (const dp of this.city.deliveryPoints) {
      if (this.pushOut(car, dp.buildingX, dp.buildingZ, CELL_COLLISION_HALF, CELL_COLLISION_HALF, 0.35)) {
        collided = true;
      }
    }

    // Car vs parked cars - compute rotated AABB for accurate collision
    for (const pc of this.city.parkedCars) {
      const baseHW = pc.width * 0.4;
      const baseHD = pc.depth * 0.4;
      const cosP = Math.abs(Math.cos(pc.rotation));
      const sinP = Math.abs(Math.sin(pc.rotation));
      const pcHalfW = cosP * baseHW + sinP * baseHD;
      const pcHalfD = sinP * baseHW + cosP * baseHD;
      if (this.pushOut(car, pc.x, pc.z, pcHalfW, pcHalfD, 0.4)) {
        collided = true;
      }
    }

    // Car vs zombies - ROTATION-AWARE collision using OBB
    const zombieHit = zombieManager.checkCarContact(
      car.x, car.z, car.rotation, carHalfW, carHalfL
    );
    if (zombieHit) {
      car.speed *= 0.92;
      collided = true;
    }

    return collided;
  }
}
