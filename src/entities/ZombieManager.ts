import * as THREE from 'three';
import { Zombie, type ZombieType } from './Zombie.ts';
import {
  ZOMBIE_COUNT,
  CHAIN_REACTION_RADIUS,
  CHAIN_REACTION_DELAY,
  GRID_SIZE,
  CELL_SIZE,
  ROAD_WIDTH,
  WORLD_SIZE,
  HORDE_INTERVAL_MIN,
  HORDE_INTERVAL_MAX,
  HORDE_DURATION,
  HORDE_SPAWN_RATE,
} from '../config.ts';
import { distance2D } from '../utils/math.ts';
import type { CityData } from '../world/CityGenerator.ts';

const NEAR_MISS_RADIUS = 4; // close enough to be scary

export class ZombieManager {
  zombies: Zombie[] = [];
  private chainQueue: { zombie: Zombie; timer: number }[] = [];
  lastNearMissCount = 0; // readable by Game.ts for near-miss detection

  // Horde event state
  private hordeTimer = 0;
  private hordeInterval = HORDE_INTERVAL_MIN + Math.random() * (HORDE_INTERVAL_MAX - HORDE_INTERVAL_MIN);
  private hordeActive = false;
  private hordeDuration = 0;
  private hordeSpawnAccumulator = 0;

  constructor(private scene: THREE.Scene, city: CityData) {
    this.spawnZombies(city);
  }

  private spawnZombies(city: CityData): void {
    let spawned = 0;
    const maxAttempts = ZOMBIE_COUNT * 10;
    let attempts = 0;

    while (spawned < ZOMBIE_COUNT && attempts < maxAttempts) {
      attempts++;

      const isHorizontal = Math.random() > 0.5;
      let x: number, z: number;

      if (isHorizontal) {
        const row = Math.floor(Math.random() * (GRID_SIZE + 1));
        x = Math.random() * WORLD_SIZE;
        z = row * CELL_SIZE + (Math.random() - 0.5) * (ROAD_WIDTH + 4);
      } else {
        const col = Math.floor(Math.random() * (GRID_SIZE + 1));
        x = col * CELL_SIZE + (Math.random() - 0.5) * (ROAD_WIDTH + 4);
        z = Math.random() * WORLD_SIZE;
      }

      // Don't spawn too close to player start
      if (distance2D(x, z, 80, 80) < 30) continue;

      // Don't spawn inside buildings
      let insideBuilding = false;
      for (const b of city.buildings) {
        if (
          Math.abs(x - b.x) < b.width / 2 + 1 &&
          Math.abs(z - b.z) < b.depth / 2 + 1
        ) {
          insideBuilding = true;
          break;
        }
      }
      if (insideBuilding) continue;

      for (const r of city.restaurants) {
        if (
          Math.abs(x - r.x) < r.width / 2 + 1 &&
          Math.abs(z - r.z) < r.depth / 2 + 1
        ) {
          insideBuilding = true;
          break;
        }
      }
      if (insideBuilding) continue;

      // Determine zombie type based on random distribution
      const type = this.getRandomZombieType();
      this.zombies.push(new Zombie(x, z, this.scene, type));
      spawned++;
    }
  }

  private getRandomZombieType(): ZombieType {
    const roll = Math.random();
    if (roll < 0.7) return 'normal';      // 70% normal
    if (roll < 0.85) return 'sprinter';   // 15% sprinter
    if (roll < 0.95) return 'tank';       // 10% tank
    return 'screamer';                     // 5% screamer
  }

  /** Spawn additional zombies mid-game for escalation. Avoids player vicinity. */
  spawnWave(count: number, playerX: number, playerZ: number): void {
    let spawned = 0;
    let attempts = 0;
    while (spawned < count && attempts < count * 10) {
      attempts++;
      const x = Math.random() * WORLD_SIZE;
      const z = Math.random() * WORLD_SIZE;
      // Don't spawn near player
      if (distance2D(x, z, playerX, playerZ) < 60) continue;
      // Must be near a road line
      const nearestCol = Math.round(x / CELL_SIZE) * CELL_SIZE;
      const nearestRow = Math.round(z / CELL_SIZE) * CELL_SIZE;
      if (Math.abs(x - nearestCol) > ROAD_WIDTH && Math.abs(z - nearestRow) > ROAD_WIDTH) continue;
      
      const type = this.getRandomZombieType();
      this.zombies.push(new Zombie(x, z, this.scene, type));
      spawned++;
    }
  }

