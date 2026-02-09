import * as THREE from 'three';
import { CarPhysics } from './CarPhysics.ts';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import { CAR_WIDTH, CAR_LENGTH, CAR_HEIGHT } from '../config.ts';

export class PlayerCar {
  mesh: THREE.Group;
  physics: CarPhysics;
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;

  // Input state - track individual key codes to handle WASD + Arrow overlap
  private pressedKeys = new Set<string>();

  private tailLightMat: THREE.MeshLambertMaterial;
  private wheels: THREE.Mesh[] = [];

  // Damage visuals
  private hoodMesh: THREE.Mesh;
  private bodyMesh: THREE.Mesh;
  private bodyMat: THREE.MeshLambertMaterial;
  private smokeParticles: THREE.Points;
  private smokeGeo: THREE.BufferGeometry;
  private smokeData: { x: number; y: number; z: number; life: number; vy: number }[] = [];
  private maxSmoke = 20;
  private lastDamage = 0;

  // Bumper pieces that fall off
  private frontBumper: THREE.Mesh;
  private bumperDetached = false;

  // Tire smoke
  private tireSmoke: THREE.Points;
  private tireSmokeGeo: THREE.BufferGeometry;
  private tireSmokeParticles: { x: number; y: number; z: number; life: number; vx: number; vz: number }[] = [];
  private maxSmokeParticles = 30;
  private smokeSpawnAccum = 0;
  private tireSmokeSpawnAccum = 0;

