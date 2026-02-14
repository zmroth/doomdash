import * as THREE from 'three';

interface TrailSegment {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class DriftTrailSystem {
  private trails: TrailSegment[] = [];
  private scene: THREE.Scene;
  private maxTrails = 50;
  private spawnTimer = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  update(dt: number, playerX: number, playerY: number, playerZ: number, 
         playerRotation: number, driftAmount: number, speed: number): void {
    
    // Spawn trails when drifting significantly
    if (driftAmount > 0.4 && speed > 5) {
      this.spawnTimer += dt;
      
      // Spawn rate based on drift intensity
      const spawnRate = 0.05 + (driftAmount - 0.4) * 0.1;
      
      if (this.spawnTimer >= spawnRate) {
        this.spawnTrail(playerX, playerY, playerZ, playerRotation, driftAmount);
        this.spawnTimer = 0;
      }
    }

    // Update existing trails
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const trail = this.trails[i];
      trail.life -= dt;

      // Fade out
      const lifeRatio = trail.life / trail.maxLife;
      const mat = trail.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = lifeRatio * 0.6;

      if (trail.life <= 0) {
        this.scene.remove(trail.mesh);
        trail.mesh.geometry.dispose();
        (trail.mesh.material as THREE.Material).dispose();
        this.trails.splice(i, 1);
      }
    }
  }

  private spawnTrail(x: number, y: number, z: number, rotation: number, driftAmount: number): void {
    if (this.trails.length >= this.maxTrails) {
      // Remove oldest trail
      const oldest = this.trails.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        oldest.mesh.geometry.dispose();
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }

    // Calculate position behind wheels
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);

    // Left and right wheel positions
    const wheelOffset = 1.0;
    const leftX = x - sin * wheelOffset - cos * 1.5;
    const leftZ = z - cos * wheelOffset + sin * 1.5;
    const rightX = x + sin * wheelOffset - cos * 1.5;
    const rightZ = z + cos * wheelOffset + sin * 1.5;

    // Trail color based on drift intensity
    const intensity = Math.min(1, (driftAmount - 0.4) / 0.4);
    const color = new THREE.Color().lerpColors(
      new THREE.Color(0x333333), // Dark gray
      new THREE.Color(0xff6600), // Orange for intense drifts
      intensity
    );

    // Create trail segments
    this.createTrailSegment(leftX, y + 0.1, leftZ, rotation, color);
    this.createTrailSegment(rightX, y + 0.1, rightZ, rotation, color);
  }

  private createTrailSegment(x: number, y: number, z: number, rotation: number, color: THREE.Color): void {
    const geo = new THREE.PlaneGeometry(0.6, 0.6);
    const mat = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2; // Flat on ground
    mesh.rotation.z = rotation + (Math.random() - 0.5) * 0.5; // Slight random rotation
    mesh.position.set(x, y, z);

    this.scene.add(mesh);

    this.trails.push({
      mesh,
      life: 1.0,
      maxLife: 1.0,
    });
  }

  clear(): void {
    for (const trail of this.trails) {
      this.scene.remove(trail.mesh);
      trail.mesh.geometry.dispose();
      (trail.mesh.material as THREE.Material).dispose();
    }
    this.trails = [];
  }
}