  update(playerX: number, playerZ: number, dt: number): void {
    for (const zombie of this.zombies) {
      zombie.update(playerX, playerZ, dt);
    }

    // Process chain reaction queue
    for (let i = this.chainQueue.length - 1; i >= 0; i--) {
      this.chainQueue[i].timer -= dt;
      if (this.chainQueue[i].timer <= 0) {
        this.chainQueue[i].zombie.wake(
          this.chainQueue[i].zombie.x,
          this.chainQueue[i].zombie.z
        );
        this.triggerChainReaction(
          this.chainQueue[i].zombie.x,
          this.chainQueue[i].zombie.z,
          this.chainQueue[i].zombie
        );
        this.chainQueue.splice(i, 1);
      }
    }

    // Update horde events
    this.updateHorde(playerX, playerZ, dt);

    // Near-miss detection: count dormant zombies very close to player
    this.lastNearMissCount = 0;
    for (const zombie of this.zombies) {
      if (zombie.state !== 'DORMANT') continue;
      const dist = distance2D(zombie.x, zombie.z, playerX, playerZ);
      if (dist < NEAR_MISS_RADIUS) {
        this.lastNearMissCount++;
      }
    }
  }

  private updateHorde(playerX: number, playerZ: number, dt: number): void {
    if (this.hordeActive) {
      // Active horde - spawn zombies rapidly
      this.hordeDuration -= dt;
      this.hordeSpawnAccumulator += dt;

      if (this.hordeSpawnAccumulator >= 1.0 / HORDE_SPAWN_RATE) {
        this.spawnHordeZombie(playerX, playerZ);
        this.hordeSpawnAccumulator = 0;
      }

      if (this.hordeDuration <= 0) {
        this.hordeActive = false;
        this.hordeInterval = HORDE_INTERVAL_MIN + Math.random() * (HORDE_INTERVAL_MAX - HORDE_INTERVAL_MIN);
      }
    } else {
      // Countdown to next horde
      this.hordeTimer += dt;
      if (this.hordeTimer >= this.hordeInterval) {
        this.startHorde();
      }
    }
  }

  private startHorde(): void {
    this.hordeActive = true;
    this.hordeDuration = HORDE_DURATION;
    this.hordeTimer = 0;
    this.hordeSpawnAccumulator = 0;
  }

  private spawnHordeZombie(playerX: number, playerZ: number): void {
    // Spawn just outside view range
    const angle = Math.random() * Math.PI * 2;
    const dist = 40 + Math.random() * 20; // 40-60 units away
    const x = playerX + Math.cos(angle) * dist;
    const z = playerZ + Math.sin(angle) * dist;

    // Must be near a road
    const nearestCol = Math.round(x / CELL_SIZE) * CELL_SIZE;
    const nearestRow = Math.round(z / CELL_SIZE) * CELL_SIZE;
    if (Math.abs(x - nearestCol) > ROAD_WIDTH && Math.abs(z - nearestRow) > ROAD_WIDTH) return;

    // Horde zombies are more likely to be sprinters
    const type = Math.random() < 0.6 ? 'sprinter' : this.getRandomZombieType();
    const zombie = new Zombie(x, z, this.scene, type);
    zombie.wake(playerX, playerZ); // Wake immediately
    this.zombies.push(zombie);
  }

  isHordeActive(): boolean {
    return this.hordeActive;
  }

  getHordeProgress(): number {
    if (!this.hordeActive) return 0;
    return this.hordeDuration / HORDE_DURATION;
  }

  checkNoiseWake(playerX: number, playerZ: number, noiseRadius: number): void {
    const screamerWakes: Zombie[] = [];
    
    for (const zombie of this.zombies) {
      const wasDormant = zombie.state === 'DORMANT';
      const wasChasing = zombie.state === 'CHASING';
      if (!wasDormant && !wasChasing) continue;

      const dist = distance2D(zombie.x, zombie.z, playerX, playerZ);
      if (dist < noiseRadius) {
        const noiseAtZombie = 1 - dist / noiseRadius;
        if (noiseAtZombie > zombie.wakeThreshold) {
          const isScreamer = zombie.wake(playerX, playerZ);
          
          // Track screamers for special handling
          if (isScreamer) {
            screamerWakes.push(zombie);
          }
          
          // Only trigger chain reaction for newly woken zombies
          if (wasDormant) {
            this.triggerChainReaction(zombie.x, zombie.z, zombie);
          }
        }
      }
    }
    
    // Screamers wake ALL nearby dormant zombies immediately
    for (const screamer of screamerWakes) {
      this.handleScreamerWake(screamer);
    }
  }

