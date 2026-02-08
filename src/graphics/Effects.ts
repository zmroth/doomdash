import * as THREE from 'three';
import { MAX_NOISE_RADIUS } from '../config.ts';

interface SparkParticle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
}

export class Effects {
  private rainParticles: THREE.Points | null = null;
  private rainGeo: THREE.BufferGeometry | null = null;
  private dangerEl: HTMLDivElement;
  private dangerMode = false;

  // Collision sparks
  private sparks: SparkParticle[] = [];
  private sparkPoints: THREE.Points | null = null;
  private sparkGeo: THREE.BufferGeometry | null = null;
  private maxSparks = 60;

  // Speed lines
  private speedLines: THREE.Points | null = null;
  private speedGeo: THREE.BufferGeometry | null = null;
  private speedLineCount = 40;
  private speedLineActive = false;

  // Screen flash
  private flashEl: HTMLDivElement;

  // Noise ripple
  private noiseRing: THREE.Mesh;
  private noiseRingMat: THREE.MeshBasicMaterial;

  constructor(private scene: THREE.Scene) {
    // Danger vignette - ONLY appears when zombies are swarming (red border flash)
    this.dangerEl = document.createElement('div');
    this.dangerEl.className = 'danger-vignette';
    document.body.appendChild(this.dangerEl);

    // Screen flash overlay
    this.flashEl = document.createElement('div');
    this.flashEl.className = 'screen-flash';
    document.body.appendChild(this.flashEl);

    this.initSparks();
    this.initSpeedLines();

    // Noise visualization ring (flat circle on ground)
    const ringGeo = new THREE.RingGeometry(0.8, 1.0, 32);
    ringGeo.rotateX(-Math.PI / 2); // flat on ground
    this.noiseRingMat = new THREE.MeshBasicMaterial({
      color: 0x44ffaa,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.noiseRing = new THREE.Mesh(ringGeo, this.noiseRingMat);
    this.noiseRing.position.y = 0.05;
    this.scene.add(this.noiseRing);
  }

  // ── Rain ──

  initRain(playerPos: THREE.Vector3): void {
    const count = 600;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 80;
      positions[i * 3 + 1] = Math.random() * 40;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }

    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const rainMat = new THREE.PointsMaterial({
      color: 0xaaaacc,
      size: 0.15,
      transparent: true,
      opacity: 0.3,
    });

    this.rainParticles = new THREE.Points(this.rainGeo, rainMat);
    this.scene.add(this.rainParticles);
  }

  updateRain(playerPos: THREE.Vector3, dt: number): void {
    if (!this.rainGeo || !this.rainParticles) return;

    const positions = this.rainGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < positions.length; i += 3) {
      positions[i + 1] -= 30 * dt;
      if (positions[i + 1] < 0) {
        positions[i] = playerPos.x + (Math.random() - 0.5) * 80;
        positions[i + 1] = 30 + Math.random() * 10;
        positions[i + 2] = playerPos.z + (Math.random() - 0.5) * 80;
      }
    }
    this.rainGeo.attributes.position.needsUpdate = true;
    this.rainParticles.position.set(0, 0, 0);
  }

  // ── Collision Sparks ──

  private initSparks(): void {
    const positions = new Float32Array(this.maxSparks * 3);
    const colors = new Float32Array(this.maxSparks * 3);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.4,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.sparkPoints = new THREE.Points(this.sparkGeo, mat);
    this.scene.add(this.sparkPoints);
  }

