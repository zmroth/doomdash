import * as THREE from 'three';
import { POWERUP_MAX_ACTIVE, POWERUP_SPAWN_INTERVAL, POWERUP_COLLECT_RADIUS, POWERUP_FLOAT_HEIGHT, POWERUP_CONFIGS, type PowerUpType } from '../config.ts';

interface PowerUp {
  type: PowerUpType;
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  position: THREE.Vector3;
  active: boolean;
  collected: boolean;
  spawnTime: number;
}

interface ActiveEffect {
  type: PowerUpType;
  endTime: number;
}

export class PowerUpSystem {
  private powerUps: PowerUp[] = [];
  private activeEffects: Map<PowerUpType, number> = new Map();
  private spawnTimer = 0;
  private scene: THREE.Scene;
  private playerPos = new THREE.Vector3();
  private onCollectCallback?: (type: PowerUpType) => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  setOnCollect(callback: (type: PowerUpType) => void): void {
    this.onCollectCallback = callback;
  }

  update(dt: number, playerX: number, playerZ: number, gameTime: number): void {
    this.playerPos.set(playerX, 0, playerZ);

    // Spawn new power-ups
    this.spawnTimer += dt;
    if (this.spawnTimer >= POWERUP_SPAWN_INTERVAL && this.powerUps.length < POWERUP_MAX_ACTIVE) {
      this.spawnPowerUp(playerX, playerZ);
      this.spawnTimer = 0;
    }

    // Update existing power-ups
    for (const powerUp of this.powerUps) {
      if (powerUp.collected) continue;

      // Float animation
      const floatY = POWERUP_FLOAT_HEIGHT + Math.sin(gameTime * 3 + powerUp.spawnTime) * 0.3;
      powerUp.mesh.position.y = floatY;
      powerUp.light.position.y = floatY + 1;

      // Rotate
      powerUp.mesh.rotation.y += dt * 2;

      // Check collection
      const dist = this.playerPos.distanceTo(powerUp.position);
      if (dist < POWERUP_COLLECT_RADIUS) {
        this.collectPowerUp(powerUp);
      }
    }

    // Clean up collected power-ups
    this.powerUps = this.powerUps.filter(p => !p.collected);

    // Update active effects cooldowns
    const now = Date.now();
    for (const [type, endTime] of this.activeEffects.entries()) {
      if (now > endTime) {
        this.activeEffects.delete(type);
      }
    }
  }

  private spawnPowerUp(playerX: number, playerZ: number): void {
    const types: PowerUpType[] = ['SPEED_BOOST', 'NOISE_DAMPENER', 'REPAIR_KIT', 'TIME_BONUS'];
    const type = types[Math.floor(Math.random() * types.length)];
    const config = POWERUP_CONFIGS[type];

    // Spawn within reasonable distance of player
    const angle = Math.random() * Math.PI * 2;
    const dist = 20 + Math.random() * 30;
    const x = playerX + Math.cos(angle) * dist;
    const z = playerZ + Math.sin(angle) * dist;

    // Create mesh based on type
    const geometry = new THREE.OctahedronGeometry(0.8, 0);
    const material = new THREE.MeshBasicMaterial({
      color: config.color,
      transparent: true,
      opacity: 0.9,
      wireframe: true,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, POWERUP_FLOAT_HEIGHT, z);

    // Inner core
    const coreGeometry = new THREE.OctahedronGeometry(0.4, 0);
    const coreMaterial = new THREE.MeshBasicMaterial({ color: config.color });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    mesh.add(core);

    // Glow light
    const light = new THREE.PointLight(config.color, 2, 8);
    light.position.set(x, POWERUP_FLOAT_HEIGHT + 1, z);
    this.scene.add(light);
    this.scene.add(mesh);

    const powerUp: PowerUp = {
      type,
      mesh,
      light,
      position: new THREE.Vector3(x, 0, z),
      active: true,
      collected: false,
      spawnTime: Date.now(),
    };

    this.powerUps.push(powerUp);
  }

  private collectPowerUp(powerUp: PowerUp): void {
    powerUp.collected = true;
    this.scene.remove(powerUp.mesh);
    this.scene.remove(powerUp.light);

    const config = POWERUP_CONFIGS[powerUp.type];

    // Apply effect
    if (powerUp.type === 'TIME_BONUS') {
      // Instant effect - handled by callback
    } else {
      // Duration-based effect
      const endTime = Date.now() + config.duration * 1000;
      this.activeEffects.set(powerUp.type, endTime);
    }

    this.onCollectCallback?.(powerUp.type);
  }

  isEffectActive(type: PowerUpType): boolean {
    return this.activeEffects.has(type);
  }

  getEffectTimeRemaining(type: PowerUpType): number {
    const endTime = this.activeEffects.get(type);
    if (!endTime) return 0;
    return Math.max(0, (endTime - Date.now()) / 1000);
  }

  getActiveEffects(): { type: PowerUpType; remaining: number }[] {
    const result: { type: PowerUpType; remaining: number }[] = [];
    for (const [type, endTime] of this.activeEffects.entries()) {
      result.push({ type, remaining: (endTime - Date.now()) / 1000 });
    }
    return result;
  }

  dispose(): void {
    for (const powerUp of this.powerUps) {
      this.scene.remove(powerUp.mesh);
      this.scene.remove(powerUp.light);
    }
    this.powerUps = [];
    this.activeEffects.clear();
  }
}