  private handleScreamerWake(screamer: Zombie): void {
    const SCREAM_RADIUS = 40; // Larger radius for scream
    
    for (const zombie of this.zombies) {
      if (zombie === screamer || zombie.state !== 'DORMANT') continue;
      
      const dist = distance2D(zombie.x, zombie.z, screamer.x, screamer.z);
      if (dist < SCREAM_RADIUS) {
        zombie.wake(screamer.x, screamer.z);
        this.triggerChainReaction(zombie.x, zombie.z, zombie);
      }
    }
  }

  private triggerChainReaction(x: number, z: number, source: Zombie): void {
    const MAX_CHAIN_QUEUE = 20;
    for (const zombie of this.zombies) {
      if (this.chainQueue.length >= MAX_CHAIN_QUEUE) break;
      if (zombie === source || zombie.state !== 'DORMANT') continue;

      const dist = distance2D(zombie.x, zombie.z, x, z);
      if (dist < CHAIN_REACTION_RADIUS) {
        const alreadyQueued = this.chainQueue.some((q) => q.zombie === zombie);
        if (!alreadyQueued) {
          this.chainQueue.push({
            zombie,
            timer: CHAIN_REACTION_DELAY + dist * 0.05,
          });
        }
      }
    }
  }

  /** Rotation-aware car vs zombie collision using OBB (oriented bounding box).
   *  Pushes zombies OUT of the car and returns true only on fresh impacts. */
  checkCarContact(
    carX: number,
    carZ: number,
    carRotation: number,
    carHalfW: number,
    carHalfL: number
  ): boolean {
    let freshHit = false;
    const cos = Math.cos(-carRotation);
    const sin = Math.sin(-carRotation);
    // Inverse rotation for pushing zombie back to world space
    const cosR = Math.cos(carRotation);
    const sinR = Math.sin(carRotation);

    for (const zombie of this.zombies) {
      // Transform zombie position into car-local space
      const dx = zombie.x - carX;
      const dz = zombie.z - carZ;
      const localX = dx * cos - dz * sin;
      const localZ = dx * sin + dz * cos;

      // Check against car's local AABB (zombie is ~0.4 unit radius)
      const zombieR = 0.4;
      const overlapX = carHalfW + zombieR - Math.abs(localX);
      const overlapZ = carHalfL + zombieR - Math.abs(localZ);

      if (overlapX > 0 && overlapZ > 0) {
        // Push zombie out of car along the axis of least overlap
        let pushLocalX = 0;
        let pushLocalZ = 0;
        if (overlapX < overlapZ) {
          pushLocalX = (localX > 0 ? 1 : -1) * (overlapX + 1.5);
        } else {
          pushLocalZ = (localZ > 0 ? 1 : -1) * (overlapZ + 1.5);
        }

        // Transform push back to world space and apply
        zombie.x += pushLocalX * cosR - pushLocalZ * sinR;
        zombie.z += pushLocalX * sinR + pushLocalZ * cosR;
        zombie.mesh.position.set(zombie.x, zombie.mesh.position.y, zombie.z);

        zombie.wake(carX, carZ);
        this.triggerChainReaction(zombie.x, zombie.z, zombie);

        // Only count as a "fresh hit" if this zombie wasn't already hit recently
        if (!zombie.hitCooldown || zombie.hitCooldown <= 0) {
          freshHit = true;
          zombie.hitCooldown = 1.0; // 1 second cooldown before same zombie can trigger effects again
        }
      }
    }
    return freshHit;
  }

  countChasingNear(x: number, z: number, radius: number): number {
    let count = 0;
    for (const zombie of this.zombies) {
      if (!zombie.isChasing()) continue;
      if (distance2D(zombie.x, zombie.z, x, z) < radius) {
        count++;
      }
    }
    return count;
  }
}