  spawnSparks(position: THREE.Vector3): void {
    const count = 12 + Math.floor(Math.random() * 8);
    for (let i = 0; i < count && this.sparks.length < this.maxSparks; i++) {
      this.sparks.push({
        position: position.clone().add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 2,
            0.5 + Math.random() * 1.5,
            (Math.random() - 0.5) * 2
          )
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 15,
          3 + Math.random() * 8,
          (Math.random() - 0.5) * 15
        ),
        life: 0.3 + Math.random() * 0.4,
      });
    }
  }

  private updateSparks(dt: number): void {
    if (!this.sparkGeo) return;

    const positions = this.sparkGeo.attributes.position.array as Float32Array;
    const colors = this.sparkGeo.attributes.color.array as Float32Array;

    // Update existing sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.velocity.y -= 20 * dt; // gravity
      s.position.addScaledVector(s.velocity, dt);
    }

    // Write to buffers
    for (let i = 0; i < this.maxSparks; i++) {
      if (i < this.sparks.length) {
        const s = this.sparks[i];
        positions[i * 3] = s.position.x;
        positions[i * 3 + 1] = s.position.y;
        positions[i * 3 + 2] = s.position.z;
        // Orange-yellow sparks that fade
        const t = s.life / 0.7;
        colors[i * 3] = 1.0;
        colors[i * 3 + 1] = 0.4 + t * 0.5;
        colors[i * 3 + 2] = t * 0.3;
      } else {
        // Hide unused particles far away
        positions[i * 3] = 0;
        positions[i * 3 + 1] = -100;
        positions[i * 3 + 2] = 0;
        colors[i * 3] = 0;
        colors[i * 3 + 1] = 0;
        colors[i * 3 + 2] = 0;
      }
    }

    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.color.needsUpdate = true;
  }

  // ── Speed Lines ──

  private initSpeedLines(): void {
    const positions = new Float32Array(this.speedLineCount * 3);
    this.speedGeo = new THREE.BufferGeometry();
    this.speedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0xccddff,
      size: 0.15,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.speedLines = new THREE.Points(this.speedGeo, mat);
    this.scene.add(this.speedLines);
  }

  updateSpeedLines(speed: number, playerPos: THREE.Vector3, rotation: number, dt: number): void {
    if (!this.speedGeo || !this.speedLines) return;

    const speedRatio = Math.min(speed / 45, 1);
    const mat = this.speedLines.material as THREE.PointsMaterial;

    // Only show speed lines above 60% speed
    if (speedRatio < 0.6) {
      mat.opacity = 0;
      return;
    }

    const intensity = (speedRatio - 0.6) / 0.4; // 0-1 in the fast range
    mat.opacity = intensity * 0.5;
    mat.size = 0.1 + intensity * 0.25;

    const positions = this.speedGeo.attributes.position.array as Float32Array;
    const sinR = Math.sin(rotation);
    const cosR = Math.cos(rotation);

    for (let i = 0; i < this.speedLineCount; i++) {
      // Move lines backward (relative to car direction)
      positions[i * 3] -= sinR * speed * dt * 0.5;
      positions[i * 3 + 1] -= 2 * dt;
      positions[i * 3 + 2] -= cosR * speed * dt * 0.5;

      // Respawn lines that go behind camera
      const dx = positions[i * 3] - playerPos.x;
      const dz = positions[i * 3 + 2] - playerPos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      if (dist > 25 || positions[i * 3 + 1] < 0) {
        // Spawn ahead and to the sides of the player
        const sideOffset = (Math.random() - 0.5) * 12;
        const forwardOffset = 5 + Math.random() * 20;
        positions[i * 3] = playerPos.x + sinR * forwardOffset + cosR * sideOffset;
        positions[i * 3 + 1] = 1 + Math.random() * 5;
        positions[i * 3 + 2] = playerPos.z + cosR * forwardOffset - sinR * sideOffset;
      }
    }

    this.speedGeo.attributes.position.needsUpdate = true;
  }

  // ── Screen Flash ──

  screenFlash(color: string): void {
    this.flashEl.style.backgroundColor = color;
    this.flashEl.classList.remove('active');
    // Force reflow to restart animation
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('active');
  }

  // ── Noise Visualization ──

  updateNoiseRing(playerX: number, playerZ: number, noiseLevel: number, noiseRadius: number): void {
    this.noiseRing.position.x = playerX;
    this.noiseRing.position.z = playerZ;

    // Scale ring to noise radius
    const scale = noiseRadius;
    this.noiseRing.scale.set(scale, 1, scale);

    // Opacity based on noise level — barely visible at low noise, bright at high
    if (noiseLevel > 0.15) {
      const intensity = (noiseLevel - 0.15) / 0.85;
      this.noiseRingMat.opacity = intensity * 0.25;

      // Color shifts: green (quiet) → yellow (medium) → red (loud)
      if (noiseLevel < 0.4) {
        this.noiseRingMat.color.setHex(0x44ffaa);
      } else if (noiseLevel < 0.7) {
        this.noiseRingMat.color.setHex(0xffaa00);
      } else {
        this.noiseRingMat.color.setHex(0xff2244);
      }
    } else {
      this.noiseRingMat.opacity = 0;
    }
  }

  // ── Danger Vignette ──

  setDanger(active: boolean): void {
    if (active !== this.dangerMode) {
      this.dangerMode = active;
      this.dangerEl.classList.toggle('active', active);
    }
  }

  // ── Frame Update (call from game loop) ──

  updateAll(dt: number): void {
    this.updateSparks(dt);
  }

  dispose(): void {
    if (this.rainParticles) {
      this.scene.remove(this.rainParticles);
      this.rainGeo?.dispose();
    }
    if (this.sparkPoints) {
      this.scene.remove(this.sparkPoints);
      this.sparkGeo?.dispose();
    }
    if (this.speedLines) {
      this.scene.remove(this.speedLines);
      this.speedGeo?.dispose();
    }
    if (this.noiseRing) {
      this.scene.remove(this.noiseRing);
      this.noiseRing.geometry.dispose();
    }
    this.dangerEl.remove();
    this.flashEl.remove();
  }
}
