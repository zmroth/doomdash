import * as THREE from 'three';
import {
  FOG_COLOR,
  FOG_NEAR,
  FOG_FAR,
  WORLD_SIZE,
  ROAD_WIDTH,
  SWARM_KILL_COUNT,
  SWARM_KILL_RADIUS,
} from './config.ts';
import { generateCity, type CityData } from './world/CityGenerator.ts';
import { generateMountainLevel, type MountainData } from './world/MountainLevelGenerator.ts';
import { generateBeachLevel, type BeachData } from './world/BeachLevelGenerator.ts';
import { updateStreetlights, resetStreetlightCount } from './world/Streetlight.ts';
import { LevelManager, type LevelType } from './systems/LevelManager.ts';
import { TrickSystem } from './systems/TrickSystem.ts';
import { PowerUpSystem } from './systems/PowerUpSystem.ts';
import { DriftTrailSystem } from './graphics/DriftTrailSystem.ts';
import { RainSystem } from './graphics/RainSystem.ts';
import { gamepadController } from './input/GamepadController.ts';
import type { PowerUpType } from './config.ts';
import { disposeBuildingTextures } from './world/Building.ts';
import { PlayerCar } from './entities/PlayerCar.ts';
import { ZombieManager } from './entities/ZombieManager.ts';
import { NoiseSystem } from './systems/NoiseSystem.ts';
import { CollisionSystem } from './systems/CollisionSystem.ts';
import { DeliverySystem } from './systems/DeliverySystem.ts';
import { CameraController } from './graphics/CameraController.ts';
import { PostProcessing } from './graphics/PostProcessing.ts';
import { Effects } from './graphics/Effects.ts';
import { HUD } from './ui/HUD.ts';
import { Minimap } from './ui/Minimap.ts';
import { GPSArrow } from './ui/GPSArrow.ts';
import { RivalDriver } from './entities/RivalDriver.ts';
import { getRandomMessage } from './ui/Notifications.ts';
import { createSkyDome, updateSkyDome } from './graphics/SkyDome.ts';
import { AudioManager } from './audio/AudioManager.ts';
import { distance2D } from './utils/math.ts';

const RIVAL_NOISE_RADIUS = 25;

export type GameState = 'TITLE' | 'PLAYING' | 'GAME_OVER' | 'WIN';
export type GameOverReason = 'zombies' | 'deactivated' | 'destroyed';

export class Game {
  // Three.js core
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  // Systems
  private cameraController: CameraController;
  private postProcessing: PostProcessing;
  private effects: Effects;
  private noiseSystem!: NoiseSystem;
  private collisionSystem!: CollisionSystem;
  private deliverySystem!: DeliverySystem;
  private trickSystem!: TrickSystem;
  private powerUpSystem!: PowerUpSystem;
  private driftTrailSystem!: DriftTrailSystem;
  private rainSystem!: RainSystem;

  // Entities
  private player!: PlayerCar;
  private zombieManager!: ZombieManager;
  private rivalDriver!: RivalDriver;

  // Minimap + GPS Arrow
  private minimap!: Minimap;
  private gpsArrow!: GPSArrow;

  // Sky
  private skyDome!: THREE.Group;

  // World
  private city!: CityData;
  private mountain!: MountainData;
  private beach!: BeachData;
  private currentLevelType: LevelType = 'city';

  // Level Manager
  private levelManager: LevelManager;

  // UI
  private hud: HUD;

  // Audio
  private audio = new AudioManager();

  // State
  state: GameState = 'TITLE';
  private gameOverReason: GameOverReason = 'zombies';
  private time = 0;
  private deathTimer = 0;
  private lastTime = 0;
  private notificationTimer = 0;
  private lastNotifCategory = '';
  private nearMissCooldown = 0;
  private lastDeliveryState = '';
  private lastChasingCount = 0;
  private hornWasActive = false;
  private collisionCooldown = 0;
  private hintTimers: number[] = [];
  private hintsShown = false;