  constructor(private scene: THREE.Scene) {
    this.physics = new CarPhysics();
    this.mesh = new THREE.Group();

    // Car body - main chassis
    const bodyGeo = new THREE.BoxGeometry(CAR_WIDTH, CAR_HEIGHT * 0.6, CAR_LENGTH);
    this.bodyMat = new THREE.MeshLambertMaterial({
      color: 0x4466aa,
      emissive: 0x4466aa,
      emissiveIntensity: 0.1,
      flatShading: true,
    });
    this.bodyMesh = new THREE.Mesh(bodyGeo, this.bodyMat);
    this.bodyMesh.position.y = CAR_HEIGHT * 0.3;
    this.mesh.add(this.bodyMesh);

    // Cabin - darker blue with windshield suggestion
    const cabinGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.85, CAR_HEIGHT * 0.4, CAR_LENGTH * 0.45);
    const cabinMat = createPS1Material(0x334466, 0.05);
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, CAR_HEIGHT * 0.7, -CAR_LENGTH * 0.05);
    this.mesh.add(cabin);

    // Windshield - slightly reflective dark blue
    const windshieldGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.8, CAR_HEIGHT * 0.35, 0.08);
    const windshieldMat = createPS1Material(0x223355, 0.3);
    const windshield = new THREE.Mesh(windshieldGeo, windshieldMat);
    windshield.position.set(0, CAR_HEIGHT * 0.72, CAR_LENGTH * 0.17);
    windshield.rotation.x = 0.25; // slight angle
    this.mesh.add(windshield);

    // Hood - separate piece that tilts up when damaged
    const hoodGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.95, 0.08, CAR_LENGTH * 0.28);
    const hoodMat = createPS1Material(0x4466aa, 0.1);
    this.hoodMesh = new THREE.Mesh(hoodGeo, hoodMat);
    this.hoodMesh.position.set(0, CAR_HEIGHT * 0.6, CAR_LENGTH * 0.3);
    this.mesh.add(this.hoodMesh);

    // Front bumper - detaches at high damage
    const bumperGeo = new THREE.BoxGeometry(CAR_WIDTH * 1.05, CAR_HEIGHT * 0.2, 0.3);
    const bumperMat = createPS1Material(0x333344, 0.05);
    this.frontBumper = new THREE.Mesh(bumperGeo, bumperMat);
    this.frontBumper.position.set(0, CAR_HEIGHT * 0.1, CAR_LENGTH / 2 + 0.1);
    this.mesh.add(this.frontBumper);

    // Rear bumper
    const rearBumperGeo = new THREE.BoxGeometry(CAR_WIDTH * 1.05, CAR_HEIGHT * 0.2, 0.3);
    const rearBumper = new THREE.Mesh(rearBumperGeo, bumperMat);
    rearBumper.position.set(0, CAR_HEIGHT * 0.1, -CAR_LENGTH / 2 - 0.1);
    this.mesh.add(rearBumper);

    // Side skirts
    for (const side of [-1, 1]) {
      const skirtGeo = new THREE.BoxGeometry(0.1, CAR_HEIGHT * 0.15, CAR_LENGTH * 0.7);
      const skirt = new THREE.Mesh(skirtGeo, bumperMat);
      skirt.position.set(side * (CAR_WIDTH / 2 + 0.05), CAR_HEIGHT * 0.08, 0);
      this.mesh.add(skirt);
    }

    // Headlight meshes (bright emissive)
    const hlGeo = new THREE.BoxGeometry(0.35, 0.25, 0.12);
    const hlMat = createPS1Material(0xffffcc, 3.0);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(hlGeo, hlMat);
      hl.position.set(side * CAR_WIDTH * 0.35, CAR_HEIGHT * 0.35, CAR_LENGTH / 2 + 0.05);
      this.mesh.add(hl);
    }

    // SpotLights for headlights - bright, illuminate the road
    this.headlightLeft = new THREE.SpotLight(0xffffdd, 20, 90, Math.PI / 3.2, 0.3, 1.2);
    this.headlightLeft.position.set(-CAR_WIDTH * 0.35, CAR_HEIGHT * 0.35, CAR_LENGTH / 2);
    this.headlightLeft.target.position.set(-CAR_WIDTH * 0.1, -1, CAR_LENGTH / 2 + 50);
    this.mesh.add(this.headlightLeft);
    this.mesh.add(this.headlightLeft.target);

    this.headlightRight = new THREE.SpotLight(0xffffdd, 20, 90, Math.PI / 3.2, 0.3, 1.2);
    this.headlightRight.position.set(CAR_WIDTH * 0.35, CAR_HEIGHT * 0.35, CAR_LENGTH / 2);
    this.headlightRight.target.position.set(CAR_WIDTH * 0.1, -1, CAR_LENGTH / 2 + 50);
    this.mesh.add(this.headlightRight);
    this.mesh.add(this.headlightRight.target);

    // Tail lights
    this.tailLightMat = createPS1Material(0xff0000, 0.5);
    for (const side of [-1, 1]) {
      const tlGeo = new THREE.BoxGeometry(0.35, 0.2, 0.1);
      const tl = new THREE.Mesh(tlGeo, this.tailLightMat);
      tl.position.set(side * CAR_WIDTH * 0.35, CAR_HEIGHT * 0.35, -CAR_LENGTH / 2 - 0.05);
      this.mesh.add(tl);
    }

    // Wheels - stored for animation
    const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.3, 6);
    const wheelMat = createPS1Material(0x222222);
    const hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.32, 6);
    const hubMat = createPS1Material(0x666666, 0.1);
    const wheelPositions = [
      [-CAR_WIDTH / 2 - 0.1, 0.35, CAR_LENGTH * 0.3],
      [CAR_WIDTH / 2 + 0.1, 0.35, CAR_LENGTH * 0.3],
      [-CAR_WIDTH / 2 - 0.1, 0.35, -CAR_LENGTH * 0.3],
      [CAR_WIDTH / 2 + 0.1, 0.35, -CAR_LENGTH * 0.3],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const wheelGroup = new THREE.Group();
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheelGroup.add(wheel);
      // Hub cap
      const hub = new THREE.Mesh(hubGeo, hubMat);
      hub.rotation.z = Math.PI / 2;
      wheelGroup.add(hub);
      wheelGroup.position.set(wx, wy, wz);
      this.mesh.add(wheelGroup);
      this.wheels.push(wheelGroup as unknown as THREE.Mesh);
    }

    // Delivery bag on roof - bright orange/red
    const bagGeo = new THREE.BoxGeometry(1.2, 0.8, 1.0);
    const bagMat = createPS1Material(0xff4400, 0.5);
    const bag = new THREE.Mesh(bagGeo, bagMat);
    bag.position.set(0, CAR_HEIGHT + 0.1, -CAR_LENGTH * 0.05);
    this.mesh.add(bag);

    // DOOMDASH logo on bag (tiny bright text placeholder)
    const logoGeo = new THREE.BoxGeometry(0.8, 0.05, 0.5);
    const logoMat = createPS1Material(0xffffff, 1.5);
    const logo = new THREE.Mesh(logoGeo, logoMat);
    logo.position.set(0, CAR_HEIGHT + 0.55, -CAR_LENGTH * 0.05);
    this.mesh.add(logo);

    scene.add(this.mesh);

    // Engine smoke particles (in world space) - appears when damaged
    const smokePositions = new Float32Array(this.maxSmoke * 3);
    this.smokeGeo = new THREE.BufferGeometry();
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));
    const smokeMat = new THREE.PointsMaterial({
      color: 0x444444,
      size: 1.2,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.smokeParticles = new THREE.Points(this.smokeGeo, smokeMat);
    scene.add(this.smokeParticles);

    // Tire smoke particles (in world space)
    const tireSmokePositions = new Float32Array(this.maxSmokeParticles * 3);
    this.tireSmokeGeo = new THREE.BufferGeometry();
    this.tireSmokeGeo.setAttribute('position', new THREE.BufferAttribute(tireSmokePositions, 3));
    const tireSmokeMat = new THREE.PointsMaterial({
      color: 0x888888,
      size: 0.6,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    this.tireSmoke = new THREE.Points(this.tireSmokeGeo, tireSmokeMat);
    scene.add(this.tireSmoke);

    // Spawn at road intersection
    this.physics.x = 80;
    this.physics.z = 80;

    // Input listeners
    window.addEventListener('keydown', (e) => this.onKey(e.code, true));
    window.addEventListener('keyup', (e) => this.onKey(e.code, false));
  }

  private onKey(code: string, down: boolean): void {
    if (down) {
      this.pressedKeys.add(code);
    } else {
      this.pressedKeys.delete(code);
    }
  }

  private keyActive(...codes: string[]): boolean {
    return codes.some((c) => this.pressedKeys.has(c));
  }

  update(dt: number): void {
    const forward = this.keyActive('KeyW', 'ArrowUp');
    const backward = this.keyActive('KeyS', 'ArrowDown');
    const left = this.keyActive('KeyA', 'ArrowLeft');
    const right = this.keyActive('KeyD', 'ArrowRight');
    const braking = this.keyActive('ShiftLeft', 'ShiftRight');
    const handbrake = this.keyActive('Space');

    const accel = (forward ? 1 : 0) + (backward ? -1 : 0);
    const steer = (left ? 1 : 0) + (right ? -1 : 0);
    const brake = braking ? 1 : 0;

    this.physics.update(accel, steer, brake, handbrake, dt);

    // Sync mesh to physics
    this.mesh.position.set(this.physics.x, 0, this.physics.z);
    this.mesh.rotation.y = this.physics.rotation;

    // Brake lights - bright on brake OR handbrake
    this.tailLightMat.emissiveIntensity = (brake > 0 || handbrake) ? 3.0 : 0.5;

    // Wheel spin animation
    for (const wheel of this.wheels) {
      wheel.rotation.x = this.physics.wheelSpin;
    }

    // ── DAMAGE VISUALS ──
    const dmg = this.physics.damage;

    // Hood tilts up progressively with damage
    this.hoodMesh.rotation.x = dmg * 0.6; // up to ~35 degrees

    // Body color shifts from blue to dented dark
    const r = 0.27 + dmg * 0.15; // gets browner
    const g = 0.4 - dmg * 0.2;
    const b = 0.67 - dmg * 0.3;
    this.bodyMat.color.setRGB(r, g, b);

    // Headlights flicker when damaged
    if (dmg > 0.3) {
      const flicker = Math.sin(performance.now() * 0.02 * (1 + dmg * 5)) > 0 ? 1 : 0.3;
      const flickerIntensity = 20 * flicker;
      this.headlightLeft.intensity = flickerIntensity;
      // Right headlight dies first at high damage
      this.headlightRight.intensity = dmg > 0.6 ? flickerIntensity * 0.2 : flickerIntensity;
    } else {
      this.headlightLeft.intensity = 20;
      this.headlightRight.intensity = 20;
    }

    // Front bumper detaches at 70% damage
    if (dmg > 0.7 && !this.bumperDetached) {
      this.bumperDetached = true;
      this.frontBumper.position.y -= 0.3;
      this.frontBumper.position.z += 0.5;
      this.frontBumper.rotation.x = 0.4;
    }

    // Engine smoke when damaged > 40% - dt-based spawn rate
    if (dmg > 0.4) {
      this.smokeSpawnAccum += dt;
      const smokeInterval = 0.05 / dmg; // more damage = faster spawns
      while (this.smokeSpawnAccum >= smokeInterval) {
        this.smokeSpawnAccum -= smokeInterval;
        this.spawnEngineSmoke();
      }
    } else {
      this.smokeSpawnAccum = 0;
    }
    this.updateEngineSmoke(dt);

    this.lastDamage = dmg;

    // Tire smoke when drifting or handbraking at speed - dt-based spawn rate
    const shouldSmoke = (
      this.physics.driftAmount > 0.2 ||
      (brake > 0 && this.physics.getAbsSpeed() > 15) ||
      (handbrake && this.physics.getAbsSpeed() > 8)
    );
    if (shouldSmoke) {
      this.tireSmokeSpawnAccum += dt;
      const tireInterval = 0.05;
      while (this.tireSmokeSpawnAccum >= tireInterval) {
        this.tireSmokeSpawnAccum -= tireInterval;
        this.spawnTireSmoke();
      }
    } else {
      this.tireSmokeSpawnAccum = 0;
    }
    this.updateTireSmoke(dt);
  }

  private spawnEngineSmoke(): void {
    if (this.smokeData.length >= this.maxSmoke) return;

    // Spawn from hood area
    const sinR = Math.sin(this.physics.rotation);
    const cosR = Math.cos(this.physics.rotation);
    const hoodZ = CAR_LENGTH * 0.35;
    const worldX = this.physics.x + hoodZ * sinR + (Math.random() - 0.5) * 0.5;
    const worldZ = this.physics.z + hoodZ * cosR + (Math.random() - 0.5) * 0.5;

    this.smokeData.push({
      x: worldX,
      y: CAR_HEIGHT * 0.7,
      z: worldZ,
      life: 0.8 + Math.random() * 0.5,
      vy: 2 + Math.random() * 2,
    });
  }

  private updateEngineSmoke(dt: number): void {
    const positions = this.smokeGeo.attributes.position.array as Float32Array;

    for (let i = this.smokeData.length - 1; i >= 0; i--) {
      const p = this.smokeData[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.smokeData.splice(i, 1);
        continue;
      }
      p.y += p.vy * dt;
      p.x += (Math.random() - 0.5) * dt * 2;
      p.z += (Math.random() - 0.5) * dt * 2;
    }

    for (let i = 0; i < this.maxSmoke; i++) {
      if (i < this.smokeData.length) {
        positions[i * 3] = this.smokeData[i].x;
        positions[i * 3 + 1] = this.smokeData[i].y;
        positions[i * 3 + 2] = this.smokeData[i].z;
      } else {
        positions[i * 3 + 1] = -100;
      }
    }
    this.smokeGeo.attributes.position.needsUpdate = true;
  }

  private spawnTireSmoke(): void {
    if (this.tireSmokeParticles.length >= this.maxSmokeParticles) return;

    const sinR = Math.sin(this.physics.rotation);
    const cosR = Math.cos(this.physics.rotation);
    const rearZ = -CAR_LENGTH * 0.3;

    for (const side of [-1, 1]) {
      const localX = side * (CAR_WIDTH / 2);
      const worldX = this.physics.x + localX * cosR + rearZ * sinR;
      const worldZ = this.physics.z - localX * sinR + rearZ * cosR;

      if (this.tireSmokeParticles.length < this.maxSmokeParticles) {
        this.tireSmokeParticles.push({
          x: worldX + (Math.random() - 0.5) * 0.5,
          y: 0.2,
          z: worldZ + (Math.random() - 0.5) * 0.5,
          life: 0.5 + Math.random() * 0.3,
          vx: (Math.random() - 0.5) * 2,
          vz: (Math.random() - 0.5) * 2,
        });
      }
    }
  }

  private updateTireSmoke(dt: number): void {
    const positions = this.tireSmokeGeo.attributes.position.array as Float32Array;

    for (let i = this.tireSmokeParticles.length - 1; i >= 0; i--) {
      const p = this.tireSmokeParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.tireSmokeParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += 1.5 * dt;
      p.z += p.vz * dt;
    }

    for (let i = 0; i < this.maxSmokeParticles; i++) {
      if (i < this.tireSmokeParticles.length) {
        const p = this.tireSmokeParticles[i];
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
      } else {
        positions[i * 3 + 1] = -100;
      }
    }
    this.tireSmokeGeo.attributes.position.needsUpdate = true;

    const mat = this.tireSmoke.material as THREE.PointsMaterial;
    mat.opacity = this.tireSmokeParticles.length > 0 ? 0.35 : 0;
  }

  isHonking(): boolean {
    return this.keyActive('KeyH');
  }

  isHandbraking(): boolean {
    return this.keyActive('Space');
  }

  getPosition(): THREE.Vector3 {
    return this.mesh.position;
  }
}
