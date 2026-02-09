import { CAR_WIDTH, CAR_LENGTH, CELL_SIZE, ROAD_WIDTH } from '../config.ts';
import type { CarPhysics } from '../entities/CarPhysics.ts';
import type { ZombieManager } from '../entities/ZombieManager.ts';
import type { CityData } from '../world/CityGenerator.ts';

// Collision box fills the cell between roads with a margin so the car
// doesn't phantom-collide when driving near the road edge
const CELL_COLLISION_MARGIN = 1.5;
const CELL_COLLISION_HALF = (CELL_SIZE - ROAD_WIDTH) / 2 - CELL_COLLISION_MARGIN;

export class CollisionSystem {
  constructor(private city: CityData) {}

  private pushOut(car: CarPhysics, cx: number, cz: number, halfW: number, halfD: number, speedRetain: number): boolean {
    const carHalfW = CAR_WIDTH / 2;
    const carHalfL = CAR_LENGTH / 2;

    const overlapX = carHalfW + halfW - Math.abs(car.x - cx);
    const overlapZ = carHalfL + halfD - Math.abs(car.z - cz);

    if (overlapX > 0 && overlapZ > 0) {
      if (overlapX < overlapZ) {
        const sign = car.x > cx ? 1 : -1;
        car.collide(sign * overlapX, 0, speedRetain);
      } else {
        const sign = car.z > cz ? 1 : -1;
        car.collide(0, sign * overlapZ, speedRetain);
      }
      return true;
    }
    return false;
  }

  checkCarCollisions(car: CarPhysics, zombieManager: ZombieManager): boolean {
    let collided = false;

    const carHalfW = CAR_WIDTH / 2;
    const carHalfL = CAR_LENGTH / 2;

    // Car vs buildings - use FULL CELL collision box so car can't enter gap
    for (const b of this.city.buildings) {
      if (this.pushOut(car, b.x, b.z, CELL_COLLISION_HALF, CELL_COLLISION_HALF, 0.1)) {
        collided = true;
      }
    }

    // Car vs obstacles - MUCH smaller hitboxes, more forgiving
    for (const o of this.city.obstacles) {
      const oHalfW = o.width * 0.35;
      const oHalfD = o.depth * 0.35;
      if (this.pushOut(car, o.x, o.z, oHalfW, oHalfD, 0.7)) {
        collided = true;
      }
    }

    // Car vs restaurants - use FULL CELL collision box
    for (const r of this.city.restaurants) {
      if (this.pushOut(car, r.x, r.z, CELL_COLLISION_HALF, CELL_COLLISION_HALF, 0.1)) {
        collided = true;
      }
    }

    // Car vs delivery point buildings - use FULL CELL collision box
    for (const dp of this.city.deliveryPoints) {
      if (this.pushOut(car, dp.buildingX, dp.buildingZ, CELL_COLLISION_HALF, CELL_COLLISION_HALF, 0.1)) {
        collided = true;
      }
    }

    // Car vs parked cars - slightly forgiving hitboxes
    for (const pc of this.city.parkedCars) {
      const pcHalfW = pc.width * 0.4;
      const pcHalfD = pc.depth * 0.4;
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