  constructor(canvas: HTMLCanvasElement) {
    // Level Manager
    this.levelManager = new LevelManager();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = false;
    // Use sRGB for proper color rendering
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Scene - fog color will be set on level generation
    this.scene = new THREE.Scene();

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.5,
      250
    );

    // ── LIGHTING ──
    // Dark, atmospheric lighting for moody night driving

    // Ambient - bright enough to see everything
    const ambient = new THREE.AmbientLight(0x445566, 3.0);
    this.scene.add(ambient);

    // Hemisphere - cooler tones for night
    const hemi = new THREE.HemisphereLight(0x556677, 0x1a1a2e, 1.0);
    this.scene.add(hemi);

    // Directional "moonlight" - warmer accent
    const moon = new THREE.DirectionalLight(0xffaa77, 0.8);
    moon.position.set(50, 100, 30);
    this.scene.add(moon);

    // Graphics
    this.cameraController = new CameraController(this.camera);
    this.postProcessing = new PostProcessing(this.renderer);
    this.effects = new Effects(this.scene);

    // HUD
    this.hud = new HUD(
      () => this.startGame(),
      () => this.restartGame()
    );

    // Window resize
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.postProcessing.resize(window.innerWidth, window.innerHeight);
    });

    // Show title
    this.hud.showTitle();

    // Listen for level select event from HUD
    document.addEventListener('showLevelSelect', () => {
      this.showLevelSelect();
    });
  }

  private startGame(): void {
    this.state = 'PLAYING';
    this.time = 0;
    this.deathTimer = 0;
    this.lastChasingCount = 0;
    this.hornWasActive = false;
    this.collisionCooldown = 0;

    // Init audio (requires user gesture - startGame is called from button click)
    this.audio.init();
    this.audio.resume();

    // Clear scene - keep lights
    for (const child of [...this.scene.children]) {
      if (
        child instanceof THREE.AmbientLight ||
        child instanceof THREE.HemisphereLight ||
        child instanceof THREE.DirectionalLight
      ) {
        continue;
      }
      this.scene.remove(child);
    }

    // Sky dome
    this.skyDome = createSkyDome(this.scene);

    // Generate world based on selected level
    disposeBuildingTextures();
    resetStreetlightCount();

    this.currentLevelType = this.levelManager.getCurrentLevel();
    const seed = Math.floor(Math.random() * 10000);

    switch (this.currentLevelType) {
      case 'beach':
        // Beach environment - sandy colors with ocean blue
        const beachFogColor = 0xc4a77d;
        this.renderer.setClearColor(beachFogColor);
        this.scene.fog = new THREE.Fog(beachFogColor, FOG_NEAR, FOG_FAR + 50);
        this.scene.background = new THREE.Color(beachFogColor);

        this.beach = generateBeachLevel(this.scene, seed);
        this.city = this.beach as unknown as CityData;
        break;

      case 'mountain':
        // Mountain environment - misty blue-gray fog
        const mountainFogColor = 0x8090a0;
        this.renderer.setClearColor(mountainFogColor);
        this.scene.fog = new THREE.Fog(mountainFogColor, FOG_NEAR, FOG_FAR);
        this.scene.background = new THREE.Color(mountainFogColor);

        this.mountain = generateMountainLevel(this.scene, seed);
        this.city = this.mountain as unknown as CityData;
        break;

      case 'city':
      default:
        // City environment - dark night fog
        this.renderer.setClearColor(FOG_COLOR);
        this.scene.fog = new THREE.Fog(FOG_COLOR, FOG_NEAR, FOG_FAR);
        this.scene.background = new THREE.Color(FOG_COLOR);
        this.city = generateCity(this.scene, seed);
        break;
    }

    // Player
    this.player = new PlayerCar(this.scene);

    // Zombies
    this.zombieManager = new ZombieManager(this.scene, this.city);

    // Rival driver
    this.rivalDriver = new RivalDriver(this.scene);

    // Systems
    this.noiseSystem = new NoiseSystem();
    this.collisionSystem = new CollisionSystem(this.city);
    this.deliverySystem = new DeliverySystem(this.city, this.hud);
    this.trickSystem = new TrickSystem(this.hud);
    this.powerUpSystem = new PowerUpSystem(this.scene);
    this.driftTrailSystem = new DriftTrailSystem(this.scene);
    this.rainSystem = new RainSystem(this.scene);
    
    // Make streets wet
    this.rainSystem.makeRoadWet(this.city.roads.roadMeshes || []);
    
    // Power-up collection callback
    this.powerUpSystem.setOnCollect((type) => {
      this.onPowerUpCollected(type);
    });

    // Minimap + GPS Arrow
    this.minimap = new Minimap(this.city);
    this.gpsArrow = new GPSArrow(this.scene);

    // Effects
    this.effects.initRain(this.player.getPosition());

    // HUD
    this.hud.showPlaying();
    this.deliverySystem.startOrderSelection();

    // First-play contextual hints
    if (!this.hintsShown) {
      this.hintsShown = true;
      this.hintTimers.forEach(clearTimeout);
      this.hintTimers = [
        window.setTimeout(() => {
          this.hud.addNotification('TIP: Follow the GPS arrow above your car to find your destination.');
        }, 8000),
        window.setTimeout(() => {
          this.hud.addNotification('TIP: Drive slower near the figures in the road. Noise wakes them.');
        }, 20000),
        window.setTimeout(() => {
          this.hud.addNotification('TIP: If 3+ zombies surround you, it\'s game over. Stay quiet.');
        }, 40000),
      ];
    }
  }

  private restartGame(): void {
    // Clean up all timers
    this.hintTimers.forEach(clearTimeout);
    this.hintTimers = [];

    // Dispose effects
    this.effects.dispose();
    this.minimap?.dispose();
    this.gpsArrow?.dispose();
    this.driftTrailSystem?.clear();
    this.rainSystem?.dispose();

    // Remove and re-create effects
    this.effects = new Effects(this.scene);

    this.startGame();
  }

  dispose(): void {
    // Clean up all resources to prevent memory leaks
    this.hintTimers.forEach(clearTimeout);
    this.hintTimers = [];

    this.effects?.dispose();
    this.minimap?.dispose();
    this.gpsArrow?.dispose();

    // Dispose renderer
    this.renderer.dispose();

    // Clear scene
    while (this.scene.children.length > 0) {
      const child = this.scene.children[0];
      this.scene.remove(child);
      if ((child as THREE.Mesh).geometry) {
        (child as THREE.Mesh).geometry.dispose();
      }
      if ((child as THREE.Mesh).material) {
        const mat = (child as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach(m => m.dispose());
        } else {
          mat.dispose();
        }
      }
    }
  }

  private gameOver(reason: GameOverReason): void {
    this.state = 'GAME_OVER';
    this.gameOverReason = reason;
    this.hud.showGameOver(reason, this.deliverySystem.getEarnings());
  }

  private win(): void {
    this.state = 'WIN';

    // Track level completion
    const earnings = this.deliverySystem.getEarnings();
    const deliveries = this.deliverySystem.getDeliveriesCompleted();
    this.levelManager.completeLevel(earnings, deliveries);

    // Check if next level unlocked
    const nextLevel = this.levelManager.getNextLevel();
    const totalEarnings = this.levelManager.getTotalEarnings();

    this.hud.showWin(
      earnings,
      deliveries,
      this.deliverySystem.getStars(),
      nextLevel,
      totalEarnings
    );
  }

  // Level selection
  showLevelSelect(): void {
    this.state = 'TITLE';
    const levels = this.levelManager.getLevels();
    this.hud.showLevelSelect(levels, (levelType: LevelType) => {
      if (this.levelManager.setCurrentLevel(levelType)) {
        this.startGame();
      }
    });
  }

  getLevelManager(): LevelManager {
    return this.levelManager;
  }

  private updateControllerIndicator(): void {
    const indicator = document.getElementById('controller-indicator');
    if (!indicator) return;
    
    if (gamepadController.isConnected()) {
      const name = gamepadController.getControllerName();
      const shortName = name ? name.split('(')[0].trim().substring(0, 15) : 'Controller';
      indicator.innerHTML = `🎮 ${shortName}`;
      indicator.classList.add('connected');
    } else {
      indicator.innerHTML = '🎮 Keyboard';
      indicator.classList.remove('connected');
    }
  }

  private onPowerUpCollected(type: PowerUpType): void {
    switch (type) {
      case 'SPEED_BOOST':
        this.hud.showPopup('SPEED BOOST!', '#ffcc00');
        this.player.physics.speed *= 1.5;
        break;
      case 'NOISE_DAMPENER':
        this.hud.showPopup('STEALTH MODE!', '#4488ff');
        // Reduce noise radius temporarily - implemented in noise calculation
        break;
      case 'REPAIR_KIT':
        this.hud.showPopup('REPAIRED!', '#00ff66');
        this.player.physics.damage = Math.max(0, this.player.physics.damage - 0.5);
        break;
      case 'TIME_BONUS':
        this.hud.showPopup('+15 SECONDS!', '#00e5ff');
        // Add time to current delivery if active
        break;
    }
  }

  update(timestamp: number): void {
    let dt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
    this.lastTime = timestamp;
    this.time += dt;

    if (this.state !== 'PLAYING') {
      this.postProcessing.render(this.scene, this.camera, this.time);
      return;
    }

    // Player
    this.player.update(dt);

    // Clamp player to world bounds
    const margin = ROAD_WIDTH;
    this.player.physics.x = Math.max(margin, Math.min(WORLD_SIZE - margin, this.player.physics.x));
    this.player.physics.z = Math.max(margin, Math.min(WORLD_SIZE - margin, this.player.physics.z));

    // Update trick system (drifts, air time, combos)
    this.trickSystem.update(
      dt,
      this.player.physics.getAbsSpeed(),
      this.player.physics.driftAmount,
      this.player.physics.x,
      this.player.physics.y || 0,
      this.player.physics.z
    );

    // Update drift trails
    this.driftTrailSystem.update(
      dt,
      this.player.physics.x,
      this.player.physics.y || 0,
      this.player.physics.z,
      this.player.physics.rotation,
      this.player.physics.driftAmount,
      this.player.physics.getAbsSpeed()
    );

    // Update rain
    this.rainSystem.update(dt, this.player.physics.x, this.player.physics.z);

    // Apply accumulated time bonuses from tricks
    const timeBonus = this.trickSystem.getAndClearPendingTimeBonus();
    if (timeBonus > 0) {
      this.deliverySystem.addTimeBonus(timeBonus);
    }

    // Update power-up system
    this.powerUpSystem.update(dt, this.player.physics.x, this.player.physics.z, this.time);

    // Rush mode effects when time is low
    if (this.deliverySystem.isTimeLow()) {
      this.cameraController.shake(0.3 + Math.sin(this.time * 20) * 0.2, 0.95, 'rumble');
    }

    // Horde event effects
    if (this.zombieManager.isHordeActive()) {
      this.cameraController.shake(0.4 + Math.sin(this.time * 15) * 0.3, 0.98, 'rumble');
      const hordeProgress = this.zombieManager.getHordeProgress();
      if (Math.floor(this.time) % 5 === 0 && Math.random() < 0.3) {
        this.hud.showPopup('HORDE INCOMING!', '#ff0000');
      }
    }

    // Update controller status indicator
    this.updateControllerIndicator();

    // Apply slow-mo time scale to dt
    const timeScale = this.cameraController.getTimeScale();
    dt *= timeScale;

    // Noise
    const noise = this.noiseSystem.calculateNoise(
      this.player.physics.getAbsSpeed(),
      this.player.physics.brakeIntensity,
      false,
      this.player.isHonking()
    );

    // Noise ring visualization
    this.effects.updateNoiseRing(
      this.player.physics.x,
      this.player.physics.z,
      noise.level,
      noise.radius
    );

    // Collisions (1.5s cooldown to prevent spam)
    this.collisionCooldown -= dt;
    const collisionHappened = this.collisionSystem.checkCarCollisions(
      this.player.physics,
      this.zombieManager
    );
    if (collisionHappened && this.collisionCooldown <= 0) {
      this.collisionCooldown = 1.5;
      this.cameraController.shake(0.5, 0.9, 'impact');
      this.noiseSystem.triggerCollisionNoise();
      this.audio.playCollision();
      this.effects.spawnSparks(this.player.getPosition());
      this.trickSystem.onCollision(); // Break combo on collision
      this.deliverySystem.onCollisionPenalty(); // Lose time on collision
      gamepadController.rumble(0.8, 300); // Rumble controller on collision
    }

    // Car destroyed check
    if (this.player.physics.isDestroyed()) {
      this.audio.playDeathSting();
      this.gameOver('destroyed');
      return;
    }

    // Wake zombies from noise
    this.zombieManager.checkNoiseWake(
      this.player.physics.x,
      this.player.physics.z,
      noise.radius
    );

    // Update zombies
    this.zombieManager.update(
      this.player.physics.x,
      this.player.physics.z,
      dt
    );

    // Swarm check
    const chasingNearby = this.zombieManager.countChasingNear(
      this.player.physics.x,
      this.player.physics.z,
      SWARM_KILL_RADIUS
    );

    this.effects.setDanger(chasingNearby >= 2);

    // Zombie groan when new chasers appear
    if (chasingNearby > this.lastChasingCount && chasingNearby > 0) {
      this.audio.playZombieGroan();
    }
    this.lastChasingCount = chasingNearby;

    if (chasingNearby >= SWARM_KILL_COUNT) {
      this.deathTimer += dt;
      this.cameraController.shake(this.deathTimer * 2);
      if (this.deathTimer >= 3) {
        this.audio.playDeathSting();
        this.gameOver('zombies');
        return;
      }
    } else {
      this.deathTimer = 0;
    }

    // Delivery system
    this.deliverySystem.update(
      this.player.physics.x,
      this.player.physics.z,
      dt
    );

    if (this.deliverySystem.isDeactivated()) {
      this.audio.playFail();
      this.gameOver('deactivated');
      return;
    }

    if (this.deliverySystem.isVipComplete()) {
      this.audio.playDelivery();
      this.win();
      return;
    }

    // GPS Arrow - point toward current delivery target
    const target = this.deliverySystem.getCurrentTarget();
    if (target) {
      this.gpsArrow.setTarget(target.x, target.z, target.phase);
    } else {
      this.gpsArrow.clearTarget();
    }
    this.gpsArrow.update(this.player.physics.x, this.player.physics.z, this.player.physics.rotation, dt);

    // Near-miss detection - Crazy Taxi style + trick system + slow-mo
    this.nearMissCooldown -= dt;
    if (this.zombieManager.lastNearMissCount > 0 && this.nearMissCooldown <= 0) {
      const count = this.zombieManager.lastNearMissCount;
      this.trickSystem.onNearMiss(count); // Add trick points
      
      // Trigger slow-mo on big near-misses
      if (count >= 2 && !this.cameraController.isSlowMoActive()) {
        this.cameraController.triggerSlowMo(0.8, 0.4); // 0.8s at 40% speed
      }
      
      // Rumble controller on near-miss (light rumble)
      gamepadController.rumble(0.3 * count, 150);
      
      this.nearMissCooldown = 3; // don't spam
    }

    // Horn audio
    const honking = this.player.isHonking();
    if (honking && !this.hornWasActive) {
      this.audio.playHorn();
    }
    this.hornWasActive = honking;

    // Delivery state change popups + audio
    const currentDeliveryState = this.deliverySystem.getState();
    if (currentDeliveryState !== this.lastDeliveryState) {
      if (currentDeliveryState === 'DELIVERING' && this.lastDeliveryState === 'PICKING_UP') {
        this.hud.showPopup('PICKED UP!', '#00ff66', 'Now deliver it!');
        this.audio.playPickup();
        this.effects.screenFlash('#00ff66');
      }
      if (currentDeliveryState === 'IDLE' && this.lastDeliveryState === 'DELIVERING') {
        this.audio.playDelivery();
        this.effects.screenFlash('#ffaa00');
        // Escalation: spawn more zombies after each delivery
        const waveSize = 5 + this.deliverySystem.getDeliveriesCompleted() * 2;
        this.zombieManager.spawnWave(
          Math.min(waveSize, 15),
          this.player.physics.x,
          this.player.physics.z
        );
        // Award trick bonus
        const trickBonus = this.trickSystem.getDeliveryBonus();
        if (trickBonus > 0) {
          this.hud.showPopup(`STYLE BONUS: $${trickBonus}`, '#ff00ff');
        }
        // Slow-mo celebration on big combo deliveries
        if (this.trickSystem.getComboMultiplier() >= 3.0) {
          this.cameraController.triggerSlowMo(1.5, 0.3);
        }
      }
      if (currentDeliveryState === 'IDLE' && this.lastDeliveryState === 'FAILED') {
        this.audio.playFail();
      }
      this.lastDeliveryState = currentDeliveryState;
    }

    // Camera
    this.cameraController.update(
      this.player.getPosition(),
      this.player.physics.rotation,
      this.player.physics.getAbsSpeed(),
      dt
    );

    // Sky dome follows camera so it never clips
    this.skyDome.position.set(this.player.physics.x, 0, this.player.physics.z);
    updateSkyDome(this.skyDome, this.time);

    // Streetlights
    updateStreetlights(this.city.streetlights, this.time);

    // Rival driver
    this.rivalDriver.update(dt);
    if (this.rivalDriver.isActive()) {
      this.zombieManager.checkNoiseWake(
        this.rivalDriver.x,
        this.rivalDriver.z,
        RIVAL_NOISE_RADIUS
      );
    }

    // Noise system cooldown
    this.noiseSystem.update(dt);

    // Effects (sparks, rain)
    this.effects.updateAll(dt);
    this.effects.updateRain(this.player.getPosition(), dt);

    // Minimap
    this.minimap.update(
      this.player.physics.x,
      this.player.physics.z,
      this.player.physics.rotation,
      this.zombieManager.zombies,
      this.deliverySystem
    );

    // Engine audio + drift screech + speed effects
    const speed = this.player.physics.getAbsSpeed();
    this.audio.updateEngine(speed);
    this.audio.updateDrift(this.player.physics.driftAmount);
    this.effects.updateSpeedLines(speed, this.player.getPosition(), this.player.physics.rotation, dt);

    // Passive-aggressive notifications
    this.notificationTimer -= dt;
    if (this.notificationTimer <= 0) {
      this.notificationTimer = 25 + Math.random() * 35;
      let category: 'speed' | 'idle' | 'zombieNear' | 'generic' = 'generic';
      if (this.player.physics.getAbsSpeed() > 35) category = 'speed';
      else if (this.player.physics.getAbsSpeed() < 2) category = 'idle';
      else if (chasingNearby > 0) category = 'zombieNear';
      if (category !== this.lastNotifCategory || category === 'generic') {
        this.hud.addNotification(getRandomMessage(category));
        this.audio.playNotification();
        this.lastNotifCategory = category;
      }
    }

    // HUD updates
    this.hud.updateNoise(noise.level);
    this.hud.updateSpeed(this.player.physics.getAbsSpeed());
    this.hud.updateDamage(this.player.physics.damage);

    // Render
    this.postProcessing.render(this.scene, this.camera, this.time);
  }

  start(): void {
    this.lastTime = performance.now();
    const loop = (timestamp: number) => {
      this.update(timestamp);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
